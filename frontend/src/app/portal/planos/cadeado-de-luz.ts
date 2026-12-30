import { booleanAttribute, Component, input } from '@angular/core';

/**
 * O cadeado dourado do plano pago. Ele se abre quando aparece: a alça se solta e uma luz corre para fora. Com o dourado (--pl-ouro), que
 * só existe no que leva ao plano, é o sinal dele em todo o portal. Quem pediu menos movimento já o vê aberto. É só desenho: quem usa diz
 * em palavras o que ele quer dizer.
 */
@Component({
  selector: 'app-cadeado-de-luz',
  template: `
    <span class="luz"></span>
    <svg viewBox="0 0 48 48" focusable="false">
      <path class="alca" d="M15.5 23v-7.5a8.5 8.5 0 0 1 17 0V23" />
      <rect class="corpo" x="8.5" y="21" width="31" height="23" rx="6.5" />
      <path
        class="furo"
        d="M24 28.6a2.9 2.9 0 0 1 1.5 5.38v3.12a1.5 1.5 0 0 1-3 0v-3.12A2.9 2.9 0 0 1 24 28.6z"
      />
    </svg>
  `,
  host: {
    'aria-hidden': 'true',
    '[class.aberto]': '!fechado()',
    '[style.--lado.px]': 'tamanho()',
  },
  styles: `
    :host {
      position: relative;
      display: block;
      flex: none;
      width: var(--lado);
      height: var(--lado);
    }
    svg {
      position: relative;
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    .alca {
      fill: none;
      stroke: var(--pl-ouro-claro);
      stroke-width: 4.6;
      stroke-linecap: round;
      transform-origin: 32.5px 22px;
    }
    .aberto .alca,
    :host(.aberto) .alca {
      transform: translateY(-4px) rotate(24deg);
    }
    .corpo {
      fill: var(--pl-ouro);
    }
    .furo {
      fill: var(--pl-sobre-ouro);
    }
    .luz {
      position: absolute;
      inset: -8%;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(255, 215, 166, 0.95), rgba(242, 166, 90, 0) 66%);
      opacity: 0;
    }
    @media (prefers-reduced-motion: no-preference) {
      :host(.aberto) .alca {
        animation: soltar 520ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
      }
      :host(.aberto) .luz {
        animation: correr 1000ms cubic-bezier(0.2, 0.7, 0.2, 1) 180ms both;
      }
    }
    @keyframes soltar {
      from {
        transform: none;
      }
    }
    @keyframes correr {
      from {
        opacity: 0.95;
        transform: scale(0.5);
      }
      to {
        opacity: 0;
        transform: scale(3.6);
      }
    }
  `,
})
export class CadeadoDeLuz {
  readonly tamanho = input(48);
  /** Ainda não se abriu: quem usa espera a foto chegar para acender tudo junto. */
  readonly fechado = input(false, { transform: booleanAttribute });
}
