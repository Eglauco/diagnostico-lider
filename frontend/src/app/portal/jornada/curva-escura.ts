import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';

import { geometriaCurva, posicaoNaCurva } from '../../compartilhado/curva-carreira';

/** O espaço acima da curva para o "Você" não sair do desenho quando o ponto está no alto. */
const FOLGA = 22;

/**
 * A curva da carreira no fundo escuro do portal: a mesma geometria do resultado e do PDF
 * (curva-carreira.ts), em brasa (a cor da curva, só dela), com a próxima curva tracejada em verde e o
 * ponto de quem está vendo. O desenho tem o tamanho de verdade do espaço (o texto fica sempre com 12 px).
 */
@Component({
  selector: 'app-curva-escura',
  template: `
    @let g = geometria();
    <svg
      class="curva"
      [attr.viewBox]="'0 0 ' + largura() + ' ' + (altura() + folga)"
      role="img"
      [attr.aria-label]="rotulo()"
    >
      <g [attr.transform]="'translate(0 ' + folga + ')'">
        <path class="area" [attr.d]="g.area" />
        <path class="proxima" [attr.d]="g.proximaCurva" />
        <path class="linha" [attr.d]="g.curva" pathLength="1" />
        @for (r of g.rotulos; track r.texto) {
          <text class="trecho" [attr.x]="r.x" [attr.y]="g.base + 24" text-anchor="middle">
            {{ r.texto }}
          </text>
        }
        @if (ponto(); as p) {
          <line
            class="haste"
            [attr.x1]="p.x"
            [attr.x2]="p.x"
            [attr.y1]="p.y + 10"
            [attr.y2]="g.base"
          />
          <circle class="anel" [attr.cx]="p.x" [attr.cy]="p.y" r="10" />
          <circle class="ponto" [attr.cx]="p.x" [attr.cy]="p.y" r="6.5" />
          <text class="voce" [attr.x]="p.x" [attr.y]="p.y - 17" text-anchor="middle">Você</text>
        }
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    .curva {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
    }
    .area {
      fill: #ff5b37;
      opacity: 0.1;
    }
    .linha {
      fill: none;
      stroke: #ff5b37;
      stroke-width: 3;
      stroke-linecap: round;
    }
    .proxima {
      fill: none;
      stroke: #2fcb6b;
      stroke-width: 2;
      stroke-dasharray: 5 6;
      opacity: 0.85;
    }
    .trecho {
      fill: rgba(255, 255, 255, 0.6);
      font: 600 12px var(--pl-fonte);
    }
    .haste {
      stroke: rgba(255, 255, 255, 0.35);
      stroke-width: 1.5;
      stroke-dasharray: 2 4;
    }
    .anel {
      fill: #111214;
      stroke: #fff;
      stroke-width: 2.5;
    }
    .ponto {
      fill: #ff5b37;
    }
    .voce {
      fill: #fff;
      font: 700 13px var(--pl-fonte);
    }
    @media (prefers-reduced-motion: no-preference) {
      .linha {
        stroke-dasharray: 1;
        stroke-dashoffset: 1;
        animation: desenhar 1400ms cubic-bezier(0.25, 0.8, 0.25, 1) 150ms forwards;
      }
      .anel,
      .ponto,
      .voce,
      .haste {
        opacity: 0;
        animation: aparecer 400ms ease 1300ms forwards;
      }
    }
    @keyframes desenhar {
      to {
        stroke-dashoffset: 0;
      }
    }
    @keyframes aparecer {
      to {
        opacity: 1;
      }
    }
  `,
})
export class CurvaEscura {
  /** O índice de movimento (0 a 100): null desenha só a curva. */
  readonly indice = input<number | null>(null);
  readonly rotulo = input('Curva da carreira: subida, platô e queda.');
  /** A altura em relação à largura, e o máximo dela (px). */
  readonly proporcao = input(0.47);
  readonly alturaMaxima = input(240);

  protected readonly folga = FOLGA;
  protected readonly largura = signal(360);
  protected readonly altura = computed(() =>
    Math.round(Math.min(this.alturaMaxima(), Math.max(140, this.largura() * this.proporcao()))),
  );
  protected readonly geometria = computed(() => geometriaCurva(this.largura(), this.altura()));
  protected readonly ponto = computed(() => {
    const i = this.indice();
    return i === null ? null : this.geometria().ponto(posicaoNaCurva(i));
  });

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroi = inject(DestroyRef);
    afterNextRender(() => {
      const medir = () => {
        const largura = Math.round(host.clientWidth);
        if (largura > 0) this.largura.set(largura);
      };
      medir();
      const observador = new ResizeObserver(medir);
      observador.observe(host);
      destroi.onDestroy(() => observador.disconnect());
    });
  }
}
