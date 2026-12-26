import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

import { SuporteDoPortal } from './suporte-do-portal';

/** O que fica embaixo na tela do Suporte (o campo de escrever, o fim): os avisos rápidos aparecem acima dele, com a altura que tiver. */
@Directive({ selector: '[appPeDoSuporte]' })
export class PeDoSuporte {
  constructor() {
    const suporte = inject(SuporteDoPortal);
    const no = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destruir = inject(DestroyRef);
    destruir.onDestroy(() => suporte.pe.set(0));
    afterNextRender(() => {
      const observador = new ResizeObserver(() => suporte.pe.set(no.offsetHeight));
      observador.observe(no);
      destruir.onDestroy(() => observador.disconnect());
    });
  }
}
