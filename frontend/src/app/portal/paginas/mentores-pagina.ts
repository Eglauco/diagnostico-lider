import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { iniciais, Mentor, rotaDoMentor } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { TelaDoPortal } from '../tela';
import { MentoresCarrossel } from './mentores-carrossel';

/**
 * Mentores: no topo, o carrossel com um mentor por vez (com o título da página dentro do banner);
 * embaixo, todos os mentores num cartão em pé cada, na ordem do painel, com a foto, o nome desenhado,
 * a especialidade e quantos conteúdos ele tem no portal. O cartão abre a página do mentor.
 */
@Component({
  selector: 'app-mentores-pagina',
  imports: [NgOptimizedImage, RouterLink, Icone, FocoDaFoto, MentoresCarrossel],
  template: `
    @if (mentores().length) {
      <app-mentores-carrossel />
      <section class="pl-todos" aria-labelledby="pl-todos-titulo">
        <div class="pl-todos-topo">
          <h2 id="pl-todos-titulo">Todos os mentores</h2>
          <p>Escolha alguém para conhecer a trajetória e ver todos os conteúdos com essa pessoa.</p>
        </div>
        <ul class="pl-mentores" role="list" [style.--colunas]="colunas()">
          @for (m of mentores(); track m.id; let i = $index) {
            <li [style.--i]="i < 12 ? i : 12">
              <a class="pl-mentor-cartao" [routerLink]="rota(m)">
                <span class="pl-mentor-midia">
                  @if (m.foto) {
                    <img [ngSrc]="m.foto + '?ar=3:4'" [focoDe]="m.foto" fill [sizes]="tamanhos" alt="" />
                  } @else {
                    <span class="pl-mentor-iniciais" aria-hidden="true">{{ iniciais(m.nome) }}</span>
                  }
                </span>
                <span class="pl-mentor-texto">
                  <span class="pl-nome pl-mentor-nome">{{ m.nome }}</span>
                  @if (m.especialidade) {
                    <span class="pl-mentor-especialidade">{{ m.especialidade }}</span>
                  }
                  <span class="pl-mentor-conteudos"><app-icone nome="curva" [tamanho]="16" [espessura]="2.4" />{{ contagem(m) }}</span>
                </span>
              </a>
            </li>
          }
        </ul>
      </section>
    } @else {
      <div class="pl-topo-pagina pl-topo-mentores">
        <h1>Mentores</h1>
        <p>Quem ensina no portal. Escolha alguém para conhecer a trajetória e ver todos os conteúdos com essa pessoa.</p>
      </div>
      <div class="pl-vazio">
        <span class="pl-vazio-icone" aria-hidden="true"><app-icone nome="curva" [tamanho]="30" [espessura]="2.4" /></span>
        <p>Os mentores aparecem aqui quando o primeiro conteúdo estrear.</p>
      </div>
    }
  `,
  styleUrls: ['../portal-base.css', './paginas.css', './mentores-pagina.css'],
})
export class MentoresPagina {
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly tela = inject(TelaDoPortal);

  protected readonly mentores = this.catalogo.mentores;
  protected readonly iniciais = iniciais;
  protected readonly rota = rotaDoMentor;
  protected readonly tamanhos = '(min-width: 1800px) 15vw, (min-width: 1400px) 18vw, (min-width: 1100px) 23vw, (min-width: 640px) 31vw, 46vw';

  /** Cartões em pé, então mais largos que os das fileiras: dois no celular, até seis na tela grande. */
  protected readonly colunas = computed(() => {
    const l = this.tela.largura();
    return l >= 1800 ? 6 : l >= 1400 ? 5 : l >= 1100 ? 4 : l >= 640 ? 3 : 2;
  });

  /** Quantos conteúdos dele o portal mostra (os em breve contam). */
  private readonly conteudos = computed(() => {
    const contas = new Map<string, number>();
    for (const t of this.catalogo.titulos()) for (const nome of t.mentores) contas.set(nome, (contas.get(nome) ?? 0) + 1);
    return contas;
  });

  protected contagem(m: Mentor): string {
    const n = this.conteudos().get(m.nome) ?? 0;
    return n === 1 ? '1 conteúdo' : `${n} conteúdos`;
  }
}
