import { afterNextRender, DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

/**
 * Diz se o elemento está à vista, cada vez que isso muda: o botão que fica preso no pé da tela só aparece enquanto o de verdade não
 * está nela.
 */
@Directive({ selector: '[appNaTela]' })
export class NaTela {
  readonly naTela = output<boolean>({ alias: 'appNaTela' });

  constructor() {
    const elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const observador = new IntersectionObserver((entradas) =>
        this.naTela.emit(entradas[entradas.length - 1].isIntersecting),
      );
      observador.observe(elemento);
      destruir.onDestroy(() => observador.disconnect());
    });
  }
}
