import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, linkedSignal, output } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { tempo } from './historico-do-lider';
import { COR_DA_FAIXA, DiaDoCalendario, diaPorExtenso, FAIXAS_DO_DIA, MesDoCalendario, RitmoDoLider } from './ritmo-do-lider';

const INICIAIS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const CURTOS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

/**
 * O dia a dia do período num calendário: a semana em 7 dias grandes, o mês como uma folhinha e o
 * semestre e o ano em meses pequenos (tocar num deles abre o mês). Cada dia pinta pela faixa fixa de
 * minutos (a mesma em qualquer período); o ponto marca o dia em que entrou e não assistiu. Tocar num dia
 * conta o que houve nele, na linha de baixo (que, sem toque, mostra o dia de mais tempo).
 */
@Component({
  selector: 'app-calendario-do-ritmo',
  imports: [NgTemplateOutlet],
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    .cabeca,
    .grade {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 4px;
    }
    .cabeca {
      margin-bottom: 4px;
      color: var(--color-abeto-2);
      font-size: 11.5px;
      font-weight: 600;
      text-align: center;
    }
    .dia {
      position: relative;
      display: grid;
      aspect-ratio: 1;
      min-height: 40px;
      place-items: center;
      border-radius: 10px;
      color: var(--color-abeto);
      font-size: 13.5px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      box-shadow: inset 0 0 0 1px rgb(15 43 38 / 0.06);
      -webkit-tap-highlight-color: transparent;
    }
    /* No celular, quadrado (a largura da coluna); no computador o quadrado passaria de 90 px e o
       mês ficaria alto demais: a altura para em 60 e a largura segue a coluna. */
    .grade .dia {
      aspect-ratio: auto;
      height: min(60px, calc((100cqi - 24px) / 7));
    }
    button.dia {
      cursor: pointer;
      transition: transform 120ms;
    }
    button.dia:active {
      transform: scale(0.94);
    }
    button.dia:focus-visible {
      outline: 2px solid var(--color-acao);
      outline-offset: 2px;
    }
    .dia.escuro {
      color: #fff;
    }
    .dia.hoje {
      box-shadow: inset 0 0 0 2px var(--color-abeto);
    }
    .dia.escolhido {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .dia.fora {
      background: transparent;
      color: var(--color-abeto-3);
      font-weight: 500;
      box-shadow: inset 0 0 0 1px rgb(15 43 38 / 0.08);
      opacity: 0.55;
    }
    .ponto {
      position: absolute;
      bottom: 5px;
      left: 50%;
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--color-abeto-2);
      transform: translateX(-50%);
    }
    /* A semana: os 7 dias grandes, com o dia da semana em cima e o tempo embaixo. */
    .semana {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 6px;
    }
    .semana-dia {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 4px;
      text-align: center;
    }
    .semana-nome {
      color: var(--color-abeto-2);
      font-size: 11.5px;
      font-weight: 600;
    }
    .semana-tempo {
      color: var(--color-abeto-2);
      font-size: 11.5px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    /* O semestre e o ano: os meses pequenos, cada um um botão que abre o mês. */
    .meses {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    @media (width >= 48rem) {
      .meses {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
      .meses.seis {
        grid-template-columns: repeat(6, minmax(0, 1fr));
      }
    }
    .mes {
      display: block;
      width: 100%;
      padding: 8px 8px 10px;
      border-radius: 14px;
      text-align: left;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      transition:
        background-color 160ms,
        box-shadow 160ms;
      -webkit-tap-highlight-color: transparent;
    }
    button.mes:hover {
      background: var(--color-nevoa-2);
      box-shadow: inset 0 0 0 1px var(--color-abeto-3);
    }
    button.mes:focus-visible {
      outline: 2px solid var(--color-acao);
      outline-offset: 2px;
    }
    .mes.atual {
      box-shadow: inset 0 0 0 2px var(--color-abeto);
    }
    .mes.fora {
      opacity: 0.5;
    }
    .mes-topo {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px;
      margin-bottom: 6px;
      font-size: 12.5px;
      line-height: 1.2;
    }
    .mes-nome {
      font-weight: 700;
    }
    .mes-tempo {
      color: var(--color-abeto-2);
      font-size: 11.5px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .mini {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 2px;
    }
    .mini span {
      aspect-ratio: 1;
      border-radius: 2px;
    }
    .mini .vazio {
      visibility: hidden;
    }
    .mini .fora {
      background: transparent !important;
      box-shadow: inset 0 0 0 1px rgb(15 43 38 / 0.08);
    }
    .legenda {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 12px;
      margin-top: 12px;
      color: var(--color-abeto-2);
      font-size: 11.5px;
    }
    .legenda li {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .legenda i {
      display: inline-block;
      width: 12px;
      height: 12px;
      border-radius: 3px;
      box-shadow: inset 0 0 0 1px rgb(15 43 38 / 0.08);
    }
    .legenda .marca {
      position: relative;
      background: #f5f8f6;
    }
    .legenda .marca::after {
      content: '';
      position: absolute;
      top: 50%;
      left: 50%;
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: var(--color-abeto-2);
      transform: translate(-50%, -50%);
    }
    .detalhe {
      min-height: 44px;
      margin-top: 12px;
      padding: 10px 14px;
      border-radius: 14px;
      background: var(--color-nevoa-2);
      font-size: 14px;
      line-height: 1.4;
    }
  `,
  template: `
    @let c = calendario();
    @if (c.dias; as semana) {
      <div class="semana">
        @for (d of semana; track d.data) {
          <div class="semana-dia">
            <span class="semana-nome" aria-hidden="true">{{ curtos[d.diaDaSemana] }}</span>
            <ng-container [ngTemplateOutlet]="celula" [ngTemplateOutletContext]="{ $implicit: d }" />
            <span class="semana-tempo" aria-hidden="true">{{ d.fora ? '' : d.minutos > 0 ? tempo(d.minutos) : '—' }}</span>
          </div>
        }
      </div>
    } @else if (c.meses.length === 1) {
      @let m = c.meses[0];
      <div class="cabeca" aria-hidden="true">
        @for (x of iniciais; track $index) {
          <span>{{ x }}</span>
        }
      </div>
      <div class="grade">
        @for (v of vazios(m.antes); track $index) {
          <span aria-hidden="true"></span>
        }
        @for (d of m.dias; track d.data) {
          <ng-container [ngTemplateOutlet]="celula" [ngTemplateOutletContext]="{ $implicit: d }" />
        }
      </div>
    } @else {
      <ul class="meses" [class.seis]="c.meses.length === 6">
        @for (m of c.meses; track m.chave) {
          <li>
            @if (m.fora) {
              <div class="mes fora" [attr.aria-label]="nomeDoMes(m) + ': fora do período com acesso'">
                <ng-container [ngTemplateOutlet]="miniatura" [ngTemplateOutletContext]="{ $implicit: m }" />
              </div>
            } @else {
              <button type="button" class="mes" [class.atual]="m.atual" [attr.aria-label]="rotuloDoMes(m)" (click)="abrirMes.emit(m.chave)">
                <ng-container [ngTemplateOutlet]="miniatura" [ngTemplateOutletContext]="{ $implicit: m }" />
              </button>
            }
          </li>
        }
      </ul>
    }

    <ul class="legenda" aria-label="Legenda do calendário">
      @for (f of faixas; track f; let i = $index) {
        <li><i [style.background]="cores[i]" aria-hidden="true"></i>{{ f }}</li>
      }
      @if (!c.meses.length || c.meses.length === 1) {
        <li><i class="marca" aria-hidden="true"></i>Entrou sem assistir</li>
      }
    </ul>

    @if (!(c.meses.length > 1)) {
      <p class="detalhe" aria-live="polite">{{ detalhe() }}</p>
    }

    <ng-template #celula let-d>
      @if (d.fora) {
        <span class="dia fora" [attr.aria-label]="dia(d) + ': fora do acesso'">{{ d.dia }}</span>
      } @else {
        <button
          type="button"
          class="dia"
          [class.escuro]="d.faixa === 4"
          [class.hoje]="d.hoje"
          [class.escolhido]="escolhido() === d.data"
          [style.background]="cores[d.faixa]"
          [attr.aria-pressed]="escolhido() === d.data"
          [attr.aria-label]="dia(d) + ': ' + resumo(d)"
          (click)="escolhido.set(escolhido() === d.data ? null : d.data)"
        >
          {{ d.dia }}
          @if (d.soOlhou) {
            <span class="ponto" aria-hidden="true"></span>
          }
        </button>
      }
    </ng-template>

    <ng-template #miniatura let-m>
      <span class="mes-topo">
        <span class="mes-nome">{{ m.nome.slice(0, 3) }}</span>
        <span class="mes-tempo">{{ m.fora ? '' : m.minutos > 0 ? tempo(m.minutos) : '—' }}</span>
      </span>
      <span class="mini" aria-hidden="true">
        @for (v of vazios(m.antes); track $index) {
          <span class="vazio"></span>
        }
        @for (d of m.dias; track d.data) {
          <span [class.fora]="d.fora" [style.background]="cores[d.faixa]"></span>
        }
      </span>
    </ng-template>
  `,
})
export class CalendarioDoRitmo {
  readonly ritmo = input.required<RitmoDoLider>();
  /** Tocou num mês do semestre ou do ano: abre aquele mês. */
  readonly abrirMes = output<string>();

  protected readonly calendario = computed(() => this.ritmo().calendario);
  /** O dia tocado (passar de período zera). */
  protected readonly escolhido = linkedSignal<string, string | null>({ source: () => this.ritmo().periodo.chave + this.ritmo().granularidade, computation: () => null });

  protected readonly tempo = tempo;
  protected readonly iniciais = INICIAIS;
  protected readonly curtos = CURTOS;
  protected readonly faixas = FAIXAS_DO_DIA;
  protected readonly cores = COR_DA_FAIXA;

  /** A linha de baixo: o dia tocado ou, sem toque, o dia de mais tempo do período. */
  protected readonly detalhe = computed(() => {
    const r = this.ritmo();
    const data = this.escolhido();
    const todos = r.calendario.dias ?? r.calendario.meses.flatMap((m) => m.dias);
    const d = data ? todos.find((x) => x.data === data) : null;
    if (d) return `${this.maiuscula(this.dia(d))}: ${this.resumo(d)}.`;
    const maior = r.diaDeMaisTempo;
    if (!maior || maior.minutos <= 0) return 'Nenhum vídeo neste período. Escolha um dia para ver o que houve nele.';
    return `Dia de mais tempo: ${diaPorExtenso(maior.data, r.hoje)}, com ${tempo(maior.minutos)}. Escolha um dia para ver o que houve nele.`;
  });

  protected vazios(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i);
  }

  protected dia(d: DiaDoCalendario): string {
    return diaPorExtenso(d.data, this.ritmo().hoje);
  }

  /** "45 min de vídeo em 2 visitas, mais no celular", "entrou 1 vez e não assistiu", "não entrou no portal". */
  protected resumo(d: DiaDoCalendario): string {
    const visitas = d.visitas === 1 ? '1 visita' : `${numero(d.visitas)} visitas`;
    if (d.minutos > 0) {
      const onde = d.celular === null ? '' : d.celular >= 0.6 ? ', mais no celular' : d.celular <= 0.4 ? ', mais no computador' : ', no celular e no computador';
      return `${tempo(d.minutos)} de vídeo${d.visitas ? ` em ${visitas}` : ''}${onde}`;
    }
    if (d.visitas) return d.visitas === 1 ? 'entrou 1 vez e não assistiu' : `entrou ${numero(d.visitas)} vezes e não assistiu`;
    return d.hoje ? 'ainda não entrou hoje' : 'não entrou no portal';
  }

  protected nomeDoMes(m: MesDoCalendario): string {
    return `${this.maiuscula(m.nome)} de ${m.ano}`;
  }

  protected rotuloDoMes(m: MesDoCalendario): string {
    const dias = m.diasComVideo === 1 ? '1 dia com vídeo' : `${numero(m.diasComVideo)} dias com vídeo`;
    return `${this.nomeDoMes(m)}: ${m.minutos > 0 ? `${tempo(m.minutos)} em ${dias}` : 'nenhum vídeo'}. Abrir o mês.`;
  }

  private maiuscula(s: string): string {
    return s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
  }
}
