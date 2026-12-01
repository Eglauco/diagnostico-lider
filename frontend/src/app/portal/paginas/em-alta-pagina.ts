import { Component } from '@angular/core';

import { emAlta, encher, TITULOS } from '../catalogo';
import { PortalFileira } from '../fileira/portal-fileira';
import { Fileira } from './inicio-pagina';

/** Em alta: as novidades, os Top 10 de trilhas e de palestras e o que estreia em breve. */
@Component({
  selector: 'app-em-alta-pagina',
  imports: [PortalFileira],
  template: `
    <div class="pl-fileiras">
      @for (fileira of fileiras; track fileira.nome) {
        <app-portal-fileira [nome]="fileira.nome" [itens]="fileira.itens" [variante]="fileira.variante ?? 'padrao'" />
      }
    </div>
  `,
  styleUrl: './paginas.css',
})
export class EmAltaPagina {
  protected readonly fileiras: Fileira[] = [
    { nome: 'Novidades no portal', itens: encher(TITULOS.filter((t) => t.selo === 'Novidade' || t.selo === 'Novo módulo'), 'novidades') },
    { nome: 'Top 10 trilhas da semana', itens: emAlta(TITULOS.filter((t) => t.tipo === 'trilha')), variante: 'top10' },
    { nome: 'Top 10 palestras da semana', itens: emAlta(TITULOS.filter((t) => t.tipo === 'palestra')), variante: 'top10' },
    { nome: 'Em breve', itens: TITULOS.filter((t) => t.selo === 'Em breve') },
    { nome: 'As mais assistidas pelas empresas', itens: emAlta(TITULOS, 14).reverse() },
  ];
}
