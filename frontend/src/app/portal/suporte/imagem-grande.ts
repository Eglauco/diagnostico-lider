import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { Icone } from '../icone';
import { SuporteDoPortal } from './suporte-do-portal';

/** Uma imagem da conversa na tela inteira. Fecha com o botão, com o Esc ou tocando fora dela. */
@Component({
  selector: 'app-imagem-grande',
  imports: [Icone],
  template: `
    <dialog
      #dialogo
      aria-label="Imagem da conversa"
      (click)="fundo($event)"
      (keydown.escape)="$event.stopPropagation()"
      (close)="fechou.emit()"
    >
      <button type="button" autofocus aria-label="Fechar" (click)="dialogo.close()">
        <app-icone nome="fechar" [tamanho]="24" [espessura]="1.8" />
      </button>
      <img [src]="url()" alt="Imagem enviada na conversa, em tamanho maior" />
    </dialog>
  `,
  styles: `
    dialog {
      width: 100vw;
      max-width: none;
      height: 100dvh;
      max-height: none;
      margin: 0;
      padding: 0;
      border: 0;
      background: rgba(6, 7, 8, 0.94);
      color: #fff;
    }
    dialog[open] {
      display: grid;
      place-items: center;
    }
    dialog::backdrop {
      background: none;
    }
    img {
      max-width: 100vw;
      max-height: 100dvh;
      object-fit: contain;
    }
    button {
      position: absolute;
      top: calc(10px + env(safe-area-inset-top));
      right: calc(10px + env(safe-area-inset-right));
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: rgba(20, 21, 24, 0.82);
      color: #fff;
      cursor: pointer;
    }
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: no-preference) {
      dialog[open] {
        animation: aparecer 160ms ease-out;
      }
    }
    @keyframes aparecer {
      from {
        opacity: 0;
      }
    }
  `,
})
export class ImagemGrande {
  readonly url = input.required<string>();
  readonly fechou = output();
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  constructor() {
    inject(DestroyRef).onDestroy(inject(SuporteDoPortal).cobrir());
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  protected fundo(e: MouseEvent): void {
    if (!(e.target as HTMLElement).closest('img, button')) this.dialogo().nativeElement.close();
  }
}
