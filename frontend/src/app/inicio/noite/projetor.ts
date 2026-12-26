import { daRaiz, lerAparelho, mistura, reto, suave } from '../motor/aparelho';
import { Filme } from '../motor/filme';
import { abrirImagem } from '../motor/gl';
import { DEITADA, EM_PE, TelaDaNoite, Tomada } from './tela-da-noite';

/** Os arquivos de uma das versões (a deitada ou a em pé). */
export interface ArquivosDaNoite {
  fundura: string;
  olho: string;
  filme: string;
}

/** Em que parte da rolagem cada coisa acontece (0: o começo; 1: o fim da cena). */
export const ROTEIRO = {
  /** O filme: da cadeira, lá no fundo, até o olho do urso. */
  filme: [0.05, 0.7],
  /** A câmera atravessa o olho e sai na mesma sala. */
  olho: [0.71, 0.86],
  /** A luminária apaga. */
  apaga: [0.865, 0.925],
} as const;

/** Depois daqui o título já saiu, e a tela da frente para de desenhar. */
export const ATE_ONDE_HA_TITULO = 0.1;

/** Quantos quadros do filme ficam abertos na memória. */
const ABERTOS = { celular: 26, computador: 40 };

/**
 * Projeta a sala da noite: carrega o que falta sem atrapalhar a abertura da página, escolhe a tomada de cada ponto da rolagem
 * e desenha só enquanto a cena está na tela.
 */
export class Projetor {
  private readonly tela: TelaDaNoite;
  private readonly filme?: Filme;
  private readonly fora = new AbortController();
  private readonly medidor: ResizeObserver;
  private andamento = 0;
  private vendo = true;
  private acesa = false;
  private pedido = 0;
  private antes = 0;
  private quadroNaTela = -1;
  private mexeu = 0;
  private par = false;
  /** Para onde a pessoa aponta (−1 a 1) e onde o olhar está agora. */
  private readonly alvo: [number, number] = [0, 0];
  private readonly olhar: [number, number] = [0, 0];

  constructor(
    private readonly palco: HTMLElement,
    telas: { fundo: HTMLCanvasElement; frente: HTMLCanvasElement },
    private readonly foto: HTMLImageElement,
    private readonly emPe: boolean,
    private readonly arquivos: ArquivosDaNoite,
    private readonly aoAcender: () => void,
  ) {
    this.tela = new TelaDaNoite(telas, emPe ? EM_PE : DEITADA);
    if (!lerAparelho().economia) {
      const vagas = matchMedia('(pointer: coarse)').matches ? ABERTOS.celular : ABERTOS.computador;
      this.filme = new Filme(daRaiz(arquivos.filme), { vagas, aoAbrir: () => this.acordar() });
    }
    this.medidor = new ResizeObserver(() => {
      this.tela.medir();
      this.acordar();
    });
    this.medidor.observe(palco);
    window.addEventListener('pointermove', this.apontar, { passive: true });
    document.addEventListener('visibilitychange', this.acordar);
    void this.preparar();
  }

  andar(andamento: number, vendo: boolean): void {
    this.andamento = andamento;
    this.vendo = vendo;
    this.mexeu = performance.now();
    this.acordar();
  }

  /** deVez: a pessoa saiu da página (senão, só girou o aparelho). */
  fechar(deVez: boolean): void {
    this.fora.abort();
    cancelAnimationFrame(this.pedido);
    this.medidor.disconnect();
    this.filme?.fechar();
    this.tela.fechar(deVez);
    window.removeEventListener('pointermove', this.apontar);
    document.removeEventListener('visibilitychange', this.acordar);
  }

  private async preparar(): Promise<void> {
    const sinal = this.fora.signal;
    try {
      // A foto que já está na página, aberta outra vez fora do caminho da rolagem (vem do que o navegador guardou).
      await this.foto.decode();
      const [foto, fundura] = await Promise.all([
        abrirImagem(this.foto.currentSrc, sinal),
        abrirImagem(daRaiz(this.arquivos.fundura), sinal),
        this.tela.pronta,
      ]);
      if (sinal.aborted) return;
      this.tela.porFotos(foto, fundura);
      foto.close();
      fundura.close();
      this.tela.medir();
      this.acesa = true;
      this.desenhar(performance.now());
      this.aoAcender();
      this.acordar();
      if (!this.filme) return;
      const filme = this.filme.baixar();
      const olho = await abrirImagem(daRaiz(this.arquivos.olho), sinal);
      if (sinal.aborted) return;
      this.tela.porOlho(olho);
      this.acordar();
      await filme;
    } catch (erro) {
      // Sem rede no meio do caminho: a página segue com a foto, e a câmera só chega perto.
      if (!sinal.aborted) console.warn('A cena da abertura ficou sem o filme.', erro);
    }
  }

  private readonly apontar = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    this.alvo[0] = (e.clientX / window.innerWidth) * 2 - 1;
    this.alvo[1] = (e.clientY / window.innerHeight) * 2 - 1;
  };

  private readonly acordar = () => {
    if (this.pedido || !this.acesa || !this.vendo) return;
    if (!document.hidden && !this.fora.signal.aborted) {
      this.antes = 0;
      this.pedido = requestAnimationFrame(this.rodar);
    }
  };

  private readonly rodar = (agora: number) => {
    this.pedido = 0;
    if (!this.vendo || document.hidden) return;
    this.pedido = requestAnimationFrame(this.rodar);
    // Parada, a cena só respira: metade dos quadros basta, e o celular não esquenta.
    this.par = !this.par;
    const parada = agora - this.mexeu > 900;
    if (parada && this.par) return;
    if (this.antes && !parada) this.tela.contar(agora - this.antes);
    this.antes = agora;
    this.desenhar(agora);
  };

  private desenhar(agora: number): void {
    const p = this.andamento;
    const t = agora / 1000;
    const quieto = 1 - suave(p, 0, 0.05) * (1 - suave(p, ROTEIRO.olho[1] - 0.03, ROTEIRO.olho[1]));
    // A câmera nunca fica parada de todo: um balanço lento, e o mouse por cima.
    const vai = [
      (this.alvo[0] * 0.014 + Math.sin(t * 0.23) * 0.007) * quieto,
      (this.alvo[1] * 0.008 + Math.cos(t * 0.17) * 0.004) * quieto,
    ];
    this.olhar[0] += (vai[0] - this.olhar[0]) * 0.06;
    this.olhar[1] += (vai[1] - this.olhar[1]) * 0.06;
    this.tela.desenhar(this.tomada(p), this.olhar, t % 1000, p < ATE_ONDE_HA_TITULO);
  }

  private tomada(p: number): Tomada {
    const luz = 1 - suave(p, ROTEIRO.apaga[0], ROTEIRO.apaga[1]);
    const andar = reto(p, ROTEIRO.filme[0], ROTEIRO.filme[1]);
    const total = this.filme?.total ?? 0;
    const quadro = total && andar > 0 ? this.filme!.perto(Math.round(andar * (total - 1))) : null;
    if (quadro && quadro.indice !== this.quadroNaTela) {
      this.tela.porQuadro(quadro.imagem);
      this.quadroNaTela = quadro.indice;
    }
    // O filme ainda não chegou até aqui (ou não vem): a foto chega perto sozinha.
    if (!quadro) {
      const perto = mistura(1, this.emPe ? 2.1 : 2.4, suave(p, 0.03, 0.8));
      return { filme: 0, olho: 0, luz, perto };
    }
    const olho = this.tela.temOlho ? reto(p, ROTEIRO.olho[0], ROTEIRO.olho[1]) : 0;
    const filme =
      this.tela.temOlho || p < ROTEIRO.olho[0] ? suave(andar, 0, 0.02) : 1 - suave(p, 0.8, 0.86);
    return { filme, olho, luz, perto: 1 };
  }
}
