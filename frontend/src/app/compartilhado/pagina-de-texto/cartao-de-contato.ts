import { Component, computed, input } from '@angular/core';

import { BotaoDeCopiar } from '../botao-de-copiar';
import { EmailDeContato } from '../email-de-contato';
import { EMAIL_DE_CONTATO } from '../nomes';

/** O e-mail de contato, que abre pronto para escrever, e o botão de copiar, para quem não usa o e-mail neste aparelho. */
@Component({
  selector: 'app-cartao-de-contato',
  imports: [BotaoDeCopiar, EmailDeContato],
  host: { class: 'block' },
  template: `
    <div
      class="mt-5 rounded-[20px] bg-white px-5 py-5 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:px-7"
    >
      <a
        class="inline-block py-3 text-[clamp(15px,4.4vw,19px)] leading-tight font-semibold"
        [href]="paraEscrever()"
        ><app-email-de-contato
      /></a>
      <div class="mt-2 sm:mt-0">
        <app-botao-de-copiar
          [texto]="email"
          rotulo="Copiar o e-mail"
          feito="E-mail copiado"
          classe="w-full sm:w-auto"
        />
      </div>
    </div>
  `,
})
export class CartaoDeContato {
  /** O assunto que já vai escrito no e-mail. */
  readonly assunto = input<string>();

  protected readonly email = EMAIL_DE_CONTATO;
  protected readonly paraEscrever = computed(() => {
    const assunto = this.assunto();
    return `mailto:${EMAIL_DE_CONTATO}${assunto ? `?subject=${encodeURIComponent(assunto)}` : ''}`;
  });
}
