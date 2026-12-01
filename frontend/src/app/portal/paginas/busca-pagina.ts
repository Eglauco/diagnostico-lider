import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { buscar } from '../catalogo';
import { PortalGrade } from '../grade/portal-grade';

/** Os resultados da busca do cabeçalho (?q=), atualizados enquanto a pessoa digita. */
@Component({
  selector: 'app-busca-pagina',
  imports: [RouterLink, PortalGrade],
  template: `
    @if (resultados().length) {
      <p class="pl-busca-sugestoes">
        Explore títulos relacionados a:
        @for (tema of temas(); track tema) {
          <span><a routerLink="/portal-lider/temas" [queryParams]="{ tema }">{{ tema }}</a></span>
        }
      </p>
      <app-portal-grade [itens]="resultados()" />
    } @else if (q()) {
      <div class="pl-sem-resultado" role="status">
        <p>Sua busca por "{{ q() }}" não encontrou nenhum título.</p>
        <p>Sugestões:</p>
        <ul>
          <li>Tente outras palavras.</li>
          <li>Busque por um tema, como Comunicação ou Carreira.</li>
          <li>Busque pelo nome de um mentor, como Alê Prates.</li>
        </ul>
      </div>
    }
  `,
  styleUrl: './paginas.css',
})
export class BuscaPagina {
  readonly q = input<string>();

  protected readonly resultados = computed(() => buscar(this.q() ?? ''));
  protected readonly temas = computed(() => [...new Set(this.resultados().flatMap((t) => t.temas))].slice(0, 6));
}
