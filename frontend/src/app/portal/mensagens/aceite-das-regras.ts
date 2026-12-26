import { Component, computed, inject, input, signal } from '@angular/core';

import { JanelaDasRegras } from '../comunidade/janela-das-regras';
import { MensagensDoPortal } from './mensagens-do-portal';

/**
 * Ligar as mensagens aceita junto as regras da comunidade: quem ainda não aceitou fica sabendo antes de tocar no botão, e
 * lê todas numa janela, sem sair de onde está. Para quem já aceitou, não aparece nada.
 */
@Component({
  selector: 'app-aceite-das-regras',
  imports: [JanelaDasRegras],
  template: `
    @if (faltam()) {
      <p>
        @if (ao(); as acao) {
          Ao {{ acao }}, você aceita as
          <button type="button" (click)="lendo.set(true)">regras da comunidade</button>.
        } @else {
          <button type="button" (click)="lendo.set(true)">Ver as regras da comunidade</button>
        }
      </p>
      @if (lendo()) {
        <app-janela-das-regras (fechou)="lendo.set(false)" />
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 0;
      color: rgba(255, 255, 255, 0.72);
      font-size: 14.5px;
      line-height: 1.5;
    }
    button {
      min-height: 48px;
      padding: 0;
      border: 0;
      background: none;
      color: #fff;
      font: inherit;
      text-decoration: underline;
      text-underline-offset: 3px;
      cursor: pointer;
    }
    button:focus-visible {
      border-radius: 8px;
      outline: 2px solid #fff;
    }
  `,
})
export class AceiteDasRegras {
  /** O que o botão ao lado faz ("ativar", "ligar"). Nulo: o botão já diz que aceita, e aqui só dá para ler as regras. */
  readonly ao = input<string | null>(null);

  private readonly mensagens = inject(MensagensDoPortal);
  /** A janela das regras, aberta. */
  protected readonly lendo = signal(false);

  protected readonly faltam = computed(() => {
    const a = this.mensagens.ajustes();
    return !!a && !a.aceitouRegras;
  });
}
