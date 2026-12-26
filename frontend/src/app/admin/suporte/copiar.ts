import { Component, computed, input, signal } from '@angular/core';

import { Icone } from '../../portal/icone';

/** Um texto que se copia com um clique: o protocolo, o e-mail, o WhatsApp. */
@Component({
  selector: 'app-copiar',
  imports: [Icone],
  styles: `
    :host {
      display: inline-flex;
      min-width: 0;
      max-width: 100%;
    }
    button {
      position: relative;
      display: inline-flex;
      min-width: 0;
      max-width: 100%;
      min-height: 28px;
      align-items: center;
      gap: 6px;
      border-radius: 8px;
      text-align: left;
    }
    /* O desenho é baixo; o toque pega 44 px. */
    button::before {
      content: '';
      position: absolute;
      inset: -8px -6px;
    }
    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    app-icone {
      flex: none;
      color: var(--color-abeto-2);
      opacity: 0.8;
    }
    button:hover app-icone {
      color: var(--color-abeto);
      opacity: 1;
    }
    button:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .copiou app-icone {
      color: #17714a;
      opacity: 1;
    }
  `,
  template: `
    <button
      type="button"
      [class.copiou]="copiou()"
      [attr.aria-label]="rotulo()"
      [title]="dica()"
      (click)="copiar()"
    >
      <span>{{ texto() }}</span>
      <app-icone [nome]="copiou() ? 'ok' : 'copiar'" [tamanho]="15" [espessura]="2" />
    </button>
    <span class="sr-only" aria-live="polite">{{ copiou() ? 'Copiado.' : '' }}</span>
  `,
})
export class Copiar {
  readonly texto = input.required<string>();
  /** O que é: "o protocolo", "o e-mail". */
  readonly oQue = input.required<string>();

  protected readonly copiou = signal(false);
  protected readonly rotulo = computed(() => `Copiar ${this.oQue()}: ${this.texto()}`);
  protected readonly dica = computed(() => (this.copiou() ? 'Copiado' : `Copiar ${this.oQue()}`));
  private volta: ReturnType<typeof setTimeout> | undefined;

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.texto());
    } catch {
      // Sem permissão para copiar: o texto continua à vista, e dá para selecionar.
      return;
    }
    this.copiou.set(true);
    clearTimeout(this.volta);
    this.volta = setTimeout(() => this.copiou.set(false), 2_000);
  }
}
