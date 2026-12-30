import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { maisNovos } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { PortalGrade } from '../grade/portal-grade';
import { PlanosDoPortal } from '../planos/planos-do-portal';

const ORDENS = [
  { valor: 'sugestoes', rotulo: 'Sugestões para você' },
  { valor: 'recentes', rotulo: 'Mais recentes' },
  { valor: 'az', rotulo: 'De A a Z' },
  { valor: 'za', rotulo: 'De Z a A' },
];

/**
 * Temas: os filtros (tema, categoria e ordem) ficam na URL e a grade mostra o resultado. Com
 * ?colecao=, mostra só os títulos daquela coleção em destaque (o "Ver tudo" da faixa). Com ?plano=gratis, só o que abre para quem está no
 * plano gratuito.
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
        <h1>Temas</h1>
      }
      <div class="pl-filtros">
        <label for="pl-filtro-tema">Escolha o que ver</label>
        <select id="pl-filtro-tema" [value]="tema() ?? ''" (change)="filtrar('tema', $any($event.target).value)">
          <option value="">Todos os temas</option>
          @for (t of temas(); track t) {
            <option [value]="t" [selected]="t === tema()">{{ t }}</option>
          }
        </select>
        @if (categorias().length > 1) {
          <select aria-label="Categoria" [value]="categoria() ?? ''" (change)="filtrar('categoria', $any($event.target).value)">
            <option value="">Todas as categorias</option>
            @for (c of categorias(); track c.id) {
              <option [value]="c.id" [selected]="c.id === categoria()">{{ c.plural }}</option>
            }
          </select>
        }
        @if (planos.gratuito()) {
          <select aria-label="Plano" [value]="plano() ?? ''" (change)="filtrar('plano', $any($event.target).value)">
            <option value="">Todos os planos</option>
            <option value="gratis" [selected]="plano() === 'gratis'">Só os grátis</option>
          </select>
        }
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
      <p class="pl-sem-resultado">Nenhum conteúdo com esses filtros ainda. Escolha outro tema ou categoria.</p>
    }
  `,
  styleUrl: './paginas.css',
})
export class TemasPagina {
  readonly tema = input<string>();
  /** O id da categoria (vazio: todas). */
  readonly categoria = input<string>();
  readonly ordem = input<string>();
  readonly colecao = input<string>();
  /** gratis: só o que abre sem assinar. */
  readonly plano = input<string>();

  protected readonly planos = inject(PlanosDoPortal);
  private readonly router = inject(Router);
  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly temas = this.catalogo.temas;
  /** As categorias com conteúdo à mostra, na ordem do painel (com uma só, o filtro não aparece). */
  protected readonly categorias = this.catalogo.categoriasComConteudo;
  protected readonly ordens = ORDENS;
  protected readonly colecaoAtual = computed(() => this.catalogo.colecao(this.colecao()));

  protected readonly itens = computed(() => {
    const tema = this.tema();
    const categoria = this.categoria();
    const c = this.colecaoAtual();
    const base = c ? this.catalogo.titulosDaColecao(c) : this.catalogo.titulos();
    const soGratis = this.plano() === 'gratis' && this.planos.gratuito();
    const lista = base.filter(
      (t) => (!tema || t.temas.includes(tema)) && (!categoria || t.categoria === categoria) && (!soGratis || !t.bloqueado),
    );
    // Na coleção, as sugestões seguem a ordem escolhida para ela.
    if (c && (!this.ordem() || this.ordem() === 'sugestoes')) return lista;
    switch (this.ordem()) {
      case 'recentes':
        return [...lista].sort(maisNovos);
      case 'az':
        return [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      case 'za':
        return [...lista].sort((a, b) => b.nome.localeCompare(a.nome, 'pt-BR'));
      default:
        return [...lista].sort((a, b) => b.popularidade - a.popularidade);
    }
  });

  protected filtrar(chave: 'tema' | 'categoria' | 'ordem' | 'colecao' | 'plano', valor: string): void {
    void this.router.navigate([], {
      queryParams: { [chave]: valor || null },
      queryParamsHandling: 'merge',
      state: MANTER_ROLAGEM,
    });
  }
}
