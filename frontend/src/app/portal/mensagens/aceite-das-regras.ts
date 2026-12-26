import { Component, computed, inject, input } from '@angular/core';

import { ComunidadeDoPortal } from '../comunidade/comunidade-do-portal';
import { MensagensDoPortal } from './mensagens-do-portal';

/**
 * Ligar as mensagens aceita junto as regras da comunidade: quem ainda não aceitou fica sabendo antes de tocar no botão, e
 * abre as regras ali mesmo. Para quem já aceitou, não aparece nada.
 */
@Component({
  selector: 'app-aceite-das-regras',
  template: `
    @if (faltam()) {
      <details (toggle)="abriu()">
        <summary>
          @if (ao(); as acao) {
            Ao {{ acao }}, você aceita as <span>regras da comunidade</span>.
          } @else {
            <span>Ver as regras da comunidade</span>
          }
        </summary>
        @if (regras().length) {
          <ol>
            @for (r of regras(); track r) {
              <li>{{ r }}</li>
            }
          </ol>
        } @else {
          <p>Abrindo as regras…</p>
        }
      </details>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    details {
      color: rgba(255, 255, 255, 0.72);
      font-size: 14.5px;
      line-height: 1.5;
    }
    summary {
      min-height: 48px;
      padding: 13px 0;
      cursor: pointer;
      list-style: none;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    summary span {
      color: #fff;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    summary:focus-visible {
      border-radius: 8px;
      outline: 2px solid #fff;
    }
    ol {
      display: grid;
      gap: 6px;
      margin: 0 0 8px;
      padding-left: 20px;
      list-style: decimal;
    }
    p {
      margin: 0 0 8px;
    }
  `,
})
export class AceiteDasRegras {
  /** O que o botão ao lado faz ("ativar", "ligar"). Nulo: o botão já diz que aceita, e aqui só dá para ler as regras. */
  readonly ao = input<string | null>(null);

  private readonly mensagens = inject(MensagensDoPortal);
  private readonly comunidade = inject(ComunidadeDoPortal);

  protected readonly faltam = computed(() => {
    const a = this.mensagens.ajustes();
    return !!a && !a.aceitouRegras;
  });
  protected readonly regras = computed(() => this.comunidade.comunidade()?.regras ?? []);

  protected abriu(): void {
    if (!this.regras().length) void this.comunidade.carregar();
  }
}
