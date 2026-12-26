import { NgTemplateOutlet } from '@angular/common';
import { booleanAttribute, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * As partes de uma página de texto. Ao lado do texto, no computador, a lista fica presa no alto e rola sozinha quando não cabe na
 * tela; dobrada, no celular, é o "O que tem nesta página". A página põe as duas, cada uma na largura dela.
 */
@Component({
  selector: 'app-indice-da-pagina',
  imports: [NgTemplateOutlet, RouterLink],
  template: `
    @if (dobrada()) {
      <details class="group mt-4 rounded-[24px] border-2 border-linha px-5">
        <summary
          class="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold [&::-webkit-details-marker]:hidden"
        >
          O que tem nesta página
          <svg
            class="size-6 shrink-0 transition-transform duration-200 group-open:rotate-45"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </summary>
        <nav class="pb-4" [attr.aria-label]="rotulo()">
          <ng-container [ngTemplateOutlet]="lista" />
        </nav>
      </details>
    } @else {
      <!-- O recuo dos lados é o espaço do contorno do foco, que a rolagem cortaria. -->
      <nav
        class="sticky top-6 -mx-2 max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain px-2 [scrollbar-width:thin]"
        [attr.aria-label]="rotulo()"
      >
        <ng-container [ngTemplateOutlet]="lista" />
      </nav>
    }

    <ng-template #lista>
      <ul>
        @for (p of partes(); track p.id) {
          <li>
            <a
              class="flex min-h-12 items-center py-1.5 text-[16px] leading-snug text-abeto-2 underline-offset-4 hover:text-abeto hover:underline lg:min-h-10"
              [routerLink]="endereco()"
              [fragment]="p.id"
              >{{ p.nome }}</a
            >
          </li>
        }
      </ul>
    </ng-template>
  `,
})
export class IndiceDaPagina {
  /** O endereço da própria página ("/termos"): a âncora vai junto com ele. */
  readonly endereco = input.required<string>();
  readonly partes = input.required<readonly { id: string; nome: string }[]>();
  /** O nome da lista para o leitor de tela: "Partes desta política". */
  readonly rotulo = input.required<string>();
  readonly dobrada = input(false, { transform: booleanAttribute });
}
