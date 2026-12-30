import { Component, computed, input } from '@angular/core';

import { fmt, ItemDaLoja } from './dados-da-loja';

interface Degrau {
  id: string;
  altura: number;
  /** De 0 a 1: quanto do degrau o saldo já cobre. */
  cheio: number;
  proximo: boolean;
  rotulo: string | null;
}

/**
 * A escada dos créditos: os preços da Loja em degraus, do mais barato ao mais caro (itens com o mesmo preço dividem o
 * degrau). Os que o seu saldo alcança ficam dourados; o próximo enche aos poucos e leva o "Você". O texto ao lado diz o mesmo (a escada
 * é escondida do leitor de tela).
 */
@Component({
  selector: 'app-escada-dos-creditos',
  template: `
    <div class="degraus">
      @for (d of degraus(); track d.id) {
        <span
          class="degrau"
          [class.alcancado]="d.cheio === 1"
          [class.proximo]="d.proximo"
          [style.height.%]="d.altura"
          [style.--cheio]="d.cheio"
          [style.--atraso.ms]="$index * 45"
        >
          @if (d.proximo) {
            <span class="voce">Você</span>
          }
        </span>
      }
    </div>
    <div class="rotulos">
      @for (d of degraus(); track d.id) {
        <span [class.forte]="d.proximo">{{ d.rotulo }}</span>
      }
    </div>
  `,
  host: { 'aria-hidden': 'true', '[style.--n]': 'degraus().length' },
  styles: `
    :host {
      display: block;
    }
    .degraus {
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
      align-items: end;
      gap: 4px;
      height: 92px;
      padding-top: 26px;
    }
    .degrau {
      position: relative;
      border-radius: 5px 5px 2px 2px;
      background: rgba(255, 255, 255, 0.08);
      transform-origin: bottom;
    }
    .degrau::after {
      content: '';
      position: absolute;
      right: 0;
      bottom: 0;
      left: 0;
      height: calc(var(--cheio) * 100%);
      border-radius: inherit;
      background: var(--credito);
    }
    .degrau.alcancado::after {
      background: linear-gradient(180deg, #ffd978, var(--credito));
    }
    .degrau.proximo {
      box-shadow: inset 0 0 0 1.5px rgba(255, 201, 77, 0.7);
    }
    .degrau.proximo::after {
      background: rgba(255, 201, 77, 0.55);
    }
    .voce {
      position: absolute;
      bottom: calc(100% + 6px);
      left: 50%;
      padding: 3px 7px;
      border-radius: 999px;
      background: var(--credito);
      color: #1b1406;
      font-size: 11px;
      font-weight: 800;
      line-height: 1;
      white-space: nowrap;
      transform: translateX(-50%);
    }
    .rotulos {
      display: grid;
      grid-template-columns: repeat(var(--n), minmax(0, 1fr));
      gap: 4px;
      margin-top: 6px;
    }
    .rotulos span {
      overflow: visible;
      color: var(--pl-texto-3);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      text-align: center;
      white-space: nowrap;
    }
    .rotulos span:first-child {
      text-align: left;
    }
    .rotulos span:last-child {
      text-align: right;
    }
    .rotulos .forte {
      color: var(--credito-texto);
      font-weight: 700;
    }
    @media (min-width: 64rem) {
      .degraus {
        gap: 6px;
        height: 112px;
      }
      .rotulos {
        gap: 6px;
      }
    }
    @media (prefers-reduced-motion: no-preference) {
      .degrau {
        animation: subir 700ms var(--pl-curva) both;
        animation-delay: var(--atraso);
      }
      .voce {
        animation: surgir 400ms ease-out 650ms both;
      }
    }
    @keyframes subir {
      from {
        transform: scaleY(0.05);
      }
    }
    @keyframes surgir {
      from {
        opacity: 0;
        transform: translate(-50%, 4px);
      }
    }
  `,
})
export class EscadaDosCreditos {
  readonly saldo = input.required<number>();
  /** Os itens do catálogo, do mais barato ao mais caro. */
  readonly itens = input.required<ItemDaLoja[]>();

  protected readonly degraus = computed<Degrau[]>(() => {
    const itens = [...new Map(this.itens().map((i) => [i.preco, i])).values()].sort((a, b) => a.preco - b.preco);
    const saldo = this.saldo();
    const n = itens.length;
    let proximo = itens.findIndex((i) => i.preco > saldo);
    if (proximo < 0) proximo = n - 1;
    // Os rótulos: o primeiro, o último e o próximo (se não encostar nos outros dois).
    const mostrar = new Set([0, n - 1, proximo]);
    if (proximo === 1) mostrar.delete(0);
    if (proximo === n - 2) mostrar.delete(n - 1);
    return itens.map((item, i) => {
      const antes = i ? itens[i - 1].preco : 0;
      const cheio = saldo >= item.preco ? 1 : saldo <= antes ? 0 : (saldo - antes) / (item.preco - antes);
      return {
        id: item.id,
        altura: n > 1 ? 20 + (80 * i) / (n - 1) : 100,
        cheio,
        proximo: i === proximo,
        rotulo: mostrar.has(i) ? fmt(item.preco) : null,
      };
    });
  });
}
