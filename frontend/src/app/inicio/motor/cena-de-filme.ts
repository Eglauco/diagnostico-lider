import { daRaiz, entre, lerAparelho } from './aparelho';
import { Filme } from './filme';

/** O mesmo filme nas duas formas da tela. */
export interface Filmes {
  deitado: string;
  emPe: string;
}

/**
 * Um filme que anda com a rolagem, desenhado numa tela por cima da foto que já estava ali. Só baixa quando a pessoa está
 * chegando; enquanto um quadro não abriu, fica o mais perto dele. Com pouco movimento ou economia de dados, fica a foto.
 */
export class CenaDeFilme {
  private readonly desenho?: CanvasRenderingContext2D;
  private readonly emPe = matchMedia('(orientation: portrait)');
  private readonly chegando?: IntersectionObserver;
  private readonly medidor?: ResizeObserver;
  private filme?: Filme;
  private perto = false;
  private quadro = 0;
  private mostrado = -1;

  constructor(
    private readonly tela: HTMLCanvasElement,
    private readonly filmes: Filmes,
    /** Que parte do quadro fica quando ele não cabe inteiro (0 a 1, como o object-position). */
    private readonly foco: readonly [number, number] = [0.5, 0.5],
  ) {
    const { semMovimento, economia } = lerAparelho();
    if (semMovimento || economia) return;
    this.desenho = tela.getContext('2d') ?? undefined;
    if (!this.desenho) return;
    this.trocar();
    this.emPe.addEventListener('change', this.trocar);
    this.chegando = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        this.chegando?.disconnect();
        this.perto = true;
        this.baixar();
      },
      { rootMargin: '160% 0px' },
    );
    // A cena, e não a tela: o que está dentro de uma cena longe ainda não foi calculado (content-visibility).
    this.chegando.observe(tela.closest('.cena') ?? tela);
    this.medidor = new ResizeObserver(() => {
      this.mostrado = -1;
      this.mostrar();
    });
    this.medidor.observe(tela);
  }

  /** De 0 (o começo do filme) a 1 (o fim). */
  ir(andamento: number): void {
    this.quadro = entre(andamento, 0, 1);
    this.mostrar();
  }

  fechar(): void {
    this.emPe.removeEventListener('change', this.trocar);
    this.chegando?.disconnect();
    this.medidor?.disconnect();
    this.filme?.fechar();
  }

  /** A tela virou: o filme é o da outra forma (quando são dois). */
  private readonly trocar = () => {
    if (this.filme && this.filmes.deitado === this.filmes.emPe) return;
    this.filme?.fechar();
    this.mostrado = -1;
    this.tela.classList.remove('rodando');
    this.filme = new Filme(daRaiz(this.emPe.matches ? this.filmes.emPe : this.filmes.deitado), {
      vagas: 14,
      aoAbrir: () => this.mostrar(),
    });
    if (this.perto) this.baixar();
  };

  private baixar(): void {
    this.filme?.baixar().catch(() => undefined);
  }

  private mostrar(): void {
    const { filme, desenho, tela } = this;
    if (!filme?.total || !desenho) return;
    const achado = filme.perto(Math.round(this.quadro * (filme.total - 1)));
    if (!achado || achado.indice === this.mostrado) return;
    const escala = Math.min(devicePixelRatio, 2, 1920 / Math.max(1, tela.clientWidth));
    const [l, a] = [Math.round(tela.clientWidth * escala), Math.round(tela.clientHeight * escala)];
    if (!l || !a) return;
    if (tela.width !== l || tela.height !== a) {
      tela.width = l;
      tela.height = a;
    }
    this.mostrado = achado.indice;
    const { imagem } = achado;
    const maior = Math.max(l / imagem.width, a / imagem.height);
    const [x, y] = [imagem.width * maior, imagem.height * maior];
    desenho.imageSmoothingQuality = 'high';
    desenho.drawImage(imagem, (l - x) * this.foco[0], (a - y) * this.foco[1], x, y);
    tela.classList.add('rodando');
  }
}
