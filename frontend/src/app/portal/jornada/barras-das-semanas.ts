import { Component, computed, input, signal } from '@angular/core';

import {
  diaEMes,
  SemanaDaJornada,
  SituacaoDaSemana,
  tempo,
  tempoPorExtenso,
} from './contas-da-jornada';

const SITUACOES: Record<SituacaoDaSemana, string> = {
  'no-ritmo': 'No ritmo',
  abaixo: 'Abaixo da meta',
  pausa: 'Em pausa',
  'em-curso': 'Em andamento',
};

/**
 * As semanas lado a lado, do zero para cima, com a linha da meta: verde na semana cumprida, neutra na
 * que ficou abaixo (nunca vermelha), listrada na pausa e com contorno na semana em curso. Fora do modo
 * compacto, os rótulos das semanas, o tempo desta semana e a tabela com os números.
 */
@Component({
  selector: 'app-barras-das-semanas',
  template: `
    <figure class="grafico" [class.compacto]="compacto()">
      <figcaption class="sr-only">{{ resumo() }}</figcaption>
      <div class="area" aria-hidden="true">
        <div class="meta" [style.bottom.%]="alturaDaMeta()">
          <span>meta {{ metaAtual() }} min</span>
        </div>
        <ol class="barras">
          @for (b of barras(); track b.segunda) {
            <li [class]="'b-' + b.situacao" [title]="b.titulo">
              @if (b.k === 0 && !compacto() && b.minutos >= 0.5) {
                <span class="valor" [style.bottom.%]="b.altura">{{ tempo(b.minutos) }}</span>
              }
              <span class="barra" [style.height.%]="b.altura"></span>
              @if (!compacto()) {
                <span class="eixo">{{ b.k === 0 ? 'Esta' : b.rotulo }}</span>
              }
            </li>
          }
        </ol>
      </div>
    </figure>
    @if (!compacto()) {
      <button
        type="button"
        class="tabela-botao"
        [attr.aria-expanded]="comTabela()"
        (click)="comTabela.update((v) => !v)"
      >
        {{ comTabela() ? 'Esconder a tabela' : 'Ver como tabela' }}
      </button>
      @if (comTabela()) {
        <table class="tabela">
          <caption class="sr-only">
            Seu tempo de estudo semana a semana
          </caption>
          <thead>
            <tr>
              <th scope="col">Semana</th>
              <th scope="col">Tempo</th>
              <th scope="col">Meta</th>
              <th scope="col">Situação</th>
            </tr>
          </thead>
          <tbody>
            @for (b of barrasAoContrario(); track b.segunda) {
              <tr>
                <th scope="row">{{ b.k === 0 ? 'Esta semana' : 'De ' + b.rotulo }}</th>
                <td>{{ tempo(b.minutos) }}</td>
                <td>{{ b.meta }} min</td>
                <td>{{ situacoes[b.situacao] }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .grafico {
      margin: 0;
    }
    .area {
      position: relative;
      height: 150px;
      margin-top: 28px;
    }
    .compacto .area {
      height: 64px;
      margin-top: 18px;
    }
    @media (min-width: 80rem) {
      .compacto .area {
        height: 104px;
      }
    }
    .barras {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: flex-end;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
      border-bottom: 1px solid rgba(255, 255, 255, 0.3);
    }
    .barras li {
      position: relative;
      display: flex;
      flex: 1;
      flex-direction: column;
      justify-content: flex-end;
      height: 100%;
    }
    .barra {
      display: block;
      min-height: 3px;
      border-radius: 4px 4px 0 0;
      background: rgba(255, 255, 255, 0.42);
    }
    .b-no-ritmo .barra {
      background: var(--pl-destaque);
    }
    .b-em-curso .barra {
      background: rgba(255, 255, 255, 0.16);
      box-shadow: inset 0 0 0 2px #fff;
    }
    .b-pausa {
      background: repeating-linear-gradient(
        135deg,
        rgba(255, 255, 255, 0.08) 0 4px,
        transparent 4px 9px
      );
      border-radius: 4px 4px 0 0;
    }
    .b-pausa .barra {
      background: rgba(255, 255, 255, 0.3);
    }
    /* O tempo da semana atual, logo acima da barra dela. */
    .valor {
      position: absolute;
      right: 0;
      margin-bottom: 4px;
      color: #fff;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }
    .eixo {
      position: absolute;
      top: calc(100% + 6px);
      left: 50%;
      transform: translateX(-50%);
      color: var(--pl-texto-3);
      font-size: 11px;
      white-space: nowrap;
    }
    @media (max-width: 599px) {
      .barras li:nth-last-child(even) .eixo {
        visibility: hidden;
      }
    }
    .meta {
      position: absolute;
      left: 0;
      right: 0;
      z-index: 1;
      border-top: 2px dashed rgba(255, 255, 255, 0.75);
      pointer-events: none;
    }
    .meta span {
      position: absolute;
      left: 0;
      bottom: 4px;
      padding: 0 4px;
      border-radius: 4px;
      background: var(--pl-superficie);
      color: var(--pl-texto-2);
      font-size: 11px;
      font-weight: 600;
    }
    .compacto .meta span {
      display: none;
    }
    .tabela-botao {
      min-height: 48px;
      margin-top: 34px;
      padding: 0;
      border: 0;
      background: none;
      color: #fff;
      font: 600 14px var(--pl-fonte);
      text-decoration: underline;
      text-underline-offset: 4px;
      cursor: pointer;
    }
    .tabela {
      width: 100%;
      margin-top: 8px;
      border-collapse: collapse;
      font-size: 14px;
      font-variant-numeric: tabular-nums;
    }
    .tabela th,
    .tabela td {
      padding: 10px 8px 10px 0;
      border-bottom: 1px solid var(--pl-linha);
      text-align: left;
    }
    .tabela thead th {
      color: var(--pl-texto-3);
      font-size: 12px;
    }
    .tabela tbody th {
      font-weight: 600;
    }
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class BarrasDasSemanas {
  /** As semanas, da mais antiga para esta (as últimas que cabem: 8 no cartão, 12 na página). */
  readonly semanas = input.required<SemanaDaJornada[]>();
  readonly compacto = input(false);

  protected readonly tempo = tempo;
  protected readonly situacoes = SITUACOES;
  protected readonly comTabela = signal(false);

  protected readonly metaAtual = computed(() => this.semanas().at(-1)?.meta ?? 30);
  private readonly escala = computed(() => {
    const maior = Math.max(this.metaAtual(), ...this.semanas().map((s) => s.minutos));
    return maior * 1.15;
  });
  protected readonly alturaDaMeta = computed(() => (this.metaAtual() / this.escala()) * 100);
  protected readonly barras = computed(() =>
    this.semanas().map((s) => ({
      ...s,
      altura: s.minutos >= 0.5 ? Math.max(3, (s.minutos / this.escala()) * 100) : 0,
      rotulo: diaEMes(s.segunda),
      titulo: `${s.k === 0 ? 'Esta semana' : `Semana de ${diaEMes(s.segunda)}`}: ${tempo(s.minutos)} (meta ${s.meta} min)`,
    })),
  );
  protected readonly barrasAoContrario = computed(() => [...this.barras()].reverse());
  protected readonly resumo = computed(() => {
    const lista = this.semanas();
    const noRitmo = lista.filter((s) => s.situacao === 'no-ritmo').length;
    const esta = lista.at(-1);
    const daSemana = esta
      ? ` Esta semana: ${tempoPorExtenso(esta.minutos)} de ${esta.meta} minutos.`
      : '';
    // Com uma semana só (a primeira), a contagem seria "Últimas 1 semanas": basta a frase desta semana.
    if (lista.length <= 1) return daSemana.trim() || 'Sem semanas de estudo ainda.';
    return `Últimas ${lista.length} semanas: ${noRitmo} no ritmo.${daSemana}`;
  });
}
