import { Component, computed, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import type { Numeros } from './dados-do-suporte';
import { naHora } from './horas-e-minutos';

type NaHora = Numeros['horas'][number];

const DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

/**
 * Em que dia e hora os líderes pedem ajuda, numa grade da semana. Verde: com o Suporte aberto; âmbar: a maior parte chegou com ele
 * fechado (e virou recado), pelo que valia no dia do pedido. É a grade que diz se vale abrir mais cedo ou ficar até mais tarde. O
 * número vai em cada quadrinho, e é uma tabela de verdade para o leitor de tela.
 */
@Component({
  selector: 'app-horas-do-suporte',
  imports: [RouterLink],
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
    .leitura::first-letter {
      text-transform: uppercase;
    }
    .leitura b {
      color: var(--color-abeto);
      font-weight: 650;
    }
    table {
      width: 100%;
      margin-top: 8px;
      border-collapse: separate;
      border-spacing: 2px;
      table-layout: fixed;
      touch-action: pan-y;
    }
    th {
      color: var(--color-abeto-2);
      font-size: 12.5px;
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }
    thead th {
      padding-bottom: 3px;
      white-space: nowrap;
    }
    thead th:first-child,
    tbody th {
      width: 38px;
      text-align: left;
    }
    td {
      height: 26px;
      border-radius: 5px;
      background: color-mix(in oklab, var(--cor) var(--forca), #f3f6f4);
      color: var(--color-abeto);
      font-size: 12.5px;
      font-weight: 650;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    td.aberto {
      --cor: var(--color-ascensao);
    }
    td.fechado {
      --cor: var(--color-plato);
    }
    td.nada {
      background: #f3f6f4;
      color: transparent;
    }
    td.nada.aberto {
      background: #fff;
      box-shadow: inset 0 0 0 1px var(--color-linha);
    }
    /* Só o degrau mais forte leva texto branco, sobre os tons fechados do Suporte: nos outros, o texto escuro é o que se lê. */
    td.escuro {
      --cor: var(--tom-bom);
      color: #fff;
    }
    td.fechado.escuro {
      --cor: var(--tom-atencao);
    }
    td:hover {
      outline: 2px solid var(--color-abeto);
      outline-offset: -1px;
    }
    .legenda {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 18px;
      margin-top: 12px;
      color: var(--color-abeto-2);
      font-size: 13px;
    }
    .legenda span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .legenda i {
      display: inline-flex;
      overflow: hidden;
      border-radius: 4px;
    }
    .legenda i::before,
    .legenda i::after {
      content: '';
      width: 12px;
      height: 12px;
    }
    .legenda .dentro i::before {
      background: color-mix(in oklab, var(--color-ascensao) 30%, #f3f6f4);
    }
    .legenda .dentro i::after {
      background: var(--tom-bom);
    }
    .legenda .fora i::before {
      background: color-mix(in oklab, var(--color-plato) 30%, #f3f6f4);
    }
    .legenda .fora i::after {
      background: var(--tom-atencao);
    }
    .no-celular {
      display: none !important;
    }
    /* No celular o quadrinho é estreito: a hora aparece de três em três, e o número só para o leitor de tela e na frase de cima. */
    @media (width < 48rem) {
      .no-celular {
        display: inline !important;
      }
      td {
        font-size: 0;
      }
      table {
        border-spacing: 1.5px;
      }
      thead th:not(.marca) {
        color: transparent;
      }
      thead th.marca {
        overflow: visible;
      }
    }
  `,
  template: `
    <h3>Quando pedem ajuda</h3>
    <p class="leitura" aria-live="off">
      @if (apontada(); as h) {
        <b>{{ dias[h.dia - 1] }}, {{ naHora(h.hora) }}:</b> {{ quantos(h) }}.
      } @else if (fora().total) {
        <b>{{ numero(fora().quantos) }} de {{ numero(fora().total) }}</b>
        {{ fora().quantos === 1 ? 'chegou' : 'chegaram' }} com o Suporte fechado{{
          fora().pico === null ? '' : ', a maioria ' + naHora(fora().pico!)
        }}.
        <a class="botao-link" [routerLink]="[]" [queryParams]="{ aba: 'ajustes', parte: 'horario' }"
          >Mudar o horário</a
        >
      }
    </p>
    <table (pointerleave)="$event.pointerType === 'mouse' && apontada.set(null)">
      <caption class="sr-only">
        Pedidos de ajuda em cada hora da semana
      </caption>
      <thead>
        <tr>
          <th scope="col"><span class="sr-only">Dia</span></th>
          @for (hora of faixa(); track hora) {
            <th scope="col" [class.marca]="hora % 3 === 0">{{ hora }}h</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (linha of linhas(); track linha.dia) {
          <tr>
            <th scope="row">
              <span aria-hidden="true">{{ dias[linha.dia - 1].slice(0, 3) }}</span><span
                class="sr-only"
                >{{ dias[linha.dia - 1] }}</span
              >
            </th>
            @for (h of linha.horas; track h.hora) {
              <td
                [class.aberto]="!h.fechado"
                [class.fechado]="h.fechado"
                [class.nada]="!h.abertos"
                [class.escuro]="h.forca === 100"
                [style.--forca.%]="h.forca"
                (pointerenter)="apontada.set(h)"
                (click)="apontada.set(h)"
              >
                {{ numero(h.abertos) }}
                @if (h.fora) {
                  <span class="sr-only">, {{ numero(h.fora) }} com o Suporte fechado</span>
                }
              </td>
            }
          </tr>
        }
      </tbody>
    </table>
    <p class="legenda">
      <span class="dentro"><i aria-hidden="true"></i>Com o Suporte aberto</span>
      <span class="fora"><i aria-hidden="true"></i>Com o Suporte fechado</span>
      <span>Quanto mais forte, mais pedidos</span>
      <span class="no-celular">Escolha um quadrinho para ver quantos</span>
    </p>
  `,
})
export class HorasDoSuporte {
  readonly horas = input.required<NaHora[]>();

  protected readonly numero = numero;
  protected readonly naHora = naHora;
  protected readonly dias = DIAS;
  protected readonly apontada = signal<NaHora | null>(null);

  /** Da primeira à última hora em que o Suporte abre ou em que alguém pediu ajuda: a madrugada vazia fica de fora. */
  protected readonly faixa = computed(() => {
    const uteis = this.horas().filter((h) => h.aberto || h.abertos);
    const de = Math.min(8, ...uteis.map((h) => h.hora));
    const ate = Math.max(19, ...uteis.map((h) => h.hora));
    return Array.from({ length: ate - de + 1 }, (_, i) => de + i);
  });
  protected readonly linhas = computed(() => {
    const maior = Math.max(1, ...this.horas().map((h) => h.abertos));
    const faixa = this.faixa();
    return DIAS.map((_, i) => ({
      dia: i + 1,
      horas: this.horas()
        .filter((h) => h.dia === i + 1 && h.hora >= faixa[0] && h.hora <= faixa.at(-1)!)
        // Quatro forças: dá para comparar de longe, e um pedido só já aparece.
        .map((h) => ({
          ...h,
          forca: h.abertos ? 25 * Math.ceil((4 * h.abertos) / maior) : 0,
          fechado: h.abertos ? h.fora * 2 > h.abertos : !h.aberto,
        })),
    }));
  });
  /** O que chegou com o Suporte fechado, e a hora do dia em que isso mais acontece. */
  protected readonly fora = computed(() => {
    const total = this.horas().reduce((soma, h) => soma + h.abertos, 0);
    const porHora = new Map<number, number>();
    for (const h of this.horas()) {
      if (h.fora) porHora.set(h.hora, (porHora.get(h.hora) ?? 0) + h.fora);
    }
    const quantos = [...porHora.values()].reduce((soma, n) => soma + n, 0);
    const [pico, noPico] = [...porHora].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    return { total, quantos, pico: noPico >= 3 && noPico * 2 >= quantos ? pico : null };
  });

  /** "3 pedidos", "5 pedidos, 2 com o Suporte fechado". */
  protected quantos(h: NaHora): string {
    if (!h.abertos) return h.aberto ? 'nenhum pedido' : 'nenhum pedido, com o Suporte fechado';
    const pedidos = h.abertos === 1 ? '1 pedido' : `${numero(h.abertos)} pedidos`;
    if (!h.fora) return pedidos;
    return h.fora === h.abertos
      ? `${pedidos}, com o Suporte fechado`
      : `${pedidos}, ${numero(h.fora)} com o Suporte fechado`;
  }
}
