import { Component, computed, inject, input } from '@angular/core';

import { PortalCartao } from '../cartao/portal-cartao';
import { Titulo } from '../catalogo';
import { TelaDoPortal } from '../tela';

/** Uma grade de cartões (busca e "Navegar por tema"): um a menos por linha do que numa fileira. */
@Component({
  selector: 'app-portal-grade',
  imports: [PortalCartao],
  template: `
    <ul class="pl-grade" role="list" [style.--colunas]="colunas()">
      @for (item of itens(); track item.id) {
        <li><app-portal-cartao [titulo]="item" tamanhos="(min-width: 1400px) 17vw, (min-width: 800px) 24vw, 45vw" /></li>
      }
    </ul>
  `,
  styles: `
    .pl-grade {
      display: grid;
      grid-template-columns: repeat(var(--colunas), minmax(0, 1fr));
      gap: 44px var(--pl-vao);
      margin: 0;
      padding: 0 var(--pl-margem);
      list-style: none;
    }
  `,
})
export class PortalGrade {
  readonly itens = input.required<Titulo[]>();
  private readonly tela = inject(TelaDoPortal);
  protected readonly colunas = computed(() => Math.max(2, this.tela.porPagina() - 1));
}
