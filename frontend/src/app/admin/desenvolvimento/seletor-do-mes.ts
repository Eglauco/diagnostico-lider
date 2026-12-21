import { Component, input, output } from '@angular/core';

import { capitalizar, MesDoRanking } from './ranking-e-store';

let proximoId = 0;

/**
 * O mês do ranking: uma lista de escolha (o teclado e o celular já sabem usar) do mês atual ao primeiro
 * (dezembro de 2026). Com um mês só, mostra o nome dele, sem nada para escolher.
 */
@Component({
  selector: 'app-seletor-do-mes',
  host: { class: 'inline-flex max-w-full items-center gap-2' },
  styles: `
    select {
      height: 48px;
      max-width: 100%;
      padding: 0 40px 0 16px;
      border-radius: 999px;
      background: #fff;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      color: var(--color-abeto);
      font-size: 15px;
      font-weight: 600;
      cursor: pointer;
    }
    select:hover {
      box-shadow: inset 0 0 0 1.5px var(--color-abeto-3);
    }
    select:focus-visible {
      outline: 2px solid var(--color-acao);
      outline-offset: 2px;
    }
    .unico {
      display: inline-flex;
      min-height: 40px;
      align-items: center;
      padding: 0 14px;
      border-radius: 999px;
      background: #fff;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      font-size: 15px;
      font-weight: 600;
      white-space: nowrap;
    }
  `,
  template: `
    @if (meses().length > 1) {
      <label [for]="id" class="text-[14px] font-semibold text-abeto-2">Mês</label>
      <select #campo [id]="id" (change)="mudar.emit(campo.value)">
        @for (m of meses(); track m.mes) {
          <option [value]="m.mes" [selected]="m.mes === mes()">{{ capitalizar(m.nome) }}{{ $first ? ' (atual)' : '' }}</option>
        }
      </select>
    } @else if (meses().length === 1) {
      <span class="text-[14px] font-semibold text-abeto-2">Mês</span>
      <span class="unico">{{ capitalizar(meses()[0].nome) }}</span>
    }
  `,
})
export class SeletorDoMes {
  readonly meses = input.required<MesDoRanking[]>();
  /** O mês escolhido (aaaa-mm). */
  readonly mes = input.required<string>();
  readonly mudar = output<string>();

  protected readonly id = `mes-do-ranking-${++proximoId}`;
  protected readonly capitalizar = capitalizar;
}
