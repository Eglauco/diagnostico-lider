import { Component, computed, input } from '@angular/core';

import { subida } from './regras-das-mensagens';

/**
 * A curva da carreira num combinado: a linha sobe do dia em que a pessoa combinou até o dia marcado, com o ponto onde
 * ela está hoje. Cumprido, a linha chega inteira ao alto. Decorativa: as datas vêm escritas ao lado.
 */
@Component({
  selector: 'app-subida',
  template: `
    <svg [attr.viewBox]="'0 0 ' + largura() + ' ' + altura()" aria-hidden="true" focusable="false">
      @if (ate() < 1) {
        <path class="base" [attr.d]="inteira().caminho" />
        <circle
          class="fim"
          [attr.cx]="inteira().x"
          [attr.cy]="inteira().y"
          [attr.r]="ponto() - 1.5"
        />
      }
      @if (!apagada()) {
        <path class="linha" [class.desenha]="animar()" [attr.d]="feita().caminho" pathLength="1" />
        <circle
          class="ponto"
          [class.chega]="animar()"
          [attr.cx]="feita().x"
          [attr.cy]="feita().y"
          [attr.r]="ponto()"
        />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      line-height: 0;
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
    }
    path {
      fill: none;
      stroke-linecap: round;
    }
    .base {
      stroke: rgba(255, 255, 255, 0.28);
      stroke-width: 3;
      stroke-dasharray: 1 7;
    }
    .fim {
      fill: none;
      stroke: rgba(255, 255, 255, 0.36);
      stroke-width: 2.5;
    }
    .linha {
      stroke: #ff5b37;
      stroke-width: 3.5;
    }
    .ponto {
      fill: #ff5b37;
    }
    @media (prefers-reduced-motion: no-preference) {
      .desenha {
        stroke-dasharray: 1;
        animation: desenhar 900ms cubic-bezier(0.3, 0.7, 0.2, 1) both;
      }
      .chega {
        transform-box: fill-box;
        transform-origin: center;
        animation: chegar 260ms 720ms cubic-bezier(0.3, 1.6, 0.5, 1) both;
      }
    }
    @keyframes desenhar {
      from {
        stroke-dashoffset: 1;
      }
      to {
        stroke-dashoffset: 0;
      }
    }
    @keyframes chegar {
      from {
        transform: scale(0);
      }
    }
  `,
})
export class Subida {
  /** Onde a pessoa está, de 0 (o dia em que combinou) a 1 (cumprido). */
  readonly ate = input.required<number>();
  readonly largura = input(328);
  readonly altura = input(92);
  readonly ponto = input(6.5);
  readonly animar = input(false);
  /** Um combinado desfeito: só o caminho, sem a pessoa nele. */
  readonly apagada = input(false);

  protected readonly inteira = computed(() => subida(0, 1, this.largura(), this.altura()));
  protected readonly feita = computed(() => subida(0, this.ate(), this.largura(), this.altura()));
}
