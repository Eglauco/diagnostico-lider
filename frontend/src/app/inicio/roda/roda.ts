import { lerAparelho, mistura, reto, suave } from '../motor/aparelho';
import { Filme } from '../motor/filme';
import { Textura } from '../motor/gl';
import { ObjetoDaRoda } from './objetos';
import { NaRoda, TelaDaRoda } from './tela-da-roda';

const FOTOS_DA_VOLTA = 40;
/** Quantos graus a roda anda por pixel que o dedo arrasta, numa tela de 390 px. */
const GRAUS_POR_PIXEL = 0.3;

/** Quantos objetos podem trocar de foto num mesmo quadro da tela: os outros trocam no seguinte, e nada engasga. */
const TROCAS_POR_QUADRO = 3;

interface Peca extends NaRoda {
  objeto: ObjetoDaRoda;
  filme: Filme;
  quadro: number;
  marcada: boolean;
  /** A volta que ele dá quando é marcado (de 0 a 1) e quando sai. */
  volta: number;
  saindo: number;
}

/** A posição, a velocidade e o alvo de uma mola: chega macio, sem passar do ponto. */
const mola = (x: number, v: number, alvo: number, dt: number): [number, number] => {
  const w = 9;
  const d = x - alvo;
  const s = Math.exp(-w * dt);
  const t = (v + w * d) * dt;
  return [alvo + (d + t) * s, (v - w * t) * s];
};
const resto = (a: number, n: number) => ((a % n) + n) % n;

/**
 * A roda das nove crianças: guarda onde cada objeto está na volta, gira com o dedo ou com os botões, e desenha só enquanto a
 * mesa está na tela. Cada objeto mostra a foto do lado que está virado para a pessoa, e por isso parece de verdade.
 */
export class Roda {
  /** Já pode desenhar. */
  readonly pronta: Promise<void>;
  private readonly tela: TelaDaRoda;
  private montada = false;
  private cabem = 0;
  private readonly pecas: Peca[];
  private readonly passo: number;
  private readonly medidor: ResizeObserver;
  private giro = 0;
  private velocidade = 0;
  private alvo = 0;
  private arrastando = false;
  private entrada = 0;
  private vendo = false;
  private pedido = 0;
  private antes = 0;
  private naFrente = 0;
  private fechada = false;

  constructor(
    tela: HTMLCanvasElement,
    objetos: ObjetoDaRoda[],
    private readonly proporcaoDaFoto: number,
    /** Outro objeto chegou à frente. */
    private readonly aoTrocar: (indice: number) => void,
  ) {
    this.tela = new TelaDaRoda(tela);
    this.pronta = this.tela.pronta.then(() => {
      this.montada = true;
      this.acordar();
    });
    this.passo = 360 / objetos.length;
    this.pecas = objetos.map((objeto) => ({
      objeto,
      angulo: 0,
      alto: objeto.alto,
      flutua: objeto.flutua,
      proporcao: 1,
      textura: new Textura(this.tela.gl, 0, true),
      luz: 0,
      presente: 0,
      sobe: 0,
      filme: new Filme(objeto.giro, { vagas: 3, circular: true, aoAbrir: () => this.acordar() }),
      quadro: -1,
      marcada: false,
      volta: 1,
      saindo: 0,
    }));
    this.medidor = new ResizeObserver(() => {
      this.tela.medir();
      this.acordar();
    });
    this.medidor.observe(tela);
    document.addEventListener('visibilitychange', this.acordar);
    this.tela.medir();
    void this.baixar();
  }

  /** A mesa sobe na página: a roda chega girando, e os objetos aparecem um por um. */
  entrar(andamento: number, vendo: boolean): void {
    this.entrada = andamento;
    this.vendo = vendo;
    this.acordar();
  }

  /** Traz um objeto para a frente, pelo lado mais curto. */
  mostrar(indice: number): void {
    const falta = resto(-indice * this.passo - this.alvo + 180, 360) - 180;
    this.alvo += falta;
    this.naFrente = indice;
    this.acordar();
  }

  arrastar(pixels: number, largura: number): void {
    this.arrastando = true;
    const graus = pixels * GRAUS_POR_PIXEL * (390 / Math.max(390, Math.min(largura, 900)));
    this.giro += graus;
    this.alvo = this.giro;
    this.avisar();
    this.acordar();
  }

  /** Soltou: a roda ainda anda um pouco com o embalo e para no objeto mais perto. */
  soltar(pixelsPorSegundo: number): void {
    this.arrastando = false;
    this.velocidade = pixelsPorSegundo * GRAUS_POR_PIXEL;
    const vai = this.giro + this.velocidade * 0.16;
    this.alvo = Math.round(vai / this.passo) * this.passo;
    this.avisar(this.alvo);
    this.acordar();
  }

  marcar(indice: number, marcada: boolean): void {
    const p = this.pecas[indice];
    p.marcada = marcada;
    if (marcada) p.volta = 0;
    this.acordar();
  }

  /** As marcadas sobem e somem, uma depois da outra; as que ninguém marcou só se apagam. */
  tirar(): void {
    let n = 0;
    for (const p of this.pecas) p.saindo = p.marcada ? 0.001 - 0.16 * n++ : 0.001;
    this.acordar();
  }

  voltar(): void {
    for (const p of this.pecas)
      Object.assign(p, { marcada: false, saindo: 0, sobe: 0, presente: 0, luz: 0 });
    this.acordar();
  }

  fechar(): void {
    this.fechada = true;
    cancelAnimationFrame(this.pedido);
    this.medidor.disconnect();
    document.removeEventListener('visibilitychange', this.acordar);
    this.pecas.forEach((p) => p.filme.fechar());
    this.tela.fechar();
  }

  /** Dois de cada vez, começando pelos que estão na frente. */
  private async baixar(): Promise<void> {
    const fila = this.pecas
      .map((p, i) => ({ p, longe: Math.min(i, this.pecas.length - i) }))
      .sort((a, b) => a.longe - b.longe)
      .map(({ p }) => p);
    const um = async () => {
      for (let p = fila.shift(); p && !this.fechada; p = fila.shift()) {
        await p.filme.baixar().catch(() => undefined);
      }
    };
    await Promise.all([um(), um(), um()]);
  }

  private avisar(giro = this.giro): void {
    const indice = resto(Math.round(-giro / this.passo), this.pecas.length);
    if (indice === this.naFrente) return;
    this.naFrente = indice;
    this.aoTrocar(indice);
  }

  private readonly acordar = () => {
    if (this.pedido || !this.montada || !this.vendo || document.hidden || this.fechada) return;
    this.antes = performance.now();
    this.pedido = requestAnimationFrame(this.rodar);
  };

  private readonly rodar = (agora: number) => {
    this.pedido = 0;
    this.cabem = TROCAS_POR_QUADRO;
    if (!this.vendo || document.hidden) return;
    const dt = Math.min(0.05, Math.max(0.001, (agora - this.antes) / 1000));
    this.antes = agora;
    this.pedido = requestAnimationFrame(this.rodar);
    if (!this.arrastando) {
      [this.giro, this.velocidade] = mola(this.giro, this.velocidade, this.alvo, dt);
    }
    // Chegando, a roda ainda está girando; parada, balança de leve para mostrar que tem volta.
    const chega = (1 - suave(this.entrada, 0.15, 1)) * -210;
    const balanco = this.arrastando ? 0 : Math.sin(agora / 1700) * 2.4;
    this.pecas.forEach((p, i) => this.mover(p, i, this.giro + chega + balanco, dt));
    this.tela.desenhar(this.pecas, this.proporcaoDaFoto, agora / 1000);
  };

  private mover(p: Peca, i: number, giro: number, dt: number): void {
    const perto = (a: number, b: number, rapidez: number) =>
      mistura(a, b, 1 - Math.exp(-dt * rapidez));
    p.angulo = resto(i * this.passo + giro + 180, 360) - 180;
    const frente = suave(Math.abs(p.angulo), 62, 12);
    if (p.saindo) {
      p.saindo += dt / 0.95;
      const s = reto(p.saindo, 0, 1);
      if (p.marcada) p.sobe = s * s;
      else p.presente = perto(p.presente, 0, 5);
    } else {
      p.presente = perto(p.presente, suave(this.entrada, 0.12 + i * 0.05, 0.42 + i * 0.05), 14);
    }
    p.luz = perto(p.luz, p.marcada ? 1 : mistura(0.02, 0.72, frente), p.marcada ? 5 : 9);
    if (p.volta < 1) p.volta = Math.min(1, p.volta + dt / 1.05);

    const r = (p.angulo * Math.PI) / 180;
    const lado = p.angulo + (Math.atan2(0.4 * Math.sin(r), 1 - 0.36 * Math.cos(r)) * 180) / Math.PI;
    const pirueta = 360 * (suave(p.volta, 0, 1) + p.sobe * 1.5);
    const quadro = resto(
      Math.round(((lado + pirueta) / 360) * FOTOS_DA_VOLTA * p.objeto.sentido),
      FOTOS_DA_VOLTA,
    );
    // Na frente, muitos lados abertos: é onde o giro aparece. No fundo, escuro e fora de foco, um lado sim e outro não basta.
    const naVista = Math.abs(p.angulo) < 75 || p.volta < 1;
    p.filme.vagas = naVista ? 12 : 1;
    const pedido = naVista ? quadro : resto(Math.round(quadro / 2) * 2, FOTOS_DA_VOLTA);
    const achado = p.filme.total ? p.filme.perto(pedido) : null;
    if (achado && achado.indice !== p.quadro && this.cabem-- > 0) {
      p.quadro = achado.indice;
      p.textura.poe(achado.imagem);
      p.proporcao = p.textura.proporcao / 1.5;
    }
  }
}

/** Sem WebGL, com pouco movimento ou economizando dados, a roda não gira: fica a foto de um objeto por vez. */
export const podeGirar = (): boolean => {
  const { semMovimento, economia } = lerAparelho();
  return !semMovimento && !economia;
};
