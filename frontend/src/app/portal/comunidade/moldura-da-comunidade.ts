import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AvisoDeDemonstracao } from '../conta/demonstracao';
import { Icone } from '../icone';
import { CabecaDaComunidade } from './cabeca-da-comunidade';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { TrilhoDaComunidade } from './trilho-da-comunidade';

/**
 * A moldura de todas as páginas da Comunidade, para a tela inteira ser usada em cada largura:
 * - no celular, uma coluna (o que vem marcado com o atributo `lado` entra antes ou depois do conteúdo);
 * - a partir de 1.024 px, o conteúdo numa coluna de leitura e o `lado` preso à direita, encostado na margem;
 * - a partir de 1.440 px, três colunas: o trilho (o seu cartão, o mural e as suas rodas) à esquerda, o conteúdo no meio
 *   e o `lado` à direita, com as bordas alinhadas às do cabeçalho do portal.
 *
 * Sem o trilho e sem coluna esquerda (o líder que não está na comunidade), a página fica numa largura só, no meio da tela.
 *
 * Com uma coluna esquerda da própria página (o que vier marcado com `esquerda`), ela entra no lugar do trilho e a
 * página segue de ponta a ponta, alinhada à capa do topo:
 * - `esquerda="largo"` (a roda de um conteúdo: as aulas e quem ensina): só a partir de 1.440 px, presa ao rolar;
 * - `esquerda="sempre"` (o perfil de um líder: sobre, temas e trajetória): em toda largura. No celular vem antes do
 *   conteúdo; de 1.024 a 1.440 px, em cima dele, com o `lado` à direita dos dois; a partir de 1.440 px, à esquerda.
 *
 * Uso: <app-moldura-da-comunidade> conteúdo… <div lado>…</div> </app-moldura-da-comunidade>. O que vier marcado com
 * `topo` (o topo da roda de um conteúdo) fica acima das colunas, de ponta a ponta.
 *
 * A moldura lê a comunidade (GET /api/portal/comunidade) ao abrir. Se a conta não é de um líder nem da equipe, ou se a
 * primeira leitura falha, ela mostra só isso (com o "Tentar de novo"), no lugar das colunas.
 */
@Component({
  selector: 'app-moldura-da-comunidade',
  imports: [RouterLink, Icone, AvisoDeDemonstracao, CabecaDaComunidade, TrilhoDaComunidade],
  styleUrls: ['../jornada/jornada-base.css'],
  host: { '[class.lado-antes]': 'ladoAntes()', '[class.sem-trilho]': 'centralizada()' },
  template: `
    @if (estado.semAcesso(); as motivo) {
      <section class="parada" aria-labelledby="comunidade-parada">
        <h1 id="comunidade-parada" class="parada-titulo">A comunidade é só para líderes</h1>
        <p class="j-texto">{{ motivo }}</p>
        <div class="j-acoes">
          <a class="j-botao j-botao-verde" routerLink="/portal-lider">Ir para o início</a>
        </div>
      </section>
    } @else if (!estado.pronta() && estado.erro(); as erro) {
      <section class="parada" aria-labelledby="comunidade-parada" role="alert">
        <h1 id="comunidade-parada" class="parada-titulo">
          <app-icone nome="alerta" [tamanho]="24" /> A comunidade não abriu
        </h1>
        <p class="j-texto">{{ erro }}</p>
        <div class="j-acoes">
          <button
            type="button"
            class="j-botao j-botao-verde"
            [attr.aria-disabled]="estado.carregando()"
            (click)="tentarDeNovo()"
          >
            {{ estado.carregando() ? 'Abrindo…' : 'Tentar de novo' }}
          </button>
        </div>
      </section>
    } @else {
      <p class="sr-only" role="status">{{ estado.anuncio() }}</p>
      <app-aviso-de-demonstracao class="topo-da-pagina" />
      @if (cabeca()) {
        <app-cabeca-da-comunidade [compacta]="compacta()" [buscaNoCampo]="buscaNoCampo()" />
      }
      <!-- O topo da roda de um conteúdo, de ponta a ponta acima das colunas. -->
      <div class="topo-da-pagina"><ng-content select="[topo]" /></div>
      <div
        class="moldura"
        [class.com-cabeca]="cabeca() && !compacta()"
        [class.com-topo]="compacta()"
        [class.sem-trilho]="centralizada()"
        [class.esquerda-largo]="esquerda() === 'largo'"
        [class.esquerda-sempre]="esquerda() === 'sempre'"
      >
        @if (trilho() && esquerda() === 'nao') {
          <app-trilho-da-comunidade class="trilho" />
        }
        <div class="esquerda"><ng-content select="[esquerda]" /></div>
        <div class="centro"><ng-content /></div>
        <div class="lado"><ng-content select="[lado]" /></div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .parada {
      max-width: 40rem;
      margin: 24px var(--pl-margem) 0;
      padding: 24px 20px;
      border-radius: 20px;
      background: var(--pl-superficie);
    }
    @media (min-width: 64rem) {
      .parada {
        margin: 48px auto 0;
        padding: 32px;
      }
    }
    .parada-titulo {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0;
      font-family: var(--pl-fonte-titulo);
      font-size: 24px;
      font-weight: 700;
      line-height: 1.2;
    }
    .parada-titulo app-icone {
      flex: none;
      color: #ff8a8a;
    }
    .j-botao:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .topo-da-pagina {
      padding: 0 var(--pl-margem);
    }
    .moldura {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      row-gap: 36px;
      padding: 8px var(--pl-margem) 0;
    }
    .com-cabeca {
      padding-top: 24px;
    }
    .com-topo {
      padding-top: 20px;
    }
    .trilho,
    .esquerda {
      display: none;
    }
    .centro,
    .lado {
      min-width: 0;
      max-width: 46rem;
    }
    :host(.lado-antes) .lado {
      order: -1;
    }
    @media (min-width: 64rem) {
      .moldura {
        grid-template-columns: minmax(0, 46rem) minmax(17rem, 20rem);
        column-gap: 40px;
        justify-content: space-between;
        align-items: start;
      }
      .com-cabeca,
      .com-topo {
        padding-top: 28px;
      }
      .centro,
      .lado {
        max-width: none;
      }
      :host(.lado-antes) .lado {
        order: 0;
      }
      /* Preso enquanto o conteúdo rola; se for mais alto que a tela, rola por dentro, com uma barra fina que mostra que há mais. */
      .lado {
        position: sticky;
        top: 96px;
        max-height: calc(100dvh - 112px);
        overflow-y: auto;
        scrollbar-width: thin;
        scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
      }
    }
    @media (min-width: 90rem) {
      .moldura {
        grid-template-columns: 15rem minmax(0, 46rem) 20rem;
        column-gap: 40px;
      }
      /* Preso abaixo do topo; se for mais alto que a tela, preso pelo pé (o trilho calcula o --trilho-topo). */
      .trilho {
        display: block;
        position: sticky;
        top: var(--trilho-topo, 96px);
      }
      /* A coluna esquerda da roda, presa como o trilho; se for mais alta que a tela, rola por dentro. */
      .esquerda-largo .esquerda {
        display: block;
        position: sticky;
        top: 96px;
        min-width: 0;
        max-height: calc(100dvh - 112px);
        overflow-y: auto;
        scrollbar-width: thin;
        scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
      }
    }
    @media (min-width: 110rem) {
      .moldura {
        grid-template-columns: 18rem minmax(0, 48rem) 24rem;
        column-gap: 48px;
      }
    }
    /* A coluna esquerda do perfil, em toda largura (ver acima). */
    .esquerda-sempre .esquerda {
      display: block;
      min-width: 0;
    }
    .moldura.esquerda-sempre {
      row-gap: 12px;
    }
    @media (min-width: 64rem) {
      .esquerda-sempre .esquerda,
      .esquerda-sempre .centro {
        grid-column: 1;
      }
      .esquerda-sempre .lado {
        grid-column: 2;
        grid-row: 1 / span 2;
      }
    }
    @media (min-width: 90rem) {
      .moldura.esquerda-sempre {
        grid-template-columns: 20rem minmax(0, 44rem) 20rem;
      }
      .esquerda-sempre .esquerda {
        grid-column: 1;
        grid-row: 1;
      }
      .esquerda-sempre .centro {
        grid-column: 2;
        grid-row: 1;
      }
      .esquerda-sempre .lado {
        grid-column: 3;
        grid-row: 1;
      }
    }
    @media (min-width: 110rem) {
      .moldura.esquerda-sempre {
        grid-template-columns: 24rem minmax(0, 48rem) 24rem;
      }
    }

    /* Sem o trilho: as duas colunas juntas no meio da tela, e a cabeça e o topo na mesma largura que elas. */
    @media (min-width: 64rem) {
      :host(.sem-trilho) {
        --largura-sem-trilho: calc(70rem + 40px);
      }
      .moldura.sem-trilho {
        grid-template-columns: minmax(0, 50rem) minmax(17rem, 20rem);
        justify-content: center;
      }
      :host(.sem-trilho) app-cabeca-da-comunidade,
      :host(.sem-trilho) .topo-da-pagina,
      :host(.sem-trilho) .moldura {
        box-sizing: content-box;
        max-width: var(--largura-sem-trilho);
        margin-inline: auto;
      }
    }
    @media (min-width: 110rem) {
      :host(.sem-trilho) {
        --largura-sem-trilho: calc(74rem + 48px);
      }
      .moldura.sem-trilho {
        grid-template-columns: minmax(0, 52rem) 22rem;
      }
    }
  `,
})
export class MolduraDaComunidade {
  /** O topo com o nome da comunidade, quem lê e a busca (a página de uma conversa e o perfil não têm). */
  readonly cabeca = input(true);
  /** No celular, o `lado` vem antes do conteúdo (o "Esta semana" do mural, a promessa das perguntas). */
  readonly ladoAntes = input(false);
  /** Na roda de um conteúdo: o topo encolhe para a linha de volta à comunidade e a roda ocupa o lugar do título. */
  readonly roda = input(false);
  /** O topo encolhido sem ser uma roda (os resultados da busca), com o campo de busca também no celular. */
  readonly cabecaCompacta = input(false);
  readonly buscaNoCampo = input(false);
  protected readonly compacta = computed(() => this.roda() || this.cabecaCompacta());
  /** O trilho da esquerda (o seu cartão, o mural e as rodas). O perfil de um líder não tem: só a pessoa que você abriu. */
  readonly trilho = input(true);
  /** A coluna da esquerda da própria página (marcada com `esquerda`) no lugar do trilho: "largo" na roda, "sempre" no perfil. */
  readonly esquerda = input<'nao' | 'largo' | 'sempre'>('nao');

  /** Sem trilho e sem coluna esquerda: a página fica numa largura só, no meio da tela. */
  protected readonly centralizada = computed(() => !this.trilho() && this.esquerda() === 'nao');

  protected readonly estado = inject(ComunidadeDoPortal);

  constructor() {
    void this.estado.carregar();
  }

  protected tentarDeNovo(): void {
    if (!this.estado.carregando()) void this.estado.carregar(true);
  }
}
