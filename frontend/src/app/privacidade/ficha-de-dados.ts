import { Component, computed, input } from '@angular/core';

import { FichaDeDados } from './textos-da-privacidade';

/** "e-mail" com um caractere invisível depois do hífen, para a palavra não quebrar em duas linhas. */
const EMAIL = 'e-\u2060mail';

/** Um assunto da política, com as cinco respostas sempre na mesma ordem: dá para achar a mesma coisa em todas as fichas. */
@Component({
  selector: 'app-ficha-de-dados',
  template: `
    <article class="rounded-[24px] bg-white px-5 py-6 sm:px-8 sm:py-7">
      <h3 class="display text-[24px] leading-tight font-bold">{{ ficha().nome }}</h3>
      <dl class="mt-4 grid gap-x-6 gap-y-3.5 sm:grid-cols-[9.5rem_1fr]">
        @for (l of linhas(); track l.rotulo) {
          <div class="sm:contents">
            <dt class="text-[15px] font-semibold text-abeto-2 sm:pt-0.5">{{ l.rotulo }}</dt>
            <dd class="text-[17px]">{{ l.texto }}</dd>
          </div>
        }
      </dl>
      @if (ficha().nota; as nota) {
        <p class="mt-5 rounded-2xl bg-nevoa px-4 py-3 text-[16px]">{{ nota }}</p>
      }
    </article>
  `,
})
export class Ficha {
  readonly ficha = input.required<FichaDeDados>();

  protected readonly linhas = computed(() => {
    const f = this.ficha();
    return [
      { rotulo: 'O que usamos', texto: f.oQue },
      { rotulo: 'Para quê', texto: f.paraQue },
      { rotulo: 'Base na lei', texto: f.base },
      { rotulo: 'Por quanto tempo', texto: f.quanto },
      { rotulo: 'Quem recebe', texto: f.quem },
    ].map((l) => ({ ...l, texto: l.texto.replaceAll('e-mail', EMAIL) }));
  });
}
