import { Component, computed, inject } from '@angular/core';

import { ehNovidade, emAlta, maisNovos, nomeDoTop } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { PortalFileira } from '../fileira/portal-fileira';
import { Icone } from '../icone';
import { Fileira } from './inicio-pagina';

/** Em alta: as novidades, o Top 10 de cada categoria (na ordem do painel) e o que estreia em breve. */
@Component({
  selector: 'app-em-alta-pagina',
  imports: [PortalFileira, Icone],
  template: `
    <div class="pl-fileiras">
      @for (fileira of fileiras(); track fileira.nome) {
        <app-portal-fileira [nome]="fileira.nome" [itens]="fileira.itens" [variante]="fileira.variante ?? 'padrao'" />
      } @empty {
        <h1 class="pl-secao-titulo">Em alta</h1>
        <div class="pl-vazio">
          <span class="pl-vazio-icone"><app-icone nome="curva" [tamanho]="30" [espessura]="2.4" /></span>
          Ainda não há conteúdos no portal. Os mais vistos e as novidades aparecem aqui.
        </div>
      }
    </div>
  `,
  styleUrl: './paginas.css',
})
export class EmAltaPagina {
  private readonly catalogo = inject(CatalogoDoPortal);

  protected readonly fileiras = computed<Fileira[]>(() => {
    const disponiveis = this.catalogo.disponiveis();
    const fileiras: Fileira[] = [
      { nome: 'Novidades no portal', itens: disponiveis.filter((t) => ehNovidade(t)).sort(maisNovos) },
      ...this.catalogo.categoriasComConteudo().map(
        (c): Fileira => {
          const dela = disponiveis.filter((t) => t.categoria === c.id);
          return { nome: nomeDoTop(c, dela), itens: emAlta(dela), variante: 'top10' };
        },
      ),
      { nome: 'Em breve', itens: this.catalogo.emBreve() },
    ];
    return fileiras.filter((f) => f.itens.length);
  });
}
