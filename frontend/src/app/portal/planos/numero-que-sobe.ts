import { afterNextRender, Component, DestroyRef, inject, input, signal } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { semMovimento } from '../../compartilhado/util';

/** Quanto a contagem leva (ms). */
const SUBIDA = 1300;

/**
 * Um número que sobe do que a pessoa tem hoje até o que o plano abre, junto com a luz da tela. O leitor de tela ouve só o número final,
 * e quem pediu menos movimento já o vê pronto.
 */
@Component({
  selector: 'app-numero-que-sobe',
  template: `<span class="conta" aria-hidden="true"
      ><span class="fim">{{ numero(ate()) }}</span
      ><span>{{ numero(mostrado() ?? de()) }}</span></span
    ><span class="sr-only">{{ numero(ate()) }}</span>`,
  // O lugar já é o do número final: enquanto ele sobe, o texto ao lado não se mexe.
  styles: `
    .conta {
      display: inline-grid;
      justify-items: end;
    }
    .conta > span {
      grid-area: 1 / 1;
    }
    .fim {
      visibility: hidden;
    }
  `,
})
export class NumeroQueSobe {
  readonly de = input(0);
  readonly ate = input.required<number>();
  /** Quanto a contagem espera para começar (ms). */
  readonly atraso = input(0);

  protected readonly numero = numero;
  protected readonly mostrado = signal<number | null>(null);

  constructor() {
    let quadro = 0;
    let espera: ReturnType<typeof setTimeout> | undefined;
    afterNextRender(() => {
      if (semMovimento()) {
        this.mostrado.set(this.ate());
        return;
      }
      espera = setTimeout(() => {
        const comecou = performance.now();
        const passo = (agora: number) => {
          const parte = Math.min(1, (agora - comecou) / SUBIDA);
          const curva = 1 - (1 - parte) ** 3;
          this.mostrado.set(Math.round(this.de() + (this.ate() - this.de()) * curva));
          if (parte < 1) quadro = requestAnimationFrame(passo);
        };
        quadro = requestAnimationFrame(passo);
      }, this.atraso());
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(espera);
      cancelAnimationFrame(quadro);
    });
  }
}
