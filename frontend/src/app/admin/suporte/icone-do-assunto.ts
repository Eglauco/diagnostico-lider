import { Component, computed, input } from '@angular/core';

import { IconeDoAssunto, TRACOS_DO_ASSUNTO } from '../../compartilhado/assuntos-do-suporte';

/** O desenho de um assunto do Suporte, igual ao que o líder vê. */
@Component({
  selector: 'app-icone-do-assunto',
  host: { 'aria-hidden': 'true', class: 'inline-flex flex-none' },
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      [attr.width]="tamanho()"
      [attr.height]="tamanho()"
    >
      @for (t of tracos(); track t) {
        <path [attr.d]="t" />
      }
    </svg>
  `,
})
export class DesenhoDoAssunto {
  readonly icone = input.required<IconeDoAssunto>();
  readonly tamanho = input(22);
  protected readonly tracos = computed(
    () => TRACOS_DO_ASSUNTO[this.icone()] ?? TRACOS_DO_ASSUNTO.outro,
  );
}
