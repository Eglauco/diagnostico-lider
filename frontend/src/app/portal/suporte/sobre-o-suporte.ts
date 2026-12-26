import { Component, DestroyRef, inject, output } from '@angular/core';

import { Janela } from '../mensagens/janela';
import { SuporteDoPortal } from './suporte-do-portal';

/** "Como funciona": quando a equipe atende, quem responde e o que fica guardado. */
@Component({
  selector: 'app-sobre-o-suporte',
  imports: [Janela],
  template: `
    <app-janela folha titulo="Como funciona o Suporte" (fechou)="fechou.emit()">
      @if (suporte.inicio(); as i) {
        <h3>Quando atendemos</h3>
        @if (i.funcionamento.semana.length) {
          <dl>
            @for (l of i.funcionamento.semana; track l.dias) {
              <div>
                <dt>{{ l.dias }}</dt>
                <dd>{{ l.horas }}</dd>
              </div>
            }
          </dl>
          <p class="fuso">Horário de Brasília</p>
        }
        <p>
          <b>{{ i.funcionamento.titulo }}.</b> {{ i.funcionamento.frase }} Fora do horário, escreva
          do mesmo jeito: o seu recado entra na fila, e avisamos quando respondermos.
        </p>
        <h3>Quem responde</h3>
        <p>
          Uma pessoa da nossa equipe, com o nome e o selo do Suporte. Ela nunca pede a sua senha nem
          os dados do seu cartão.
        </p>
        <h3>O que fica guardado</h3>
        <p>{{ i.registro }}</p>
        <p>Não envie senhas, dados de cartão nem de saúde.</p>
      } @else if (suporte.erroDoInicio(); as erro) {
        <p role="alert">{{ erro }}</p>
      } @else {
        <p class="lendo" aria-hidden="true"><span class="m-girando"></span></p>
      }
    </app-janela>
  `,
  styleUrls: ['../mensagens/mensagens-base.css'],
  styles: `
    h3 {
      margin: 22px 0 6px;
      font: 600 16px/1.3 var(--pl-fonte);
    }
    h3:first-child {
      margin-top: 0;
    }
    p {
      margin: 0 0 8px;
      color: rgba(255, 255, 255, 0.76);
      font-size: 15.5px;
      line-height: 1.5;
      text-wrap: pretty;
    }
    b {
      color: #fff;
      font-weight: 600;
    }
    dl {
      margin: 0 0 8px;
      padding: 4px 16px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.05);
    }
    dl div {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 11px 0;
      font-size: 15.5px;
    }
    dl div + div {
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }
    dd {
      margin: 0;
      font-weight: 600;
      text-align: right;
    }
    .fuso {
      margin: 0 16px 14px;
      color: rgba(255, 255, 255, 0.6);
      font-size: 14px;
    }
    dd::first-letter {
      text-transform: uppercase;
    }
    .lendo {
      display: grid;
      place-items: center;
      min-height: 120px;
    }
  `,
})
export class SobreOSuporte {
  protected readonly suporte = inject(SuporteDoPortal);
  readonly fechou = output();

  constructor() {
    inject(DestroyRef).onDestroy(this.suporte.cobrir());
    if (!this.suporte.inicio()) void this.suporte.tentarOInicio();
  }
}
