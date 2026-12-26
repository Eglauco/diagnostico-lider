import { Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';

/**
 * Um botão que abre um painel de opções logo abaixo. Fecha ao escolher, ao clicar fora e com Esc (o foco volta ao botão).
 * O que vai no botão leva o atributo `botao`; o resto é o painel. Um item com `data-fica` não fecha ao ser clicado.
 */
@Component({
  selector: 'app-menu-suspenso',
  host: {
    '(document:pointerdown)': 'fora($event)',
    '(keydown.escape)': 'escapou($event)',
  },
  styles: `
    :host {
      position: relative;
      display: inline-flex;
      min-width: 0;
    }
    .gatilho {
      display: inline-flex;
      min-width: 0;
      align-items: center;
    }
    .gatilho:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    .painel {
      position: absolute;
      z-index: 30;
      top: calc(100% + 8px);
      width: max-content;
      min-width: 100%;
      max-width: min(23rem, calc(100vw - 24px));
      max-height: min(32rem, calc(100dvh - 180px));
      overflow-y: auto;
      padding: 6px;
      border-radius: 18px;
      background: #fff;
      box-shadow:
        0 0 0 1px rgb(210 221 216 / 0.9),
        0 24px 60px -24px rgb(15 43 38 / 0.5);
      animation: abrir 160ms var(--ease-mola);
    }
    .painel.direita {
      right: 0;
    }
    .painel.esquerda {
      left: 0;
    }
    @keyframes abrir {
      from {
        opacity: 0;
        transform: translateY(-6px);
      }
    }
  `,
  template: `
    <button
      #gatilho
      type="button"
      class="gatilho"
      [class]="classe()"
      [attr.aria-expanded]="aberto()"
      [attr.aria-label]="rotulo()"
      [attr.title]="dica()"
      (click)="aberto.set(!aberto())"
    >
      <ng-content select="[botao]" />
    </button>
    @if (aberto()) {
      <div class="painel" [class]="lado()" (click)="escolheu($event)">
        <ng-content />
      </div>
    }
  `,
})
export class MenuSuspenso {
  /** As classes do botão. */
  readonly classe = input('');
  /** O nome para o leitor de tela, quando o botão só tem um ícone. */
  readonly rotulo = input<string | null>(null);
  readonly dica = input<string | null>(null);
  readonly lado = input<'direita' | 'esquerda'>('direita');

  readonly aberto = signal(false);
  private readonly gatilho = viewChild.required<ElementRef<HTMLButtonElement>>('gatilho');
  private readonly eu = inject<ElementRef<HTMLElement>>(ElementRef);

  fechar(devolverFoco = false): void {
    if (!this.aberto()) return;
    this.aberto.set(false);
    if (devolverFoco) this.gatilho().nativeElement.focus();
  }

  protected fora(e: Event): void {
    if (this.aberto() && !this.eu.nativeElement.contains(e.target as Node)) this.fechar();
  }

  protected escapou(e: Event): void {
    if (!this.aberto()) return;
    // O Esc é deste menu: não fecha também a janela em volta.
    e.stopPropagation();
    this.fechar(true);
  }

  protected escolheu(e: Event): void {
    const alvo = e.target as HTMLElement;
    if (alvo.closest('button, a') && !alvo.closest('[data-fica]')) this.fechar(true);
  }
}
