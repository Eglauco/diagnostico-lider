import {
  afterNextRender,
  Component,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { Icone } from '../icone';

/** De onde o menu sai: um botão da tela ou um ponto (o clique direito). */
export type Ancora = HTMLElement | { x: number; y: number };

const FOLGA = 8;

/**
 * Um menu que abre junto do botão (ou do clique direito) no computador e sobe de baixo no celular. Fecha com o Esc, com
 * um toque fora ou depois de qualquer escolha, e devolve o foco a quem abriu. As setas andam entre as opções.
 * Uso: @if (aberto()) { <app-menu-flutuante rotulo="Mais ações" [ancora]="botao" (fechou)="…"> <button>…</button> }.
 */
@Component({
  selector: 'app-menu-flutuante',
  imports: [Icone],
  template: `
    <dialog
      #caixa
      [attr.aria-label]="rotulo()"
      (click)="clicou($event)"
      (close)="fechou.emit()"
      (keydown)="tecla($event)"
      (contextmenu)="$event.preventDefault()"
    >
      <div class="dentro">
        <ng-content />
        @if (titulo(); as t) {
          <div class="cabeca">
            <p>{{ t }}</p>
            <button type="button" aria-label="Fechar">
              <app-icone nome="fechar" [tamanho]="22" [espessura]="1.8" />
            </button>
          </div>
        }
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      position: fixed;
      width: max-content;
      min-width: 232px;
      max-width: min(420px, calc(100vw - 16px));
      max-height: calc(100dvh - 16px);
      margin: 0;
      padding: 0;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 16px;
      background: #26282c;
      color: #fff;
      overflow: auto;
      overscroll-behavior: contain;
      box-shadow: 0 16px 44px rgba(0, 0, 0, 0.55);
    }
    dialog::backdrop {
      background: transparent;
    }
    .dentro {
      display: flex;
      flex-direction: column;
      padding: 6px;
    }
    .cabeca {
      display: none;
    }
    @media (prefers-reduced-motion: no-preference) {
      dialog[open] {
        animation: abrir 140ms cubic-bezier(0.25, 0.8, 0.25, 1) both;
      }
    }
    @keyframes abrir {
      from {
        opacity: 0;
        transform: scale(0.97);
      }
    }
    @media (max-width: 599px) {
      dialog {
        inset: auto 0 0 !important;
        width: 100vw;
        max-width: 100vw;
        max-height: 88dvh;
        border: 0;
        border-radius: 22px 22px 0 0;
      }
      dialog::backdrop {
        background: rgba(0, 0, 0, 0.62);
      }
      .dentro {
        padding: 10px 10px calc(14px + env(safe-area-inset-bottom));
      }
      /* Vem depois das opções no código, para o foco começar nelas, e em cima na tela. */
      .cabeca {
        display: flex;
        order: -1;
        align-items: center;
        gap: 8px;
        margin-bottom: 2px;
        padding-left: 14px;
      }
      .cabeca p {
        flex: 1;
        min-width: 0;
        margin: 0;
        overflow: hidden;
        font: 700 19px/1.3 var(--pl-fonte-titulo);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .cabeca button {
        display: grid;
        flex: none;
        place-items: center;
        width: 48px;
        height: 48px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.07);
        color: #fff;
        cursor: pointer;
      }
      .cabeca button:focus-visible {
        outline: 2px solid #fff;
      }
      @media (prefers-reduced-motion: no-preference) {
        dialog[open] {
          animation: subir 220ms cubic-bezier(0.25, 0.8, 0.25, 1) both;
        }
      }
    }
    @keyframes subir {
      from {
        transform: translateY(100%);
      }
    }
  `,
})
export class MenuFlutuante {
  readonly rotulo = input.required<string>();
  /** No celular, o que aparece no alto da folha, ao lado do "Fechar". */
  readonly titulo = input<string | null>(null);
  readonly ancora = input.required<Ancora>();
  /** Que lado do menu fica alinhado com o botão. */
  readonly alinhar = input<'inicio' | 'fim'>('fim');
  /** Para onde ele abre, se couber. */
  readonly para = input<'baixo' | 'cima'>('baixo');
  readonly fechou = output<void>();

  private readonly caixa = viewChild.required<ElementRef<HTMLDialogElement>>('caixa');
  private readonly janela = inject(DOCUMENT).defaultView!;

  constructor() {
    afterNextRender(() => {
      const caixa = this.caixa().nativeElement;
      caixa.showModal();
      this.posicionar(caixa);
    });
  }

  fechar(): void {
    this.caixa().nativeElement.close();
  }

  protected clicou(e: MouseEvent): void {
    const alvo = e.target as HTMLElement;
    // Toque no fundo, ou uma escolha feita (quem quer continuar aberto usa data-fica).
    if (alvo === this.caixa().nativeElement) this.fechar();
    else if (alvo.closest('button, a') && !alvo.closest('[data-fica]')) this.fechar();
  }

  protected tecla(e: KeyboardEvent): void {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const itens = [
      ...this.caixa().nativeElement.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'),
    ].filter((i) => !i.closest('[data-linha]'));
    if (!itens.length) return;
    e.preventDefault();
    const onde = itens.indexOf(
      this.caixa().nativeElement.ownerDocument.activeElement as HTMLElement,
    );
    const ultimo = itens.length - 1;
    const para = {
      ArrowDown: onde >= ultimo ? 0 : onde + 1,
      ArrowUp: onde <= 0 ? ultimo : onde - 1,
      Home: 0,
      End: ultimo,
    }[e.key as 'ArrowDown' | 'ArrowUp' | 'Home' | 'End'];
    itens[para].focus();
  }

  private posicionar(caixa: HTMLDialogElement): void {
    const { innerWidth: larguraDaTela, innerHeight: alturaDaTela } = this.janela;
    if (larguraDaTela < 600) return;
    const ancora = this.ancora();
    const { width, height } = caixa.getBoundingClientRect();
    const r =
      ancora instanceof HTMLElement
        ? ancora.getBoundingClientRect()
        : new DOMRect(ancora.x, ancora.y, 0, 0);
    let x = this.alinhar() === 'fim' && r.width ? r.right - width : r.left;
    const embaixo = r.bottom + 6;
    const emcima = r.top - height - 6;
    const cabe = (y: number) => y >= FOLGA && y + height <= alturaDaTela - FOLGA;
    const preferido = this.para() === 'baixo' ? embaixo : emcima;
    const outro = this.para() === 'baixo' ? emcima : embaixo;
    let y = cabe(preferido) || !cabe(outro) ? preferido : outro;
    x = Math.min(Math.max(FOLGA, x), larguraDaTela - width - FOLGA);
    y = Math.min(Math.max(FOLGA, y), alturaDaTela - height - FOLGA);
    caixa.style.left = `${x}px`;
    caixa.style.top = `${y}px`;
  }
}
