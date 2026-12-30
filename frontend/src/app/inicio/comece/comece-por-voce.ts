import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';

import { geometriaCurva } from '../../compartilhado/curva-carreira';
import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { CONVITE } from '../convite';
import { lerAparelho, reto, suave } from '../motor/aparelho';
import { ApareceEm } from '../motor/aparece-em';
import { Ciclo } from '../motor/ciclo';
import { Rolagem } from '../motor/rolagem';
import { MomentoDaCurva, TelaDaCurva } from './tela-da-curva';

/** Uma frase, e de quando a quando ela se acende e some. */
interface Fala {
  palavras: string[];
  entra: [number, number];
  sai: [number, number];
}

/**
 * O convite a quem lê: a carreira é uma brasa que desenha a própria curva. Ela sobe, chega ao platô e, na queda, esfria. A câmera
 * se afasta, a próxima subida acende, e é ali que aparece o botão.
 */
@Component({
  selector: 'app-comece-por-voce',
  imports: [ApareceEm],
  styleUrls: ['../pagina.css', './comece-por-voce.css'],
  template: `
    <section class="cena escura anda" #cena data-escuro aria-labelledby="titulo-do-comece">
      <div class="preso">
        <canvas #tela [class.pronta]="pronta()" aria-hidden="true"></canvas>
        <div class="abre">
          <h2 class="titulo" id="titulo-do-comece">Comece por você.</h2>
          <p>Adulto não espera a empresa cuidar da carreira dele.</p>
        </div>
        @for (f of falas; track $index) {
          <p class="fala" [class]="'fala-' + $index" #fala>
            @for (palavra of f.palavras; track $index) {
              <span [style.--i]="$index">{{ palavra }}</span>&ngsp;
            }
          </p>
        }
        <svg [attr.viewBox]="'0 0 ' + g.largura + ' ' + g.altura" aria-hidden="true">
          <path class="carreira" [attr.d]="g.curva" />
          <path class="proxima" [attr.d]="g.proximaCurva" />
        </svg>
        <div class="fim">
          <p class="titulo">{{ fim }}</p>
          <div class="convite" [appApareceEm]="0.96">
            <a class="botao-primario claro" [href]="convite.para">
              {{ convite.botao }} <span class="seta" aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  `,
})
export class ComecePorVoce {
  private readonly cena = viewChild.required<ElementRef<HTMLElement>>('cena');
  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>('tela');
  private readonly textos = viewChildren<ElementRef<HTMLElement>>('fala');

  protected readonly convite = CONVITE;
  protected readonly fim = DIAGNOSTICO_INDIVIDUAL
    ? 'Descubra em que ponto está a sua.'
    : 'A próxima subida começa antes da\u00a0queda.';
  protected readonly pronta = signal(false);
  protected readonly g = geometriaCurva(360, 210);
  protected readonly falas: Fala[] = [
    { palavras: 'Toda carreira sobe,'.split(' '), entra: [0.14, 0.24], sai: [0.33, 0.37] },
    { palavras: 'chega a um platô'.split(' '), entra: [0.38, 0.47], sai: [0.53, 0.57] },
    {
      palavras: 'e, se nada muda, começa a cair.'.split(' '),
      entra: [0.58, 0.68],
      sai: [0.77, 0.81],
    },
  ];
  private momento: MomentoDaCurva = { frente: 0, inteira: 0, fria: 0, proxima: 0 };

  private vendo = false;
  private ciclo?: Ciclo;
  private solta?: () => void;

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.cena().nativeElement;
      if (lerAparelho().semMovimento || !('WebGL2RenderingContext' in window)) {
        this.parar(el);
        return;
      }
      this.solta = rolagem.acompanhar(el, 'preso', (p, vendo) => {
        this.mover(el, p);
        this.vendo = vendo;
        this.ciclo?.ver(vendo);
      });
      const chegando = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          chegando.disconnect();
          this.acender(el, destruir).catch(() => this.parar(el));
        },
        { rootMargin: '150% 0px' },
      );
      chegando.observe(el);
      destruir.onDestroy(() => {
        chegando.disconnect();
        this.solta?.();
      });
    });
  }

  /** Sem movimento ou sem WebGL: a versão parada, com o desenho das duas curvas. */
  private parar(el: HTMLElement): void {
    this.solta?.();
    el.classList.remove('anda', 'no-fim');
    el.removeAttribute('style');
    this.textos().forEach((f) => f.nativeElement.removeAttribute('style'));
    this.pronta.set(false);
  }

  private async acender(el: HTMLElement, destruir: DestroyRef): Promise<void> {
    const canvas = this.tela().nativeElement;
    const curva = new TelaDaCurva(canvas);
    destruir.onDestroy(() => curva.fechar());
    await curva.pronta;
    if (destruir.destroyed) return;
    const alvo: [number, number] = [0, 0];
    const olhar: [number, number] = [0, 0];
    const ciclo = new Ciclo((agora) => {
      olhar[0] += (alvo[0] - olhar[0]) * 0.05;
      olhar[1] += (alvo[1] - olhar[1]) * 0.05;
      curva.desenhar(this.momento, olhar, (agora / 1000) % 3600);
    });
    const medidor = new ResizeObserver(() =>
      curva.medir(parseFloat(getComputedStyle(this.textos()[0].nativeElement).left) || 20),
    );
    const apontar = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      alvo[0] = (e.clientX / innerWidth) * 2 - 1;
      alvo[1] = (e.clientY / innerHeight) * 2 - 1;
    };
    const perdeu = (e: Event) => {
      e.preventDefault();
      ciclo.fechar();
      this.parar(el);
    };
    medidor.observe(canvas);
    el.addEventListener('pointermove', apontar, { passive: true });
    canvas.addEventListener('webglcontextlost', perdeu);
    this.ciclo = ciclo;
    ciclo.ver(this.vendo);
    this.pronta.set(true);
    destruir.onDestroy(() => {
      canvas.removeEventListener('webglcontextlost', perdeu);
      el.removeEventListener('pointermove', apontar);
      medidor.disconnect();
      ciclo.fechar();
    });
  }

  private mover(el: HTMLElement, p: number): void {
    this.momento = {
      frente:
        0.02 + reto(p, 0.08, 0.36) * 0.48 + reto(p, 0.36, 0.55) * 0.18 + reto(p, 0.55, 0.74) * 0.32,
      inteira: suave(p, 0.7, 0.9),
      fria: suave(p, 0.62, 0.86),
      proxima: suave(p, 0.82, 0.97),
    };
    el.style.setProperty('--abre', suave(p, 0.05, 0.11).toFixed(3));
    const fim = suave(p, 0.84, 0.92);
    el.style.setProperty('--fim', fim.toFixed(3));
    el.classList.toggle('no-fim', fim > 0.4);
    this.textos().forEach(({ nativeElement: { style } }, i) => {
      const { palavras, entra, sai } = this.falas[i];
      const dentro = reto(p, entra[0], entra[1]) * (palavras.length + 1);
      const fora = suave(p, sai[0], sai[1]);
      style.setProperty('--dentro', dentro.toFixed(3));
      style.opacity = (1 - fora).toFixed(3);
      style.translate = `0 ${(-fora * 36).toFixed(1)}px`;
    });
  }
}
