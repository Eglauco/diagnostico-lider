import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** O cartão escuro das páginas de texto ("Em resumo"): cada frase leva à parte que a explica. */
@Component({
  selector: 'app-resumo-da-pagina',
  host: { class: 'block' },
  imports: [RouterLink],
  template: `
    <section
      class="mt-8 rounded-[24px] bg-abeto [--foco:var(--color-brasa)] px-5 py-6 text-white sm:px-8 sm:py-8 lg:mt-12"
      aria-labelledby="em-resumo"
    >
      <h2 id="em-resumo" class="display text-[28px] leading-tight font-bold">{{ titulo() }}</h2>
      <ul class="mt-3">
        @for (r of itens(); track r.para) {
          <li class="border-t border-white/15 first:border-t-0">
            <a
              class="group flex min-h-12 items-center justify-between gap-4 py-3 text-[17px]"
              [routerLink]="endereco()"
              [fragment]="r.para"
            >
              <span class="underline-offset-4 group-hover:underline">{{ r.texto }}</span>
              <svg
                class="size-5 shrink-0 opacity-70"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M12 5v14M6 13l6 6 6-6" />
              </svg>
            </a>
          </li>
        }
      </ul>
    </section>
  `,
})
export class ResumoDaPagina {
  readonly titulo = input('Em resumo');
  /** O endereço da própria página ("/termos"): a âncora vai junto com ele. */
  readonly endereco = input.required<string>();
  readonly itens = input.required<readonly { para: string; texto: string }[]>();
}
