import { Component, inject } from '@angular/core';

import { ContasDeTeste } from './contas-de-teste';

/**
 * A faixa no alto de todas as telas do painel enquanto ele mostra só as contas de teste. Ela rola com a página; quem fica à vista é o
 * cabeçalho, que também muda de cor (admin-layout.ts). No computador, a altura dela é --faixa-do-painel: a mesa do Suporte, que ocupa a
 * tela inteira, desconta.
 */
@Component({
  selector: 'app-faixa-de-teste',
  host: { class: 'block' },
  styles: `
    section {
      background: var(--color-plato-suave);
      color: #5c3b00;
    }
    div {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 10px;
      padding-block: 12px;
    }
    p {
      font-size: 14.5px;
      font-weight: 600;
      line-height: 1.35;
      text-wrap: pretty;
    }
    button {
      position: relative;
      min-height: 48px;
      flex: none;
      padding: 0 18px;
      border-radius: 999px;
      background: #fff;
      box-shadow: inset 0 0 0 1.5px var(--color-plato);
      color: #5c3b00;
      font-size: 14.5px;
      font-weight: 700;
      white-space: nowrap;
      transition: background-color 160ms;
    }
    button:hover {
      background: var(--color-plato-suave);
    }
    button:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    @media (width >= 40rem) {
      div {
        flex-direction: row;
        align-items: center;
        justify-content: center;
        gap: 20px;
      }
    }
    @media (width >= 51.25rem) {
      div {
        min-height: var(--faixa-do-painel);
        padding-block: 0;
      }
    }
    /* Com o mouse, o botão fica mais baixo; o clique ainda pega 48 px. */
    @media (width >= 51.25rem) and (pointer: fine) {
      button {
        min-height: 36px;
      }
      button::before {
        content: '';
        position: absolute;
        inset: -6px 0;
      }
    }
  `,
  template: `
    @if (contas.ligada()) {
      <section aria-label="Contas de teste">
        <div class="mx-auto max-w-pagina px-4 sm:px-6 lg:px-8">
          <p>Você está vendo só as contas de teste (a dos revisores das lojas e a demonstração).</p>
          <button type="button" (click)="contas.trocar(false)">Voltar aos líderes</button>
        </div>
      </section>
    }
  `,
})
export class FaixaDeTeste {
  protected readonly contas = inject(ContasDeTeste);
}
