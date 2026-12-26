import { Component, input } from '@angular/core';

import type { LinhaDoRegistro } from './dados-do-suporte';

const QUANDO = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** As linhas do registro: quando, quem e o que aconteceu. Uma tabela no computador, blocos no celular. */
@Component({
  selector: 'app-linhas-do-registro',
  styles: `
    ol {
      border-top: 1px solid var(--color-linha);
    }
    li {
      display: grid;
      gap: 1px 16px;
      padding: 10px 0;
      border-bottom: 1px solid var(--color-linha);
      font-size: 14.5px;
      line-height: 1.4;
    }
    time {
      color: var(--color-abeto-2);
      font-size: 13.5px;
      font-variant-numeric: tabular-nums;
    }
    .quem {
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .o-que {
      overflow-wrap: anywhere;
    }
    .detalhe {
      color: var(--color-abeto-2);
    }
    @media (width >= 40rem) {
      li {
        grid-template-columns: 10.5rem 9.5rem minmax(0, 1fr);
        align-items: baseline;
      }
    }
  `,
  template: `
    <ol>
      @for (l of linhas(); track l.seq) {
        <li>
          <time [attr.datetime]="l.quando">{{ quando(l.quando) }}</time>
          <span class="quem">{{ l.quem }}</span>
          <span class="o-que">
            {{ l.oQue }}
            @if (l.detalhe) {
              <span class="detalhe">· {{ l.detalhe }}</span>
            }
          </span>
        </li>
      }
    </ol>
  `,
})
export class LinhasDoRegistro {
  readonly linhas = input.required<readonly LinhaDoRegistro[]>();

  protected quando(iso: string): string {
    return QUANDO.format(new Date(iso)).replace(',', '');
  }
}
