import { Component, input } from '@angular/core';

import { Icone } from '../icone';
import { Encontro } from './dados-da-loja';

/**
 * Pôr o encontro na agenda: o Google Agenda com tudo preenchido, ou o arquivo que o iPhone, o Outlook e as outras abrem.
 * O convite não leva o link da sala, que chega um dia antes.
 */
@Component({
  selector: 'app-por-na-agenda',
  imports: [Icone],
  template: `
    <p [id]="nome()" class="titulo"><app-icone nome="calendario" [tamanho]="18" />Pôr na agenda</p>
    <div class="opcoes" role="group" [attr.aria-labelledby]="nome()">
      <a [href]="encontro().google" target="_blank" rel="noopener">Google</a>
      <a [href]="encontro().agenda">Apple ou Outlook</a>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 12px;
    }
    .titulo {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin: 0;
      color: var(--pl-texto-2);
      font-size: 14px;
      font-weight: 600;
    }
    .opcoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    a {
      display: inline-flex;
      align-items: center;
      min-height: 48px;
      padding: 0 18px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.1);
      color: #fff;
      font-size: 14.5px;
      font-weight: 700;
      text-decoration: none;
      transition: background-color 150ms;
    }
    a:hover {
      background: rgba(255, 255, 255, 0.17);
    }
    a:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class PorNaAgenda {
  readonly encontro = input.required<Encontro>();
  /** O id do rótulo (um por pedido na página). */
  readonly nome = input.required<string>();
}
