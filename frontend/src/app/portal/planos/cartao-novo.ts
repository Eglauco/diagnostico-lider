import { booleanAttribute, Component, computed, input } from '@angular/core';

import { Icone } from '../icone';

/** "Mastercard final 8275": a bandeira e os quatro últimos números, como o servidor manda. */
const COM_FINAL = /^(.+?),? final (\d{4})$/;

/**
 * O cartão que paga a assinatura, desenhado. Enquanto o provedor não confirma a troca, os números ficam cobertos; confirmada, o cartão vira,
 * mostra o novo e ganha o sinal de certo. É só desenho: quem usa diz o mesmo em palavras. Sem dourado, que é do plano, e sem a marca de
 * nenhuma bandeira.
 */
@Component({
  selector: 'app-cartao-novo',
  imports: [Icone],
  template: `
    <span class="cartao" [class.virou]="!!numeros()">
      <span class="chip"></span>
      <span class="bandeira">{{ numeros()?.bandeira }}</span>
      <span class="numero"
        ><span class="cobertos">•••• •••• ••••{{ numeros() ? '' : ' ••••' }}</span>
        {{ numeros()?.final }}</span
      >
    </span>
    @if (trocado()) {
      <span class="certo"><app-icone nome="ok" [tamanho]="26" /></span>
    }
  `,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      position: relative;
      display: block;
      width: min(300px, 74vw);
      container-type: inline-size;
      perspective: 900px;
      transform: rotate(-5deg);
    }
    .cartao {
      position: relative;
      display: grid;
      grid-template: 'bandeira' auto 'chip' 1fr 'numero' auto / 1fr;
      padding: 6.6cqi 7.2cqi;
      box-sizing: border-box;
      overflow: hidden;
      border-radius: 6cqi;
      background: linear-gradient(135deg, #3b4046 0%, #22252a 52%, #30343a 100%);
      box-shadow:
        inset 0 0 0 1px rgba(255, 255, 255, 0.16),
        0 26px 60px rgba(0, 0, 0, 0.5);
      aspect-ratio: 1.586;
    }
    /* O brilho que corta o cartão na diagonal. */
    .cartao::before {
      position: absolute;
      inset: 0;
      background: linear-gradient(
        112deg,
        transparent 34%,
        rgba(255, 255, 255, 0.1) 48%,
        transparent 62%
      );
      content: '';
    }
    .bandeira {
      grid-area: bandeira;
      min-height: 1.3em;
      text-align: right;
      font: 700 5.7cqi/1.3 var(--pl-fonte);
    }
    .chip {
      grid-area: chip;
      align-self: center;
      width: 14cqi;
      height: 10.6cqi;
      border-radius: 2.3cqi;
      background: linear-gradient(135deg, #d5dade, #8f979e);
    }
    .numero {
      grid-area: numero;
      font: 600 6.3cqi/1.26 var(--pl-fonte);
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.06em;
      white-space: nowrap;
    }
    /* A letra da marca desenha o ponto pequeno e embaixo: aqui ele é o redondo de um cartão. */
    .cobertos {
      color: rgba(255, 255, 255, 0.62);
      font-family: Arial, sans-serif;
      letter-spacing: 0.1em;
    }
    .certo {
      position: absolute;
      right: -14px;
      bottom: -14px;
      display: grid;
      place-items: center;
      width: 52px;
      height: 52px;
      border: 4px solid var(--pl-superficie);
      border-radius: 50%;
      background: var(--pl-destaque);
      color: #06210f;
    }
    @media (min-width: 700px) {
      :host {
        width: clamp(240px, 26vw, 400px);
      }
    }
    /* Só a posição se mexe: o cartão vira, e o sinal de certo salta. */
    @media (prefers-reduced-motion: no-preference) {
      .virou {
        animation: virar 720ms cubic-bezier(0.2, 0.8, 0.2, 1);
      }
      .certo {
        animation: saltar 420ms cubic-bezier(0.3, 1.6, 0.5, 1) 460ms backwards;
      }
    }
    @keyframes virar {
      from {
        transform: rotateY(-180deg);
      }
    }
    @keyframes saltar {
      from {
        transform: scale(0);
      }
    }
  `,
})
export class CartaoNovo {
  /** O pagamento de agora, "Mastercard final 8275" (nulo: ainda não se sabe). */
  readonly pagamento = input<string | null | undefined>(null);
  /** A troca se confirmou. */
  readonly trocado = input(false, { transform: booleanAttribute });

  protected readonly numeros = computed(() => {
    const achou = COM_FINAL.exec(this.pagamento() ?? '');
    return achou ? { bandeira: achou[1], final: achou[2] } : null;
  });
}
