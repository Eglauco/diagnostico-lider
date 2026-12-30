/** Um trecho da legenda e quando ele aparece, em segundos. */
export interface Fala {
  de: number;
  ate: number;
  texto: string;
}

const HORA = /^\s*(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;
const SINAIS: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
  nbsp: ' ',
  lrm: '',
  rlm: '',
};

function segundosDe(texto: string): number {
  const partes = HORA.exec(texto);
  if (!partes) return NaN;
  const [, h = '0', m, s, ms] = partes;
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms.padEnd(3, '0')) / 1000;
}

/** As falas de um arquivo .vtt (ou .srt), só o texto: sem as marcas de estilo. */
export function lerLegenda(arquivo: string): Fala[] {
  return arquivo
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .flatMap((bloco) => {
      const linhas = bloco.split('\n');
      const horario = linhas.findIndex((l) => l.includes('-->'));
      if (horario < 0) return [];
      const [de, ate] = linhas[horario].split('-->').map(segundosDe);
      const texto = linhas
        .slice(horario + 1)
        .join('\n')
        .replace(/<[^>]*>/g, '')
        .replace(/&([a-z]+|#39);/g, (tudo, nome: string) =>
          Object.hasOwn(SINAIS, nome) ? SINAIS[nome] : tudo,
        )
        .trim();
      return texto && ate > de ? [{ de, ate, texto }] : [];
    });
}

/**
 * Onde a legenda fica: numa tela em pé, logo abaixo da imagem; nas outras, sobre o pé dela, na altura que a página pedir em
 * --pe-da-legenda (acima dos controles, quando eles estão à vista). A sombra a separa dos estilos da página.
 */
const DESENHO = `
  :host { position: absolute; inset: 0; container-type: size; pointer-events: none; }
  p { position: absolute; inset-inline: 0; bottom: var(--pe-da-legenda, 5cqh); margin: 0; padding-inline: 5cqw;
    text-align: center; transition: bottom 200ms ease-out; }
  @container (max-aspect-ratio: 6/5) { p { top: calc(50cqh + 28.125cqw + 12px); bottom: auto; } }
  span { display: inline-block; max-width: 34em; padding: 0.22em 0.6em; border-radius: 0.3em; background: rgb(0 0 0 / 0.72);
    color: #fff; font-size: clamp(17px, 2.1cqw, 46px); font-weight: 500; line-height: 1.4; text-wrap: balance;
    white-space: pre-line; }
  span:empty { display: none; }
  @media (prefers-reduced-motion: reduce) { p { transition: none; } }
`;

/** A legenda escolhida, desenhada por nós em cima do vídeo: a mesma em todo vídeo e em toda tela. */
export class LegendaNaTela {
  readonly elemento = document.createElement('div');
  private readonly texto = document.createElement('span');
  private falas: Fala[] = [];
  private escolha = 0;
  private troca: ReturnType<typeof setTimeout> | undefined;
  private segundos = 0;
  private ritmo = 0;

  constructor() {
    // Quem usa leitor de tela ouve o vídeo: a legenda não se repete nele.
    this.elemento.ariaHidden = 'true';
    const estilo = document.createElement('style');
    estilo.textContent = DESENHO;
    const linha = document.createElement('p');
    linha.append(this.texto);
    this.elemento.attachShadow({ mode: 'open' }).append(estilo, linha);
  }

  /** O endereço do arquivo da legenda, ou nenhuma. */
  async escolher(endereco: string | null): Promise<void> {
    const minha = ++this.escolha;
    this.falas = [];
    this.passar(this.segundos, this.ritmo);
    if (!endereco) return;
    try {
      const resposta = await fetch(endereco);
      const falas = resposta.ok ? lerLegenda(await resposta.text()) : [];
      if (minha !== this.escolha) return;
      this.falas = falas;
      this.passar(this.segundos, this.ritmo);
    } catch {
      /* sem o arquivo, o vídeo segue sem legenda */
    }
  }

  /** Onde o vídeo está e em que velocidade anda (0: parado). A troca acontece na hora certa, entre um aviso do player e outro. */
  passar(segundos: number, ritmo: number): void {
    clearTimeout(this.troca);
    this.segundos = segundos;
    this.ritmo = ritmo;
    const texto =
      this.falas.filter((f) => f.de <= segundos && segundos < f.ate).at(-1)?.texto ?? '';
    if (this.texto.textContent !== texto) this.texto.textContent = texto;
    if (!ritmo) return;
    const mudaEm = Math.min(
      ...this.falas.flatMap((f) => [f.de, f.ate]).filter((s) => s > segundos + 0.001),
    );
    if (Number.isFinite(mudaEm))
      this.troca = setTimeout(
        () => this.passar(mudaEm, this.ritmo),
        ((mudaEm - segundos) / ritmo) * 1000,
      );
  }

  desmontar(): void {
    this.escolha++;
    clearTimeout(this.troca);
    this.elemento.remove();
  }
}
