import { Component, computed, input, signal } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { comecoDoMes, daSemana, diaCurto, diaPorExtenso, maisDias, nomeDoMes } from './dias';
import type { Numeros } from './dados-do-suporte';

interface Coluna {
  chave: string;
  nome: string;
  curto: string;
  abertos: number;
  encerrados: number;
  altura: number;
  /** ", até agora", ", só de 24/12 a 27/12": a semana ou o mês que o período corta, ou que ainda não acabou (vazia: inteiro). */
  parte: string;
}

/**
 * Os pedidos de ajuda ao longo do período, em colunas: por dia até um mês, por semana até quatro meses, por mês daí em diante. Tocar ou
 * passar por cima escreve o dia e o número na frase de cima (a área de toque é a coluna inteira). "Ver em tabela" mostra tudo.
 */
@Component({
  selector: 'app-dias-do-suporte',
  styleUrls: ['./suporte.css'],
  styles: `
    h3 {
      font: 700 20px/1.2 var(--font-display);
      font-stretch: 88%;
      letter-spacing: -0.01em;
    }
    .leitura {
      min-height: 42px;
      margin-top: 4px;
      color: var(--color-abeto-2);
      font-size: 14px;
      line-height: 1.5;
    }
    .leitura b {
      color: var(--color-abeto);
      font-weight: 650;
    }
    .colunas {
      display: flex;
      height: 176px;
      align-items: stretch;
      margin-top: 8px;
      border-bottom: 1px solid var(--color-linha);
      touch-action: pan-y;
    }
    .colunas span {
      position: relative;
      min-width: 0;
      flex: 1;
    }
    .colunas i {
      position: absolute;
      right: 1px;
      bottom: 0;
      left: 1px;
      max-width: 34px;
      min-height: 2px;
      margin-inline: auto;
      border-radius: 4px 4px 0 0;
      background: var(--color-abeto);
    }
    .colunas .zero i {
      min-height: 0;
    }
    .colunas .parcial i {
      background: repeating-linear-gradient(
        -45deg,
        var(--color-abeto) 0 4px,
        color-mix(in oklab, var(--color-abeto) 45%, transparent) 4px 7px
      );
    }
    .colunas.apontando span:not(.apontada) i {
      opacity: 0.3;
    }
    .eixo {
      position: relative;
      height: 20px;
      margin-top: 5px;
      color: var(--color-abeto-2);
      font-size: 12.5px;
      font-variant-numeric: tabular-nums;
    }
    .eixo span {
      position: absolute;
      transform: translateX(-50%);
      white-space: nowrap;
    }
    .eixo .na-ponta {
      right: 0;
      left: auto !important;
      transform: none;
    }
    .eixo .no-comeco {
      left: 0 !important;
      transform: none;
    }
    details {
      margin-top: 10px;
    }
    summary {
      display: inline-flex;
      min-height: 44px;
      align-items: center;
      cursor: pointer;
      list-style: none;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    .rola {
      max-height: 280px;
      /* Os números não encostam na barra de rolagem. */
      padding-right: 12px;
      overflow-y: auto;
    }
    table {
      width: 100%;
      font-size: 14px;
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: 7px 0;
      border-top: 1px solid var(--color-linha);
      font-weight: 450;
      text-align: right;
    }
    th:first-child {
      text-align: left;
    }
    thead th {
      border: 0;
      color: var(--color-abeto-2);
      font-size: 13px;
      font-weight: 600;
    }
  `,
  template: `
    <h3>{{ titulo() }}</h3>
    <p class="leitura">
      @if (apontada(); as c) {
        <b>{{ c.nome }}{{ c.parte }}:</b> {{ pedidos(c.abertos)
        }}{{ c.encerrados ? ' e ' + encerrados(c.encerrados) : '' }}.
      } @else if (maior(); as c) {
        O maior movimento foi {{ c.de }}<b>{{ c.nome }}{{ c.parte }}</b
        >, com {{ pedidos(c.abertos) }}.
      }
    </p>
    <div
      class="colunas"
      role="img"
      [class.apontando]="apontada()"
      [attr.aria-label]="titulo() + ': os números estão em Ver em tabela'"
      (pointermove)="aponta($event)"
      (pointerdown)="aponta($event)"
      (pointerleave)="$event.pointerType === 'mouse' && onde.set(null)"
    >
      @for (c of colunas(); track c.chave) {
        <span
          [class.zero]="!c.abertos"
          [class.parcial]="c.parte"
          [class.apontada]="$index === onde()"
          ><i [style.height.%]="c.altura"></i
        ></span>
      }
    </div>
    <div class="eixo" aria-hidden="true">
      @for (r of eixo(); track r.texto) {
        <span
          [style.left.%]="r.lugar"
          [class.no-comeco]="r.lugar < 4"
          [class.na-ponta]="r.lugar > 96"
          >{{ r.texto }}</span
        >
      }
    </div>
    <details>
      <summary class="botao-link">Ver em tabela</summary>
      <div class="rola" tabindex="0" role="region" [attr.aria-label]="titulo()">
        <table>
          <thead>
            <tr>
              <th scope="col">{{ cabeca() }}</th>
              <th scope="col">Pedidos</th>
              <th scope="col">Encerrados</th>
            </tr>
          </thead>
          <tbody>
            @for (c of colunas(); track c.chave) {
              <tr>
                <th scope="row">{{ c.nome }}{{ c.parte }}</th>
                <td>{{ numero(c.abertos) }}</td>
                <td>{{ numero(c.encerrados) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </details>
  `,
})
export class DiasDoSuporte {
  readonly dias = input.required<Numeros['dias']>();
  readonly hoje = input.required<string>();

  protected readonly numero = numero;
  protected readonly onde = signal<number | null>(null);
  protected readonly por = computed<'dia' | 'semana' | 'mes'>(() => {
    const n = this.dias().length;
    return n <= 31 ? 'dia' : n <= 124 ? 'semana' : 'mes';
  });
  protected readonly titulo = computed(
    () => ({ dia: 'Dia a dia', semana: 'Semana a semana', mes: 'Mês a mês' })[this.por()],
  );
  protected readonly cabeca = computed(
    () => ({ dia: 'Dia', semana: 'Semana', mes: 'Mês' })[this.por()],
  );

  protected readonly colunas = computed<Coluna[]>(() => {
    const por = this.por();
    const grupos = new Map<string, Grupo>();
    for (const d of this.dias()) {
      const chave = por === 'dia' ? d.dia : por === 'mes' ? d.dia.slice(0, 7) : segunda(d.dia);
      const g = grupos.get(chave) ?? { abertos: 0, encerrados: 0, de: d.dia, ate: d.dia };
      g.abertos += d.abertos;
      g.encerrados += d.encerrados;
      g.ate = d.dia;
      grupos.set(chave, g);
    }
    const maior = Math.max(1, ...[...grupos.values()].map((g) => g.abertos));
    return [...grupos].map(([chave, g]) => ({
      chave,
      nome: this.nome(chave),
      curto: por === 'mes' ? nomeDoMes(chave).slice(0, 3) : diaCurto(chave).slice(0, 5),
      abertos: g.abertos,
      encerrados: g.encerrados,
      altura: (100 * g.abertos) / maior,
      parte: this.parte(g),
    }));
  });
  /** Até sete datas embaixo, cada uma no meio da coluna dela: com mais, elas se encostam no celular. */
  protected readonly eixo = computed(() => {
    const c = this.colunas();
    const marcas = c.length <= 7 ? c.length : 5;
    return Array.from({ length: marcas }, (_, i) => {
      const onde = marcas === 1 ? 0 : Math.round((i * (c.length - 1)) / (marcas - 1));
      return { texto: c[onde].curto, lugar: (100 * (onde + 0.5)) / c.length };
    });
  });
  protected readonly apontada = computed(() => {
    const i = this.onde();
    return i === null ? null : (this.colunas()[i] ?? null);
  });
  protected readonly maior = computed(() => {
    const c = this.colunas().reduce<Coluna | null>(
      (m, x) => (x.abertos > (m?.abertos ?? 0) ? x : m),
      null,
    );
    if (!c) return null;
    const noSabado = this.por() === 'dia' && daSemana(c.chave) > 4;
    return { ...c, de: noSabado ? 'no ' : this.por() === 'mes' ? 'em ' : 'na ' };
  });

  protected aponta(e: PointerEvent): void {
    const area = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const n = this.colunas().length;
    const i = Math.floor(((e.clientX - area.left) / area.width) * n);
    this.onde.set(Math.min(n - 1, Math.max(0, i)));
  }

  protected pedidos(n: number): string {
    if (!n) return 'nenhum pedido';
    return n === 1 ? '1 pedido' : `${numero(n)} pedidos`;
  }

  protected encerrados(n: number): string {
    return n === 1 ? '1 encerrado' : `${numero(n)} encerrados`;
  }

  private nome(chave: string): string {
    if (this.por() === 'dia') return diaPorExtenso(chave);
    if (this.por() === 'mes') return `${nomeDoMes(chave)} de ${chave.slice(0, 4)}`;
    return `semana de ${diaCurto(chave)}`;
  }

  /** O período corta a primeira e a última semana (ou mês): sem dizer, elas parecem fracas. */
  private parte(g: Grupo): string {
    if (g.ate === this.hoje()) return ', até agora';
    if (this.por() === 'dia') return '';
    const comeco = this.por() === 'semana' ? segunda(g.de) : comecoDoMes(g.de);
    const fim =
      this.por() === 'semana'
        ? maisDias(comeco, 6)
        : maisDias(comecoDoMes(maisDias(comeco, 31)), -1);
    if (g.de === comeco && g.ate === fim) return '';
    const curto = (dia: string) => diaCurto(dia).slice(0, 5);
    return g.de === g.ate
      ? `, só o dia ${curto(g.de)}`
      : `, só de ${curto(g.de)} a ${curto(g.ate)}`;
  }
}

interface Grupo {
  abertos: number;
  encerrados: number;
  /** O primeiro e o último dia dele que estão no período. */
  de: string;
  ate: string;
}

/** A segunda-feira da semana de um dia. */
function segunda(dia: string): string {
  const naSemana = new Date(`${dia}T00:00:00Z`).getUTCDay();
  return maisDias(dia, naSemana === 0 ? -6 : 1 - naSemana);
}
