import { Component, inject } from '@angular/core';

import { MensagensDoPortal } from './mensagens-do-portal';

/**
 * O recado curto no pé da tela ("Conversa arquivada.", com o "Desfazer"; "Aula enviada para Renata.", com o "Ver"). Fica
 * parado enquanto o ponteiro ou o foco está nele. O leitor de tela lê sem mudar de lugar. Está no layout, no player e na
 * janela do conteúdo (um diálogo cobre o do layout): só um deles por vez.
 */
@Component({
  selector: 'app-recado-das-mensagens',
  template: `
    <p class="sr-only" role="status">{{ mensagens.anuncio() }}</p>
    <div role="status">
      @if (mensagens.recado(); as r) {
        <p
          class="recado"
          [class.alto]="mensagens.naTela()"
          animate.enter="entra"
          (mouseenter)="mensagens.segurarRecado()"
          (mouseleave)="mensagens.soltarRecado()"
          (focusin)="mensagens.segurarRecado()"
          (focusout)="mensagens.soltarRecado()"
        >
          <span>{{ r.texto }}</span>
          @if (r.acao; as a) {
            <button type="button" (click)="fazer(a.fazer)">{{ a.nome }}</button>
          }
        </p>
      }
    </div>
  `,
  styles: `
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .recado {
      position: fixed;
      bottom: calc(var(--m-recado-em, 24px) + env(safe-area-inset-bottom));
      left: 50%;
      z-index: 45;
      display: flex;
      align-items: center;
      gap: 8px;
      width: max-content;
      max-width: calc(100vw - 32px);
      min-height: 48px;
      margin: 0;
      padding: 6px 20px;
      border-radius: 14px;
      background: #f3f4f5;
      color: #0b0b0c;
      font-size: 15px;
      font-weight: 500;
      line-height: 1.35;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
      transform: translateX(-50%);
    }
    /* Com uma conversa aberta, ele fica acima do campo de escrever. */
    .alto {
      --m-recado-em: 118px;
    }
    @media (max-width: 839px) {
      .alto {
        --m-recado-em: 84px;
      }
    }
    .recado:has(button) {
      padding-right: 8px;
    }
    button {
      min-height: 48px;
      padding: 0 12px;
      border: 0;
      border-radius: 10px;
      background: none;
      color: #0c6b35;
      font: 700 15px/1 var(--pl-fonte);
      cursor: pointer;
    }
    button:hover {
      background: rgba(0, 0, 0, 0.06);
    }
    button:focus-visible {
      outline: 2px solid #0b0b0c;
      outline-offset: -2px;
    }
    .entra {
      animation: subir 200ms cubic-bezier(0.25, 0.8, 0.25, 1) both;
    }
    @keyframes subir {
      from {
        opacity: 0;
        transform: translate(-50%, 12px);
      }
    }
  `,
})
export class RecadoDasMensagens {
  protected readonly mensagens = inject(MensagensDoPortal);

  protected fazer(acao: () => void): void {
    this.mensagens.recado.set(null);
    acao();
  }
}
