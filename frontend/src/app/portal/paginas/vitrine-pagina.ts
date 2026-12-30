import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ehNovidade, emAlta, maisNovos, nomeDoTop, temasDe, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { PortalDestaque } from '../destaque/portal-destaque';
import { PortalFileira } from '../fileira/portal-fileira';
import { Icone } from '../icone';
import { Fileira } from './inicio-pagina';
import { PortalACaminho } from './portal-a-caminho';

/** A partir de quantos conteúdos a categoria ganha as novidades e uma fileira por tema: com menos, seriam os mesmos cartões de novo. */
const PARA_TER_FILEIRAS = 8;

const maisVistos = (a: Titulo, b: Titulo) => b.popularidade - a.popularidade;

/**
 * A página de uma categoria (/portal-lider/{id}, do cadastro do painel): o nome, a descrição, o
 * seletor de temas, o destaque (o da home, se for desta categoria; senão o mais visto) e as
 * fileiras: os mais assistidos, as novidades e uma por tema (se já há bastante coisa) e as que vão estrear. Um endereço que não é de
 * nenhuma categoria mostra que a página não existe.
 */
@Component({
  selector: 'app-vitrine-pagina',
  imports: [RouterLink, PortalDestaque, PortalFileira, Icone, PortalACaminho],
  template: `
    @if (info(); as c) {
      <div class="pl-topo-pagina">
        <h1>{{ c.plural }}</h1>
        @if (temas().length) {
          <div class="pl-escolha">
            <button type="button" class="pl-escolha-botao" (click)="escolhendo.set(!escolhendo())" [attr.aria-expanded]="escolhendo()">
              Temas <app-icone nome="triangulo" [tamanho]="16" />
            </button>
            @if (escolhendo()) {
              <ul class="pl-escolha-lista">
                @for (tema of temas(); track tema) {
                  <li><a routerLink="/portal-lider/temas" [queryParams]="{ tema, categoria: c.id }">{{ tema }}</a></li>
                }
              </ul>
            }
          </div>
        }
        @if (c.descricao) {
          <p class="pl-topo-descricao">{{ c.descricao }}</p>
        }
      </div>
      @if (destaque(); as d) {
        <app-portal-destaque [titulo]="d" />
      } @else {
        <app-portal-a-caminho [titulo]="c.plural + ' a caminho'" texto="O primeiro conteúdo aparece aqui assim que estrear, e o sino lá em cima avisa." />
      }
      <div class="pl-fileiras">
        @for (fileira of fileiras(); track fileira.nome) {
          <app-portal-fileira [nome]="fileira.nome" [itens]="fileira.itens" [variante]="fileira.variante ?? 'padrao'" />
        }
      </div>
    } @else {
      <app-portal-a-caminho titulo="Esta página não existe" texto="O endereço pode ter mudado. Os conteúdos estão no início e no menu, lá em cima." />
      <p class="pl-voltar-ao-inicio"><a routerLink="/portal-lider">Ir para o início</a></p>
    }
  `,
  styleUrl: './paginas.css',
  host: { '(document:keydown.escape)': 'escolhendo.set(false)' },
})
export class VitrinePagina {
  /** O id da categoria, do endereço (/portal-lider/trilhas). */
  readonly categoria = input.required<string>();

  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly escolhendo = signal(false);
  protected readonly info = computed(() => this.catalogo.categoria(this.categoria()));
  private readonly daCategoria = computed(() => this.catalogo.titulos().filter((t) => t.categoria === this.categoria()));
  protected readonly temas = computed(() => temasDe(this.daCategoria()));

  protected readonly destaque = computed(() => {
    const daHome = this.catalogo.destaque();
    return daHome?.categoria === this.categoria() ? daHome : (emAlta(this.daCategoria(), 1)[0] ?? null);
  });

  protected readonly fileiras = computed<Fileira[]>(() => {
    const c = this.info();
    if (!c) return [];
    const daCategoria = this.daCategoria();
    const disponiveis = daCategoria.filter((t) => t.selo !== 'Em breve');
    const fileiras: Fileira[] = [{ nome: nomeDoTop(c, disponiveis), itens: emAlta(disponiveis), variante: 'top10' }];
    if (disponiveis.length >= PARA_TER_FILEIRAS) {
      fileiras.push({ nome: `Novidades em ${c.plural}`, itens: disponiveis.filter((t) => ehNovidade(t)).sort(maisNovos) });
      // Uma fileira por tema, a partir de dois títulos (com um só, repetiria o mesmo cartão em várias).
      for (const tema of this.temas()) {
        const doTema = disponiveis.filter((t) => t.temas.includes(tema)).sort(maisVistos);
        if (doTema.length >= 2) fileiras.push({ nome: `${c.plural} de ${tema.toLowerCase()}`, itens: doTema });
      }
    }
    fileiras.push({ nome: 'Em breve', itens: daCategoria.filter((t) => t.selo === 'Em breve') });
    return fileiras.filter((f) => f.itens.length);
  });
}
