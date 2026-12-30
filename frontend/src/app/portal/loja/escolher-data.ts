import { NgTemplateOutlet } from '@angular/common';
import { Component, input, model } from '@angular/core';

import { Icone } from '../icone';
import { Opcao } from './dados-da-loja';
import { diaPorExtenso, faixa, maiuscula, noSeuRelogio, vagasQueRestam } from './encontros';
import { FolhaDaData } from './folha-da-data';

/**
 * As datas de um encontro: a folha do calendário, o dia, a hora e as vagas. Para escolher, são rádios de verdade, com a
 * linha inteira de toque; só para ver, uma lista. As datas que encheram aparecem no fim, sem escolha.
 */
@Component({
  selector: 'app-escolher-data',
  imports: [NgTemplateOutlet, FolhaDaData, Icone],
  template: `
    <ng-template #linha let-o let-cheia="cheia">
      <app-folha-da-data [data]="o.inicio" />
      <span class="texto">
        <strong>{{ maiuscula(diaPorExtenso(o.inicio)) }}</strong>
        <span>{{ faixa(o.inicio, o.fim) }}</span>
        @if (noSeuRelogio(o.inicio); as h) {
          <span>{{ h }}</span>
        }
        @if (cheia) {
          <span>Vagas esgotadas</span>
        } @else if (vagasQueRestam(o); as v) {
          <span class="escasso">{{ v }}</span>
        }
      </span>
    </ng-template>

    @if (escolher()) {
      <fieldset [attr.aria-describedby]="erro() ? nome() + '-erro' : null">
        <legend>{{ legenda() }}</legend>
        @for (o of opcoes(); track o.id) {
          <label class="data escolhe">
            <ng-container [ngTemplateOutlet]="linha" [ngTemplateOutletContext]="{ $implicit: o }" />
            <input
              type="radio"
              [name]="nome()"
              [value]="o.id"
              [checked]="escolhida() === o.id"
              [attr.aria-invalid]="!!erro()"
              (change)="escolhida.set(o.id)"
            />
            <span class="marca" aria-hidden="true"
              ><app-icone nome="ok" [tamanho]="14" [espessura]="3"
            /></span>
          </label>
        }
        @if (erro(); as e) {
          <p [id]="nome() + '-erro'" class="erro">{{ e }}</p>
        }
      </fieldset>
    } @else if (opcoes().length) {
      <p class="legenda">{{ legenda() }}</p>
      <ul>
        @for (o of opcoes(); track o.id) {
          <li class="data">
            <ng-container [ngTemplateOutlet]="linha" [ngTemplateOutletContext]="{ $implicit: o }" />
          </li>
        }
      </ul>
    }
    @if (esgotadas().length) {
      <ul class="cheias" aria-label="Datas com as vagas esgotadas">
        @for (o of esgotadas(); track o.id) {
          <li class="data cheia">
            <ng-container
              [ngTemplateOutlet]="linha"
              [ngTemplateOutletContext]="{ $implicit: o, cheia: true }"
            />
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend,
    .legenda {
      margin: 0 0 10px;
      padding: 0;
      font-size: 15px;
      font-weight: 700;
    }
    ul {
      display: grid;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .cheias {
      margin-top: 8px;
    }
    .data {
      position: relative;
      display: flex;
      align-items: center;
      gap: 14px;
      min-height: 48px;
      padding: 10px 14px 10px 10px;
      border: 1.5px solid rgba(255, 255, 255, 0.14);
      border-radius: 16px;
    }
    .data + .data.escolhe {
      margin-top: 8px;
    }
    .escolhe {
      cursor: pointer;
      transition:
        border-color 150ms,
        background-color 150ms;
    }
    @media (hover: hover) {
      .escolhe:hover {
        border-color: rgba(255, 255, 255, 0.34);
      }
    }
    .escolhe:has(input:checked) {
      border-color: var(--pl-destaque);
      background: rgba(47, 203, 107, 0.1);
    }
    .escolhe:has(input:focus-visible) {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .escolhe:has(input[aria-invalid='true']) {
      border-color: rgba(255, 143, 133, 0.6);
    }
    input {
      position: absolute;
      inset: 0;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
    .marca {
      display: grid;
      flex: none;
      place-items: center;
      width: 24px;
      height: 24px;
      margin-left: auto;
      border: 2px solid rgba(255, 255, 255, 0.4);
      border-radius: 50%;
      color: transparent;
    }
    input:checked + .marca {
      border-color: var(--pl-destaque);
      background: var(--pl-destaque);
      color: var(--pl-sobre-destaque);
    }
    .texto {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
      font-size: 15px;
      line-height: 1.3;
    }
    .texto > span {
      color: var(--pl-texto-2);
      font-size: 14px;
    }
    .texto > .escasso {
      color: var(--credito-texto);
      font-weight: 700;
    }
    .cheia app-folha-da-data {
      opacity: 0.5;
    }
    .cheia strong {
      color: var(--pl-texto-2);
    }
    .erro {
      margin: 8px 0 0;
      color: #ff8f85;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.45;
    }
  `,
})
export class EscolherData {
  readonly opcoes = input.required<Opcao[]>();
  readonly esgotadas = input<Opcao[]>([]);
  readonly legenda = input('Escolha a data');
  /** Dá para escolher; desligado, as datas ficam só para ver. */
  readonly escolher = input(true);
  /** O nome do grupo de rádios (um por lugar da página). */
  readonly nome = input.required<string>();
  readonly erro = input<string | null>(null);
  readonly escolhida = model<string>('');

  protected readonly maiuscula = maiuscula;
  protected readonly diaPorExtenso = diaPorExtenso;
  protected readonly faixa = faixa;
  protected readonly noSeuRelogio = noSeuRelogio;
  protected readonly vagasQueRestam = vagasQueRestam;
}
