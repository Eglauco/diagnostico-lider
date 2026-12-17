import { Component, computed, input } from '@angular/core';

import { SITUACOES, SituacaoDoItem } from './itens-api';

/**
 * O rótulo da situação de um item: o símbolo (cheio, meio, vazio, riscado) e o texto, para nunca depender
 * só da cor. `esgotado` acrescenta o aviso de estoque zerado ou edição acabada, que não é uma situação.
 */
@Component({
  selector: 'app-item-situacao',
  template: `
    <span class="chip-situacao" [style.background]="s().fundo" [style.color]="s().texto">
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        @switch (s().simbolo) {
          @case ('cheio') {
            <circle cx="6" cy="6" r="5" fill="currentColor" />
          }
          @case ('meio') {
            <circle cx="6" cy="6" r="4.25" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path d="M6 1.75a4.25 4.25 0 0 1 0 8.5z" fill="currentColor" />
          }
          @case ('vazio') {
            <circle
              cx="6"
              cy="6"
              r="4.25"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-dasharray="2.2 1.6"
            />
          }
          @case ('riscado') {
            <rect
              x="1.5"
              y="2.5"
              width="9"
              height="7"
              rx="1.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
            />
            <path d="M1.5 5h9" stroke="currentColor" stroke-width="1.5" />
          }
        }
      </svg>
      {{ s().rotulo }}
    </span>
    @if (esgotado()) {
      <span class="chip-situacao esgotado">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <circle cx="6" cy="6" r="4.25" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M3 9l6-6" stroke="currentColor" stroke-width="1.5" />
        </svg>
        Esgotado
      </span>
    }
  `,
  host: { class: 'inline-flex flex-wrap items-center gap-1.5' },
  styles: `
    .chip-situacao {
      display: inline-flex;
      min-height: 26px;
      align-items: center;
      gap: 6px;
      padding: 0 10px;
      border-radius: 999px;
      box-shadow: inset 0 0 0 1px rgb(15 43 38 / 0.12);
      font-size: 12.5px;
      font-weight: 700;
      line-height: 1;
      white-space: nowrap;
    }
    .esgotado {
      background: var(--color-travada-suave);
      color: #a52b40;
    }
  `,
})
export class ItemSituacao {
  readonly situacao = input.required<SituacaoDoItem>();
  readonly esgotado = input(false);
  protected readonly s = computed(() => SITUACOES[this.situacao()]);
}
