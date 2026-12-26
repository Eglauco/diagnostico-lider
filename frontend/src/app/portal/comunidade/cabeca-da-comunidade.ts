import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { CampoDeBusca } from './campo-de-busca';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { JanelaDasRegras } from './janela-das-regras';

/**
 * O topo das páginas da Comunidade: o nome da comunidade, quantos líderes ela tem, quem lê o que se escreve aqui e,
 * embaixo, a linha que separa o topo do mural. Na roda de um conteúdo e nos resultados da busca, compacto (a volta para
 * a comunidade). À direita, a busca da comunidade (depois de aceitar as regras, na primeira visita). As regras ficam a um
 * toque, para rever quando quiser. A comunidade é uma só, de todos os líderes; a equipe do painel só lê.
 */
@Component({
  selector: 'app-cabeca-da-comunidade',
  imports: [RouterLink, Icone, CampoDeBusca, JanelaDasRegras],
  template: `
    @let c = estado.comunidade();
    @if (compacta()) {
      <!-- Na roda de um conteúdo, o nome da comunidade vira a volta para ela: o título da página é o da roda. -->
      <div class="linha">
        <a class="voltar" routerLink="/portal-lider/comunidade"
          ><app-icone nome="seta-esquerda" [tamanho]="20" />
          <span class="voltar-texto">{{ estado.pronta() ? c.titulo : 'Comunidade' }}</span></a
        >
        @if (estado.pronta() && !estado.boasVindas()) {
          <app-campo-de-busca
            class="busca"
            [campo]="buscaNoCampo()"
            [guardaTermo]="buscaNoCampo()"
          />
        }
      </div>
    } @else {
      <header class="topo">
        @if (estado.pronta()) {
          <div class="topo-texto">
            <h1>{{ c.titulo }}</h1>
            @if (numeros(); as n) {
              <p class="numeros">{{ n }}</p>
            }
            <p class="quem"><app-icone nome="cadeado" [tamanho]="16" /> {{ c.quemLe }}</p>
            @if (!estado.boasVindas()) {
              <button type="button" class="rever-regras" (click)="regras.set(true)">
                Regras da comunidade
              </button>
            }
          </div>
          @if (!estado.boasVindas()) {
            <app-campo-de-busca class="busca" [campo]="true" />
          }
        } @else {
          <!-- Abrindo: o lugar do nome e de quem lê, do mesmo tamanho, para nada pular quando chegar. -->
          <div class="topo-texto" role="status">
            <span class="sr-only">Abrindo a comunidade…</span>
            <span class="esqueleto titulo-esqueleto" aria-hidden="true"></span>
            <span class="esqueleto linha-esqueleto" aria-hidden="true"></span>
            <span class="esqueleto linha-esqueleto curta" aria-hidden="true"></span>
          </div>
        }
      </header>
      @if (regras()) {
        <app-janela-das-regras (fechou)="regras.set(false)" />
      }
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 4px var(--pl-margem) 0;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .esqueleto {
      display: block;
      border-radius: 8px;
      background: var(--pl-superficie);
    }
    .titulo-esqueleto {
      width: min(80%, 22rem);
      height: 36px;
    }
    .linha-esqueleto {
      width: min(60%, 16rem);
      height: 16px;
      margin-top: 12px;
    }
    .linha-esqueleto.curta {
      width: min(90%, 30rem);
      margin-top: 10px;
    }
    h1 {
      margin: 0;
      font-family: var(--pl-fonte-titulo);
      font-size: clamp(28px, 3vw, 40px);
      font-weight: 700;
      line-height: 1.1;
      letter-spacing: -0.015em;
      text-wrap: balance;
    }
    .numeros {
      margin: 8px 0 0;
      color: var(--pl-texto-2);
      font-size: 15px;
    }
    .quem {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      max-width: 44em;
      margin: 6px 0 0;
      color: var(--pl-texto-3);
      font-size: 13px;
      line-height: 1.45;
    }
    .quem app-icone {
      flex: none;
      margin-top: 1px;
    }
    .rever-regras {
      min-height: 48px;
      margin: 0 0 -12px;
      padding: 0;
      border: 0;
      background: none;
      color: #fff;
      font: 600 14px/1.2 var(--pl-fonte);
      text-decoration: underline;
      text-underline-offset: 4px;
      cursor: pointer;
    }
    .topo {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: start;
      column-gap: 12px;
      margin: 0 calc(var(--pl-margem) * -1);
      padding: 0 var(--pl-margem) 20px;
      border-bottom: 1px solid var(--pl-linha);
    }
    /* A volta para a comunidade e, à direita, a busca (na roda, o botão redondo); nos resultados, no celular, o campo
       desce para a linha de baixo. No mural, no celular, o campo fica embaixo do nome da comunidade, de ponta a ponta:
       um campo escrito "Buscar na comunidade" não se confunde com a lupa do portal, logo acima. */
    .linha {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px 12px;
      margin: -8px 0 8px;
    }
    .linha:has(.campo-sempre) {
      flex-wrap: wrap;
    }
    /* Um nome de comunidade comprido encolhe (com reticências) para a busca caber na mesma linha. */
    .linha .voltar {
      flex: 0 1 auto;
      min-width: 0;
      margin: 0 0 0 -10px;
    }
    .voltar-texto {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .linha app-campo-de-busca {
      flex: none;
    }
    .linha app-campo-de-busca.campo-sempre {
      flex: 1 1 100%;
      margin-top: 4px;
    }
    .topo .busca {
      grid-column: 1 / -1;
      margin-top: 16px;
    }
    @media (min-width: 64rem) {
      .topo {
        column-gap: 40px;
      }
      .busca {
        width: 22rem;
      }
      .topo .busca {
        grid-column: 2;
        grid-row: 1;
        margin-top: 2px;
      }
      .linha app-campo-de-busca.campo-sempre {
        flex: 0 1 30rem;
        margin-top: 0;
      }
    }
    @media (min-width: 90rem) {
      .busca {
        width: 24rem;
      }
    }
    @media (min-width: 90rem) {
      .topo {
        padding-bottom: 24px;
      }
    }
    .voltar {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 48px;
      margin: -8px 0 4px -10px;
      padding: 0 14px 0 8px;
      border-radius: 999px;
      color: var(--pl-texto-2);
      font-size: 15px;
      font-weight: 600;
      text-decoration: none;
    }
    .voltar:hover {
      background: rgba(255, 255, 255, 0.06);
      color: #fff;
    }
    button:focus-visible,
    .voltar:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class CabecaDaComunidade {
  /** Na roda de um conteúdo e nos resultados da busca: só a volta para a comunidade (e a busca). */
  readonly compacta = input(false);
  /** Nos resultados da busca: o campo com o termo também no celular (no resto, só o botão redondo). */
  readonly buscaNoCampo = input(false);
  protected readonly estado = inject(ComunidadeDoPortal);
  /** A janela das regras, aberta. */
  protected readonly regras = signal(false);

  /** "1.240 líderes · 412 ativos este mês" (cada número só a partir de 5; abaixo disso, ele não aparece). */
  protected readonly numeros = computed(() => {
    const { lideres, ativos } = this.estado.comunidade();
    return [
      lideres !== null ? `${numero(lideres)} ${lideres === 1 ? 'líder' : 'líderes'}` : '',
      ativos !== null ? `${numero(ativos)} ${ativos === 1 ? 'ativo' : 'ativos'} este mês` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  });
}
