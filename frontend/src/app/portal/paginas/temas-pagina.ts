import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { colecao as colecaoPorId, TEMAS, TITULOS, titulosDaColecao } from '../catalogo';
import { PortalGrade } from '../grade/portal-grade';

const ORDENS = [
  { valor: 'sugestoes', rotulo: 'Sugestões para você' },
  { valor: 'recentes', rotulo: 'Mais recentes' },
  { valor: 'az', rotulo: 'De A a Z' },
  { valor: 'za', rotulo: 'De Z a A' },
];

/**
 * Navegar por tema: os filtros (tema, tipo e ordem) ficam na URL e a grade mostra o resultado. Com
 * ?colecao=, mostra só os títulos daquela coleção em destaque (o "Ver tudo" da faixa).
 */
@Component({
  selector: 'app-temas-pagina',
  imports: [PortalGrade],
  template: `
    <div class="pl-topo-pagina pl-topo-fixo">
      @if (colecaoAtual(); as c) {
        <div class="pl-topo-colecao">
          <p class="pl-topo-selo">Coleção em destaque</p>
          <h1>{{ c.nome }}</h1>
          <button type="button" class="pl-escolha-botao" (click)="filtrar('colecao', '')">Ver todos os temas</button>
        </div>
      } @else {
        <h1>Navegar por tema</h1>
      }
      <div class="pl-filtros">
        <label for="pl-filtro-tema">Escolha o que ver</label>
        <select id="pl-filtro-tema" [value]="tema() ?? ''" (change)="filtrar('tema', $any($event.target).value)">
          <option value="">Todos os temas</option>
          @for (t of temas; track t) {
            <option [value]="t">{{ t }}</option>
          }
        </select>
        <select aria-label="Tipo" [value]="tipo() ?? ''" (change)="filtrar('tipo', $any($event.target).value)">
          <option value="">Trilhas e palestras</option>
          <option value="trilha">Só trilhas</option>
          <option value="palestra">Só palestras</option>
        </select>
        <select aria-label="Ordem" [value]="ordem() ?? 'sugestoes'" (change)="filtrar('ordem', $any($event.target).value)">
          @for (o of ordens; track o.valor) {
            <option [value]="o.valor">{{ o.rotulo }}</option>
          }
        </select>
      </div>
    </div>
    @if (itens().length) {
      <app-portal-grade [itens]="itens()" />
    } @else {
      <p class="pl-sem-resultado">Nenhum título com esses filtros ainda. Escolha outro tema ou tipo.</p>
    }
  `,
  styleUrl: './paginas.css',
})
export class TemasPagina {
  readonly tema = input<string>();
  readonly tipo = input<string>();
  readonly ordem = input<string>();
  readonly colecao = input<string>();

  private readonly router = inject(Router);
  protected readonly temas = TEMAS;
  protected readonly ordens = ORDENS;
  protected readonly colecaoAtual = computed(() => colecaoPorId(this.colecao()));

  protected readonly itens = computed(() => {
    const tema = this.tema();
    const tipo = this.tipo();
    const c = this.colecaoAtual();
    const base = c ? titulosDaColecao(c) : TITULOS;
    const lista = base.filter((t) => (!tema || t.temas.includes(tema)) && (!tipo || t.tipo === tipo));
    // Na coleção, as sugestões seguem a ordem escolhida para ela.
    if (c && (!this.ordem() || this.ordem() === 'sugestoes')) return lista;
    switch (this.ordem()) {
      case 'recentes':
        return [...lista].sort((a, b) => b.ano - a.ano || b.popularidade - a.popularidade);
      case 'az':
        return [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      case 'za':
        return [...lista].sort((a, b) => b.nome.localeCompare(a.nome, 'pt-BR'));
      default:
        return [...lista].sort((a, b) => b.popularidade - a.popularidade);
    }
  });

  protected filtrar(chave: 'tema' | 'tipo' | 'ordem' | 'colecao', valor: string): void {
    void this.router.navigate([], {
      queryParams: { [chave]: valor || null },
      queryParamsHandling: 'merge',
      state: MANTER_ROLAGEM,
    });
  }
}
