import { afterNextRender, DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

/** Avisa quando o elemento sai da tela (true) e quando volta a aparecer (false). */
@Directive({ selector: '[appAoSair]' })
export class AoSair {
  readonly saiu = output<boolean>();

  constructor() {
    const elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const observador = new IntersectionObserver(([e]) => this.saiu.emit(!e.isIntersecting));
      observador.observe(elemento);
      destruir.onDestroy(() => observador.disconnect());
    });
  }
}
