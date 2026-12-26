import { Component, computed, input } from '@angular/core';

import { type IconeDoAssunto, TRACOS_DO_ASSUNTO } from '../../compartilhado/assuntos-do-suporte';

@Component({
  selector: 'app-icone-do-assunto',
  host: { 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 24 24" [attr.width]="tamanho()" [attr.height]="tamanho()" focusable="false">
      @for (d of tracos(); track d) {
        <path [attr.d]="d" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      flex: none;
    }
    svg {
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.7;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class DesenhoDoAssunto {
  readonly icone = input.required<IconeDoAssunto>();
  readonly tamanho = input(22);
  /** Um desenho que esta versão ainda não conhece vira o de "Outro". */
  protected readonly tracos = computed(
    () => TRACOS_DO_ASSUNTO[this.icone()] ?? TRACOS_DO_ASSUNTO.outro,
  );
}
