import { Component, computed, input } from '@angular/core';

import { Icone } from '../icone';
import { PaginaDosPlanos } from './planos-do-portal';

/** As perguntas de quem está decidindo, com respostas que dizem o que o sistema faz de verdade. */
@Component({
  selector: 'app-duvidas-dos-planos',
  imports: [Icone],
  template: `
    @for (d of duvidas(); track d.pergunta) {
      <details name="duvidas-dos-planos">
        <summary>
          {{ d.pergunta }}
          <app-icone nome="seta-baixo" [tamanho]="20" />
        </summary>
        <p>{{ d.resposta }}</p>
      </details>
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: 860px;
    }
    details {
      border-bottom: 1px solid var(--pl-linha);
    }
    details:first-of-type {
      margin-top: -14px;
    }
    /* A linha do rodapé, logo abaixo, já fecha a lista: com as duas, parecia haver uma pergunta vazia. */
    details:last-of-type {
      border-bottom: 0;
    }
    summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      min-height: 60px;
      padding: 6px 4px 6px 0;
      font-size: 17px;
      font-weight: 600;
      line-height: 1.35;
      list-style: none;
      cursor: pointer;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    summary app-icone {
      flex: none;
      color: var(--pl-texto-2);
      transition: transform 200ms;
    }
    details[open] summary app-icone {
      transform: rotate(180deg);
    }
    p {
      max-width: 46em;
      margin: 0;
      padding: 0 44px 20px 0;
      color: var(--pl-texto-2);
      font-size: 16px;
      line-height: 1.55;
      text-wrap: pretty;
    }
    summary:focus-visible {
      border-radius: 6px;
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      summary app-icone {
        transition: none;
      }
    }
  `,
})
export class DuvidasDosPlanos {
  readonly pagina = input.required<PaginaDosPlanos>();

  protected readonly duvidas = computed(() => {
    const { gratuito, pago, provedor } = this.pagina();
    return [
      {
        pergunta: 'Preciso assinar para usar o portal?',
        resposta: `Não. No ${gratuito.nome}, você assiste aos conteúdos abertos e usa todo o resto: a comunidade, as mensagens, as perguntas aos mentores, o ranking e os certificados. O ${pago.nome} abre os outros conteúdos.`,
      },
      {
        pergunta: 'Como faço para cancelar?',
        resposta:
          'Em Meu plano, no menu da sua conta. É na hora, sem multa e sem precisar falar com ninguém. Você continua assistindo a tudo até o fim do período que já pagou.',
      },
      {
        pergunta: 'E se eu me arrepender?',
        resposta:
          'Nos primeiros 7 dias, toque em "Desistir" em Meu plano: o valor volta inteiro, mesmo que você já tenha assistido.',
      },
      {
        pergunta: 'O que continua comigo se eu cancelar?',
        resposta:
          'O seu progresso, a sua lista, as suas notas e os seus certificados. Se você assinar de novo, recomeça de onde parou.',
      },
      {
        pergunta: 'Como é o pagamento?',
        resposta: provedor
          ? `Na página do ${provedor}, que recebe e protege os seus dados de pagamento. Aqui não passa nem fica guardado o número do seu cartão.`
          : 'Na página da empresa que recebe os pagamentos. Aqui não passa nem fica guardado o número do seu cartão.',
      },
    ];
  });
}
