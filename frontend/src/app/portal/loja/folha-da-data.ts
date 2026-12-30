import { Component, computed, input } from '@angular/core';

import { folhaDe } from './encontros';

/**
 * A folha do calendário: o mês, o dia e o dia da semana de um encontro, no horário de Brasília. É desenho: o texto ao
 * lado diz a data por extenso, e o leitor de tela lê só ele.
 */
@Component({
  selector: 'app-folha-da-data',
  template: `
    @let f = folha();
    <span class="mes">{{ f.mes }}</span>
    <span class="dia">{{ f.dia }}</span>
    <span class="semana">{{ f.semana }}</span>
  `,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: grid;
      flex: none;
      align-content: center;
      justify-items: center;
      width: 54px;
      padding: 7px 0 8px;
      border-radius: 12px;
      background: #edf2ef;
      color: #0f2b26;
      line-height: 1;
    }
    .mes {
      color: #1c6b4c;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .dia {
      margin-top: 3px;
      font-family: var(--pl-fonte-titulo);
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
    }
    .semana {
      margin-top: 3px;
      font-size: 11px;
      font-weight: 600;
    }
  `,
})
export class FolhaDaData {
  readonly data = input.required<Date>();
  protected readonly folha = computed(() => folhaDe(this.data()));
}
