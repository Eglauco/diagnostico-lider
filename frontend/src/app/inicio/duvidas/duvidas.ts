import { Component } from '@angular/core';

import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { PLANOS_NO_AR } from '../../compartilhado/planos';

/** O que não custa nada, com o plano pago no ar e sem ele. */
const GRATUITOS = DIAGNOSTICO_INDIVIDUAL
  ? {
      comPlano: 'O diagnóstico, a conta e uma parte dos conteúdos são gratuitos',
      tudo: 'O diagnóstico e o portal são gratuitos',
    }
  : {
      comPlano: 'A conta e uma parte dos conteúdos são gratuitas',
      tudo: 'O portal é gratuito',
    };

/** As dúvidas de quem desconfia. A resposta vem na primeira palavra, em letras enormes; o resto explica. */
@Component({
  selector: 'app-duvidas',
  styleUrls: ['../pagina.css', './duvidas.css'],
  template: `
    <section aria-labelledby="titulo-das-duvidas">
      <h2 class="titulo" id="titulo-das-duvidas">Pode perguntar.</h2>
      <div class="lista">
        @for (d of duvidas; track d.pergunta; let primeira = $first) {
          <details [open]="primeira">
            <summary>
              {{ d.pergunta }}
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M12 3v18M3 12h18" />
              </svg>
            </summary>
            <p class="resposta">
              <span class="curta"
                ><b>{{ d.curta }}</b></span
              >&ngsp;
              <span class="resto">{{ d.resto }}</span>
            </p>
          </details>
        }
      </div>
    </section>
  `,
})
export class Duvidas {
  protected readonly duvidas = [
    {
      pergunta: 'Isso não é desculpa para ser duro?',
      curta: 'Não.',
      resto:
        'Exigir não autoriza humilhar: grosseria também é coisa de criança. Adulto fala do que aconteceu, explica o critério e ajuda a pessoa a chegar lá.',
    },
    {
      pergunta: 'Vocês estão chamando o meu time de criança?',
      curta: 'Não.',
      resto:
        'Criança, aqui, é um comportamento. Ele aparece no líder, no time e na própria empresa. Por isso a conversa começa por quem lidera.',
    },
    {
      pergunta: 'Exigir é pedir mais horas?',
      curta: 'Não.',
      resto:
        'É exigir melhor, e não exigir mais: combinar o que precisa ser feito, com critério, prazo e ajuda. Adulto também diz quando não vai dar.',
    },
    PLANOS_NO_AR
      ? {
          pergunta: 'Preciso pagar alguma coisa?',
          curta: 'Para começar, não.',
          resto: `${GRATUITOS.comPlano}, sem cartão. Quem quiser todos assina o plano pago, por mês, e cancela quando quiser.`,
        }
      : {
          pergunta: 'Preciso pagar alguma coisa?',
          curta: 'Hoje, não.',
          resto: `${GRATUITOS.tudo}, e a gente não pede cartão.`,
        },
    {
      pergunta: 'A minha empresa vê o que eu faço no portal?',
      curta: 'Não.',
      resto:
        'A conta é sua: a empresa não recebe nada do que você estuda, pergunta ou responde ali.',
    },
    {
      pergunta: 'Preciso instalar um aplicativo?',
      curta: 'Não.',
      resto:
        'O portal funciona no navegador do celular e do computador. O aplicativo está chegando às lojas.',
    },
  ];
}
