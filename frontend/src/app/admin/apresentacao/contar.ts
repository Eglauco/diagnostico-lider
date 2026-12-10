import { DestroyRef, Directive, effect, ElementRef, inject, input } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { semMovimento } from '../../compartilhado/util';

const desacelerar = (p: number) => 1 - (1 - p) ** 3;

/**
 * Um número que conta de 0 até o valor quando a tela entra (54 → 0, 1, 2… 54), e já mostra o
 * valor final em miniaturas, sem movimento ou quando a tela sai. O número fica fora da leitura de
 * tela (aria-hidden no elemento): quem usa coloca o valor por extenso ao lado, em sr-only.
 */
@Directive({ selector: '[apContar]', host: { 'aria-hidden': 'true' } })
export class Contar {
  readonly apContar = input.required<number>();
  /** Conta quando fica true; com false, mostra o valor final parado. */
  readonly apContarAtivo = input(false);
  readonly apContarAtraso = input(0);
  readonly apContarDuracao = input(1100);

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private quadro = 0;
  private espera: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.parar());
    effect(() => {
      const valor = this.apContar();
      const ativo = this.apContarAtivo();
      const atraso = this.apContarAtraso();
      const duracao = this.apContarDuracao();
      this.parar();
      if (!ativo || semMovimento() || valor === 0) {
        this.el.textContent = numero(valor);
        return;
      }
      this.el.textContent = '0';
      this.espera = setTimeout(() => {
        const inicio = performance.now();
        const passo = (agora: number) => {
          const p = Math.min(1, (agora - inicio) / duracao);
          this.el.textContent = numero(Math.round(desacelerar(p) * valor));
          if (p < 1) this.quadro = requestAnimationFrame(passo);
        };
        this.quadro = requestAnimationFrame(passo);
      }, atraso);
    });
  }

  private parar() {
    cancelAnimationFrame(this.quadro);
    clearTimeout(this.espera);
  }
}
