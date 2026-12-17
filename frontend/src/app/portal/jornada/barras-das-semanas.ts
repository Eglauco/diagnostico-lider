import { Component, computed, input, signal } from '@angular/core';

import { diaEMes, SemanaDaJornada, tempo, tempoPorExtenso } from './contas-da-jornada';

/** Até 30 minutos, a escala fica nos 30: uma semana de 2 minutos não enche a barra. */
const ESCALA_MINIMA = 30;

/**
 * As semanas lado a lado, do zero para cima, com o tempo de estudo de cada uma (a semana em curso com
 * contorno). Fora do modo compacto, os rótulos das semanas, o tempo desta semana e a tabela com os
 * números.
 */
@Component({
  selector: 'app-barras-das-semanas',
  template: `
    <figure class="grafico" [class.compacto]="compacto()">
      <figcaption class="sr-only">{{ resumo() }}</figcaption>
      <div class="area" aria-hidden="true">
        <ol class="barras">
          @for (b of barras(); track b.segunda) {
            <li [class.esta]="b.k === 0" [title]="b.titulo">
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
            </tr>
          </thead>
          <tbody>
            @for (b of barrasAoContrario(); track b.segunda) {
              <tr>
                <th scope="row">{{ b.k === 0 ? 'Esta semana' : 'De ' + b.rotulo }}</th>
                <td>{{ tempo(b.minutos) }}</td>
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
      background: var(--pl-destaque);
    }
    .esta .barra {
      background: rgba(255, 255, 255, 0.16);
      box-shadow: inset 0 0 0 2px #fff;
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
  protected readonly comTabela = signal(false);

  private readonly escala = computed(
    () => Math.max(ESCALA_MINIMA, ...this.semanas().map((s) => s.minutos)) * 1.15,
  );
  protected readonly barras = computed(() =>
    this.semanas().map((s) => ({
      ...s,
      altura: s.minutos >= 0.5 ? Math.max(3, (s.minutos / this.escala()) * 100) : 0,
      rotulo: diaEMes(s.segunda),
      titulo: `${s.k === 0 ? 'Esta semana' : `Semana de ${diaEMes(s.segunda)}`}: ${tempo(s.minutos)}`,
    })),
  );
  protected readonly barrasAoContrario = computed(() => [...this.barras()].reverse());
  protected readonly resumo = computed(() => {
    const lista = this.semanas();
    const esta = lista.at(-1);
    const daSemana = esta ? ` Esta semana: ${tempoPorExtenso(esta.minutos)}.` : '';
    // Com uma semana só (a primeira), a contagem seria "Últimas 1 semanas": basta a frase desta semana.
    if (lista.length <= 1) return daSemana.trim() || 'Sem semanas de estudo ainda.';
    const total = lista.reduce((t, s) => t + s.minutos, 0);
    const comEstudo = lista.filter((s) => s.minutos >= 0.5).length;
    const quantas = comEstudo === 1 ? '1 semana' : `${comEstudo} semanas`;
    return comEstudo
      ? `Últimas ${lista.length} semanas: ${tempoPorExtenso(total)} de estudo, em ${quantas}.${daSemana}`
      : `Últimas ${lista.length} semanas: nenhum estudo ainda.${daSemana}`;
  });
}
