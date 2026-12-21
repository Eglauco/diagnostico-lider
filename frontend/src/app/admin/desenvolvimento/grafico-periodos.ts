import { Component, computed, input, output } from '@angular/core';

import { PeriodoDoHistorico } from './historico-do-lider';

/**
 * Os períodos em colunas (semana a semana, mês a mês…), com o escolhido em destaque e o valor escrito em
 * cima dele. Cada coluna é um botão: tocar escolhe o período. O período de hoje, que ainda não acabou,
 * vai listrado. Passar o mouse ou focar uma coluna mostra o valor dela. No celular, o eixo mostra um
 * rótulo sim, outro não (o nome do escolhido já está no título, logo acima).
 */
@Component({
  selector: 'app-grafico-periodos',
  styles: `
    :host {
      display: block;
    }
    .colunas {
      display: flex;
      align-items: stretch;
      gap: 2px;
      padding-top: 24px;
      border-bottom: 1px solid var(--color-linha);
    }
    .coluna {
      position: relative;
      flex: 1 1 0;
      min-width: 0;
      border-radius: 8px 8px 0 0;
      outline: none;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    .coluna:focus-visible {
      box-shadow: inset 0 0 0 2px var(--color-acao);
    }
    .barra {
      position: absolute;
      bottom: 0;
      left: 50%;
      width: min(100% - 4px, 30px);
      min-height: 2px;
      border-radius: 4px 4px 0 0;
      background: var(--color-abeto);
      opacity: 0.26;
      transform: translateX(-50%);
      transition:
        height 500ms var(--ease-mola),
        opacity 160ms;
    }
    .vazia .barra {
      min-height: 0;
    }
    /* O período de hoje: listrado, porque ainda não acabou. */
    .parcial .barra {
      background: repeating-linear-gradient(-45deg, var(--color-abeto) 0 4px, color-mix(in oklab, var(--color-abeto) 45%, transparent) 4px 7px);
    }
    .coluna:hover .barra {
      opacity: 0.5;
    }
    .escolhida .barra,
    .escolhida:hover .barra {
      opacity: 1;
    }
    .valor {
      position: absolute;
      left: 50%;
      z-index: 1;
      padding: 1px 6px;
      border-radius: 6px;
      color: var(--color-abeto);
      font-size: 12px;
      font-weight: 700;
      line-height: 1.3;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
      opacity: 0;
      transform: translate(-50%, -4px);
      pointer-events: none;
      transition: opacity 120ms;
    }
    .coluna:hover .valor,
    .coluna:focus-visible .valor {
      background: var(--color-abeto);
      color: #fff;
      opacity: 1;
    }
    .escolhida .valor {
      opacity: 1;
    }
    /* Nas pontas, o valor não passa da borda do gráfico. */
    .primeira .valor {
      left: 0;
      transform: translate(0, -4px);
    }
    .ultima .valor {
      right: 0;
      left: auto;
      transform: translate(0, -4px);
    }
    .eixo {
      display: flex;
      gap: 2px;
      margin-top: 6px;
    }
    .eixo span {
      flex: 1 1 0;
      min-width: 0;
      overflow: hidden;
      color: var(--color-abeto-2);
      font-size: 11.5px;
      line-height: 1.2;
      text-align: center;
      text-overflow: clip;
      white-space: nowrap;
    }
    .eixo .escolhido {
      color: var(--color-abeto);
      font-weight: 700;
    }
    @media (width < 48rem) {
      .eixo .alterna {
        visibility: hidden;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .barra {
        transition: none;
      }
    }
  `,
  template: `
    <div class="colunas" role="group" [attr.aria-label]="descricao()" [style.height.px]="altura()">
      @for (p of periodos(); track p.chave; let i = $index; let primeira = $first; let ultima = $last) {
        <button
          type="button"
          class="coluna"
          [class.escolhida]="i === escolhida()"
          [class.parcial]="p.atual"
          [class.vazia]="p.minutos <= 0"
          [class.primeira]="primeira && periodos().length > 2"
          [class.ultima]="ultima && periodos().length > 2"
          [attr.aria-pressed]="i === escolhida()"
          [attr.aria-label]="p.nome + ': ' + formatar()(p.minutos) + (p.atual ? ', até hoje' : '')"
          (click)="escolher.emit(i)"
        >
          <span class="barra" [style.height.%]="(p.minutos / maximo()) * 100"></span>
          <span class="valor" [style.bottom]="'calc(' + (p.minutos / maximo()) * 100 + '% + 2px)'" aria-hidden="true">{{ formatar()(p.minutos) }}</span>
        </button>
      }
    </div>
    <div class="eixo" aria-hidden="true">
      @for (p of periodos(); track p.chave; let i = $index) {
        <span [class.escolhido]="i === escolhida()" [class.alterna]="alterna(i)">{{ p.curto }}</span>
      }
    </div>
  `,
})
export class GraficoPeriodos {
  readonly periodos = input.required<PeriodoDoHistorico[]>();
  /** A posição do período escolhido na lista. */
  readonly escolhida = input.required<number>();
  readonly formatar = input<(minutos: number) => string>((m) => String(m));
  /** Para o leitor de tela: "Tempo assistido, mês a mês". */
  readonly descricao = input('');
  readonly altura = input(150);

  readonly escolher = output<number>();

  protected readonly maximo = computed(() => Math.max(1, ...this.periodos().map((p) => p.minutos)));

  /** No celular, com mais de 7 colunas, um rótulo sim, outro não (sempre o último). */
  protected alterna(i: number): boolean {
    const n = this.periodos().length;
    return n > 7 && (n - 1 - i) % 2 === 1;
  }
}
