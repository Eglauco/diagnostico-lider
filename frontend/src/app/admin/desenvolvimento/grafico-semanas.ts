import { Component, computed, input, signal } from '@angular/core';

import { nomeDaSemana } from './situacoes';

/**
 * As últimas 12 semanas em colunas (a atual em destaque): o mesmo desenho no time e em cada líder.
 * Colunas finas (até 24 px), ponta arredondada e base reta, 2 px de ar entre elas e uma linha de base
 * só. Passar o mouse ou focar uma coluna mostra o valor; uma tabela escondida repete tudo para o
 * leitor de tela. No modo compacto (a linha de cada líder na lista) fica só o desenho, sem interação.
 */
@Component({
  selector: 'app-grafico-semanas',
  styles: `
    :host {
      display: block;
    }
    .colunas {
      position: relative;
      display: flex;
      align-items: flex-end;
      gap: 2px;
      border-bottom: 1px solid var(--color-linha);
    }
    .coluna {
      display: flex;
      flex: 1 1 0;
      height: 100%;
      align-items: flex-end;
      justify-content: center;
      border-radius: 6px;
      outline: none;
    }
    .coluna:focus-visible {
      box-shadow: inset 0 0 0 2px var(--color-acao);
    }
    .barra {
      display: block;
      width: 100%;
      max-width: 24px;
      min-height: 2px;
      border-radius: 4px 4px 0 0;
      background: var(--cor-barra);
      opacity: 0.38;
      transition: height 600ms var(--ease-mola), opacity 160ms;
    }
    .atual .barra,
    .ativa .barra {
      opacity: 1;
    }
    .vazia .barra {
      min-height: 0;
    }
    .compacto .barra {
      max-width: 6px;
      border-radius: 2px 2px 0 0;
    }
    .dica {
      position: absolute;
      bottom: calc(100% + 8px);
      z-index: 2;
      min-width: 120px;
      padding: 8px 10px;
      border-radius: 12px;
      background: var(--color-abeto);
      color: #fff;
      font-size: 13px;
      line-height: 1.35;
      white-space: nowrap;
      transform: translateX(-50%);
      pointer-events: none;
      box-shadow: 0 12px 28px -16px rgb(15 43 38 / 0.7);
    }
    .dica strong {
      display: block;
      font-size: 15px;
    }
    @media (prefers-reduced-motion: reduce) {
      .barra {
        transition: none;
      }
    }
  `,
  template: `
    <div
      class="colunas"
      [class.compacto]="compacto()"
      [style.height.px]="altura()"
      [style.--cor-barra]="cor()"
      [attr.role]="compacto() ? null : 'group'"
      [attr.aria-label]="compacto() ? null : descricao()"
      [attr.aria-hidden]="compacto() ? 'true' : null"
    >
      @for (v of valores(); track $index; let i = $index; let ultima = $last) {
        <div
          class="coluna"
          [class.atual]="destaque() === null ? ultima : destaque() === i"
          [class.ativa]="ativa() === i"
          [class.vazia]="v === 0"
          [attr.tabindex]="compacto() ? null : 0"
          [attr.aria-label]="compacto() ? null : nomeDaSemana(i) + ': ' + formatar()(v)"
          (pointerenter)="mostrar(i)"
          (pointerleave)="ativa.set(null)"
          (focus)="mostrar(i)"
          (blur)="ativa.set(null)"
        >
          <span class="barra" [style.height.%]="(v / maximo()) * 100"></span>
        </div>
      }
      @let i = ativa();
      @if (i !== null) {
        <div class="dica" [style.left.%]="posicaoDaDica(i)" aria-hidden="true">
          <strong>{{ formatar()(valores()[i]) }}</strong>
          {{ nomeDaSemana(i) }}
          @if (detalhe(); as d) {
            <br />{{ d(i) }}
          }
        </div>
      }
    </div>
    @if (!compacto()) {
      <div class="mt-1.5 flex justify-between text-[12px] text-abeto-2" aria-hidden="true">
        <span>{{ nomeDaSemana(0) }}</span>
        <span>{{ nomeDaSemana(valores().length - 1) }}</span>
      </div>
      <!-- A tabela fica dentro de uma div escondida: tabela não encolhe para 1 px e empurraria a página. -->
      <div class="sr-only">
        <table>
          <caption>{{ descricao() }}</caption>
          <tbody>
            @for (v of valores(); track $index; let i = $index) {
              <tr>
                <th scope="row">{{ nomeDaSemana(i) }}</th>
                <td>{{ formatar()(v) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
})
export class GraficoSemanas {
  readonly valores = input.required<number[]>();
  /** O que o gráfico mostra, para o leitor de tela ("Minutos assistidos por semana"). */
  readonly descricao = input('');
  readonly formatar = input<(v: number) => string>((v) => String(v));
  /** Uma segunda linha na dica (ex.: as horas, quando a coluna é de líderes). */
  readonly detalhe = input<((i: number) => string) | null>(null);
  readonly altura = input(120);
  readonly cor = input('var(--color-acao)');
  readonly compacto = input(false);
  /** O nome de cada coluna, quando não são semanas ("Aula 3"). */
  readonly rotulos = input<string[] | null>(null);
  /** A coluna em destaque (null: a última, a semana atual). */
  readonly destaque = input<number | null>(null);

  protected readonly ativa = signal<number | null>(null);
  protected readonly maximo = computed(() => Math.max(1, ...this.valores()));
  protected readonly nomeDaSemana = (i: number) => this.rotulos()?.[i] ?? nomeDaSemana(i, this.valores().length);

  protected mostrar(i: number): void {
    if (!this.compacto()) this.ativa.set(i);
  }

  /** A dica acima da coluna, sem passar das bordas do gráfico nas primeiras e nas últimas semanas. */
  protected posicaoDaDica(i: number): number {
    return Math.min(84, Math.max(16, ((i + 0.5) / this.valores().length) * 100));
  }
}
