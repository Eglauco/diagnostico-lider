import { Component, input } from '@angular/core';

/**
 * A faixa do alto do perfil, como a capa do LinkedIn: na cor do líder (a mesma do círculo com a inicial), com uma
 * luz no canto e um riscado fino. Decorativa. A altura vem de quem usa (--capa-altura).
 */
@Component({
  selector: 'app-capa-do-perfil',
  template: '',
  host: { 'aria-hidden': 'true', '[style.--cor]': 'cor()' },
  styles: `
    :host {
      display: block;
      height: var(--capa-altura, 56px);
      background:
        repeating-linear-gradient(135deg, rgba(255, 255, 255, 0.05) 0 1px, transparent 1px 14px),
        radial-gradient(80% 150% at 100% 0%, color-mix(in oklab, var(--cor) 60%, #fff 22%) 0%, transparent 62%),
        linear-gradient(115deg, color-mix(in oklab, var(--cor) 55%, #0b0c0d) 0%, var(--cor) 100%);
    }
  `,
})
export class CapaDoPerfil {
  readonly cor = input.required<string>();
}
