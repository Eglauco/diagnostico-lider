import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import type { Avaliacoes } from './dados-do-suporte';

/**
 * O que os líderes acharam: o NPS (só a partir de 10 notas), quantas vezes saiu cada nota, de 0 a 10, e se o problema foi resolvido.
 * Os três grupos do NPS vão com nome e conta, além da cor.
 */
@Component({
  selector: 'app-avaliacoes-do-suporte',
  imports: [RouterLink],
  styleUrls: ['./suporte.css'],
  styles: `
    h3 {
      font: 700 20px/1.2 var(--font-display);
      font-stretch: 88%;
      letter-spacing: -0.01em;
    }
    .partes {
      display: grid;
      gap: 22px;
      margin-top: 14px;
    }
    .nps strong {
      display: block;
      font: 700 56px/0.95 var(--font-display);
      font-stretch: 84%;
      letter-spacing: -0.03em;
      font-variant-numeric: tabular-nums;
    }
    .nps p,
    .explica {
      margin-top: 6px;
      color: var(--color-abeto-2);
      font-size: 14px;
      line-height: 1.45;
    }
    .nps b {
      color: var(--color-abeto);
      font-weight: 650;
    }
    .colunas {
      display: grid;
      height: 108px;
      grid-template-columns: repeat(11, minmax(0, 1fr));
      align-items: end;
      gap: 2px;
    }
    .colunas li {
      display: flex;
      height: 100%;
      flex-direction: column;
      justify-content: flex-end;
      align-items: center;
      color: var(--color-abeto);
      font-size: 12.5px;
      font-weight: 650;
      font-variant-numeric: tabular-nums;
    }
    .barra {
      width: min(100%, 34px);
      min-height: 2px;
      border-radius: 4px 4px 0 0;
      background: var(--cor);
    }
    .zero .barra {
      background: var(--color-linha);
    }
    .notas,
    .grupos {
      display: grid;
      grid-template-columns: repeat(11, minmax(0, 1fr));
      gap: 2px;
    }
    .notas {
      padding-top: 5px;
      border-top: 1px solid var(--color-linha);
      color: var(--color-abeto-2);
      font-size: 13px;
      text-align: center;
      font-variant-numeric: tabular-nums;
    }
    .grupos {
      margin-top: 6px;
      font-size: 13px;
      line-height: 1.3;
    }
    .grupos span {
      padding-top: 5px;
      border-top: 3px solid var(--cor);
      color: var(--color-abeto-2);
    }
    .grupos b {
      display: block;
      color: var(--color-abeto);
      font-size: 15px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }
    .grupos span:nth-child(1) {
      grid-column: span 7;
    }
    .grupos span:nth-child(2),
    .grupos span:nth-child(3) {
      grid-column: span 2;
    }
    .detratores {
      --cor: var(--color-travada);
    }
    .neutros {
      --cor: var(--color-plato);
    }
    .promotores {
      --cor: var(--color-ascensao);
    }
    .resolveu {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px 18px;
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid var(--color-linha);
      font-size: 14.5px;
    }
    .resolveu dt {
      width: 100%;
      color: var(--color-abeto-2);
      font-size: 14px;
    }
    .resolveu dd strong {
      font-size: 17px;
      font-variant-numeric: tabular-nums;
    }
    .ver {
      display: inline-flex;
      min-height: 44px;
      align-items: center;
      margin-top: 8px;
    }
    @media (width >= 48rem) {
      .partes {
        grid-template-columns: minmax(0, 13rem) minmax(0, 1fr);
        gap: 32px;
      }
    }
  `,
  template: `
    <h3>O que os líderes acharam</h3>
    @if (a().responderam || resolveu().total) {
      <div class="partes">
        <div class="nps">
          @if (a().nps !== null) {
            <strong>{{ sinal(a().nps!) }}</strong>
            <p>
              <b>NPS do atendimento</b>, de −100 a 100: a parte que deu 9 ou 10 menos a que deu até
              6.
            </p>
          } @else {
            <strong>{{ decimal(a().media) }}</strong>
            <p><b>Nota média.</b> O NPS aparece a partir de 10 notas.</p>
          }
          <p>
            {{ numero(a().responderam) }} de {{ numero(a().atendidos) }}
            {{ a().responderam === 1 ? 'deu nota' : 'deram nota'
            }}{{ a().nps !== null ? '. A média é ' + decimal(a().media) : '' }}.
            @if (a().poucas && a().nps !== null) {
              Ainda são poucas: o número muda bastante a cada nota.
            }
          </p>
        </div>
        <div>
          <ul class="colunas" aria-label="Quantas vezes saiu cada nota">
            @for (n of notas(); track n.nota) {
              <li [class]="n.grupo" [class.zero]="!n.quantas">
                <span class="sr-only">Nota {{ n.nota }}: </span>
                <span
                  >{{ n.quantas ? numero(n.quantas) : '' }}
                  @if (!n.quantas) {
                    <span class="sr-only">nenhuma</span>
                  }
                </span>
                <span class="barra" [style.height.%]="n.altura" aria-hidden="true"></span>
              </li>
            }
          </ul>
          <div class="notas" aria-hidden="true">
            @for (n of notas(); track n.nota) {
              <span>{{ n.nota }}</span>
            }
          </div>
          <div class="grupos">
            <span class="detratores"
              >Até 6 <b>{{ numero(a().detratores) }}</b></span
            >
            <span class="neutros"
              >7 e 8 <b>{{ numero(a().neutros) }}</b></span
            >
            <span class="promotores"
              >9 e 10 <b>{{ numero(a().promotores) }}</b></span
            >
          </div>
        </div>
      </div>
      @if (resolveu().total) {
        <dl class="resolveu">
          <dt>Seu problema foi resolvido?</dt>
          <dd>
            <strong>{{ numero(a().sim) }}</strong> sim
          </dd>
          <dd>
            <strong>{{ numero(a().emParte) }}</strong> em parte
          </dd>
          <dd>
            <strong>{{ numero(a().nao) }}</strong> não
          </dd>
        </dl>
      }
      <a
        class="botao-link ver"
        [routerLink]="[]"
        [queryParams]="{ aba: 'historico', avaliacao: 'atencao' }"
        >Ver as avaliações que pedem atenção</a
      >
    } @else {
      <p class="explica">
        Ninguém avaliou neste período. A pergunta aparece para o líder no fim de cada atendimento.
      </p>
    }
  `,
})
export class AvaliacoesDoSuporte {
  readonly a = input.required<Avaliacoes>();

  protected readonly numero = numero;
  protected readonly resolveu = computed(() => ({
    total: this.a().sim + this.a().emParte + this.a().nao,
  }));
  protected readonly notas = computed(() => {
    const maior = Math.max(1, ...this.a().notas);
    return this.a().notas.map((quantas, nota) => ({
      nota,
      quantas,
      // A conta fica em cima da coluna: sobra lugar para ela na mais alta.
      altura: (82 * quantas) / maior,
      grupo: nota <= 6 ? 'detratores' : nota <= 8 ? 'neutros' : 'promotores',
    }));
  });

  protected sinal(n: number): string {
    return n < 0 ? `−${-n}` : String(n);
  }

  protected decimal(n: number | null): string {
    return n === null ? '–' : n.toLocaleString('pt-BR', { minimumFractionDigits: 1 });
  }
}
