import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { iniciais, rotaDoMentor } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { PortalGrade } from '../grade/portal-grade';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';

/**
 * Os resultados da busca do cabeçalho (?q=), atualizados enquanto a pessoa digita: primeiro os
 * mentores (pelo nome ou pela especialidade), que levam à página de cada um; depois os títulos. No fim,
 * a mesma busca na Comunidade (colegas, rodas e conversas), que tem a sua própria busca.
 */
@Component({
  selector: 'app-busca-pagina',
  imports: [NgOptimizedImage, RouterLink, PortalGrade, Icone, FocoDaFoto],
  template: `
    @if (mentores().length) {
      <section class="pl-busca-mentores" aria-labelledby="pl-busca-mentores-titulo">
        <h2 id="pl-busca-mentores-titulo" class="pl-busca-titulo">Mentores</h2>
        <ul class="pl-busca-lista" role="list">
          @for (m of mentores(); track m.id) {
            <li>
              <a class="pl-busca-mentor" [routerLink]="rotaDoMentor(m)">
                <span class="pl-busca-foto" aria-hidden="true">
                  @if (m.foto) {
                    <img [ngSrc]="m.foto" [focoDe]="m.foto" fill ngSrcset="240w, 640w" sizes="56px" alt="" />
                  } @else {
                    {{ iniciais(m.nome) }}
                  }
                </span>
                <span class="pl-busca-texto">
                  <b>{{ m.nome }}</b>
                  <small>{{ m.especialidade || 'Ver a página' }}</small>
                </span>
                <app-icone nome="seta-direita" class="pl-busca-seta" [tamanho]="20" [espessura]="2.4" />
              </a>
            </li>
          }
        </ul>
      </section>
    }
    @if (resultados().length) {
      <p class="pl-busca-sugestoes">
        Explore títulos relacionados a:
        @for (tema of temas(); track tema) {
          <span><a routerLink="/portal-lider/temas" [queryParams]="{ tema }">{{ tema }}</a></span>
        }
      </p>
      <app-portal-grade [itens]="resultados()" />
    } @else if (q() && !mentores().length) {
      <div class="pl-sem-resultado" role="status">
        <p>Sua busca por "{{ q() }}" não encontrou nenhum título.</p>
        <p>Sugestões:</p>
        <ul>
          <li>Tente outras palavras.</li>
          <li>Busque por um tema, como Comunicação ou Carreira.</li>
          <li>Busque pelo nome de quem ensina, como Alê Prates.</li>
        </ul>
      </div>
    }
    @if (q()?.trim()) {
      <p class="pl-busca-comunidade">
        <app-icone nome="pessoas" [tamanho]="20" />
        <span>
          Procurando um colega ou uma conversa?
          <a routerLink="/portal-lider/comunidade/busca" [queryParams]="{ q: q()?.trim() }">Buscar "{{ q()?.trim() }}" na comunidade</a>
        </span>
      </p>
    }
  `,
  styleUrls: ['./paginas.css', './busca-pagina.css'],
})
export class BuscaPagina {
  readonly q = input<string>();

  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly iniciais = iniciais;
  protected readonly rotaDoMentor = rotaDoMentor;

  protected readonly resultados = computed(() => this.catalogo.buscar(this.q() ?? ''));
  protected readonly mentores = computed(() => this.catalogo.buscarMentores(this.q() ?? ''));
  protected readonly temas = computed(() => [...new Set(this.resultados().flatMap((t) => t.temas))].slice(0, 6));
}
