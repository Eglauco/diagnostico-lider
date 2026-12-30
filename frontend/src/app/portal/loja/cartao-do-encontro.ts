import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone, NomeDoIcone } from '../icone';
import { creditos, fmt, ItemDaLoja } from './dados-da-loja';
import { faixa, vagasQueRestam } from './encontros';
import { FolhaDaData } from './folha-da-data';
import { ImagemDoItem } from './imagem-do-item';
import { ICONE_DA_SITUACAO, LojaDoPortal } from './loja-do-portal';
import { MiniaturaDoItem } from './miniatura-do-item';

/**
 * Um encontro ao vivo na vitrine: a foto com a folha do calendário no canto (é a próxima data), o nome, a hora, o que
 * é e o preço. Sem data aberta, ou com a turma cheia, o "Avise-me" fica no próprio cartão. O link do nome cobre o cartão
 * inteiro, e o botão fica por cima dele.
 */
@Component({
  selector: 'app-cartao-do-encontro',
  imports: [RouterLink, Icone, FolhaDaData, ImagemDoItem, MiniaturaDoItem],
  template: `
    @let it = item();
    <article class="cartao" [class.menor]="!data()">
      <div class="foto">
        @if (it.fotos[0]; as f) {
          <app-imagem-do-item [foto]="f" [recorte]="true" [tamanhos]="tamanhos()" />
        } @else {
          <app-miniatura-do-item [item]="it" [tamanho]="96" />
        }
        @if (data(); as d) {
          <app-folha-da-data class="folha" [data]="d.inicio" />
        }
      </div>
      <div class="texto">
        <h3 class="nome">
          <a [routerLink]="['/portal-lider/loja', it.id]">{{ it.nome }}</a>
        </h3>
        @if (data(); as d) {
          <p class="hora">
            <app-icone nome="relogio" [tamanho]="16" />
            <span>
              @if (d.rotulo) {
                <span class="sr-only">{{ d.rotulo }}, </span>
              }
              {{ d.faixa
              }}{{ d.outras ? ' · mais ' + d.outras + (d.outras === 1 ? ' data' : ' datas') : '' }}
            </span>
          </p>
        }
        <p class="resumo">{{ it.resumo }}</p>
        <div class="pe">
          <span class="preco"
            ><app-icone nome="credito" [tamanho]="17" />{{ fmt(it.preco)
            }}<span class="sr-only"> créditos</span></span
          >
          @if (selo(); as s) {
            <span class="situacao {{ s.tom }}"
              ><app-icone [nome]="s.icone" [tamanho]="16" />{{ s.texto }}</span
            >
          }
        </div>
        @if (podeAvisar()) {
          <button
            type="button"
            class="avisar"
            [class.ligado]="avisando()"
            [attr.aria-pressed]="avisando()"
            (click)="loja.avisar(it.id)"
          >
            <app-icone [nome]="avisando() ? 'ok' : 'sino'" [tamanho]="18" />
            {{ avisando() ? 'Vamos avisar você' : 'Avise-me'
            }}<span class="sr-only">: {{ it.nome }}</span>
          </button>
        }
      </div>
    </article>
  `,
  styleUrls: ['../jornada/jornada-base.css', './loja-base.css'],
  styles: `
    :host {
      height: 100%;
      padding: 0;
    }
    .cartao {
      position: relative;
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
      border-radius: 20px;
      background: var(--pl-superficie);
      transition:
        background-color 150ms,
        transform 200ms var(--pl-curva);
    }
    .foto {
      position: relative;
      display: grid;
      flex: none;
      place-items: center;
      aspect-ratio: 4 / 3;
      overflow: hidden;
      background: #18191c;
    }
    .foto app-imagem-do-item {
      width: 100%;
      height: 100%;
      transition: transform 600ms var(--pl-curva);
    }
    .folha {
      position: absolute;
      top: 12px;
      left: 12px;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
    }
    .texto {
      display: flex;
      flex: 1;
      flex-direction: column;
      padding: 16px 16px 18px;
    }
    .nome {
      margin: 0;
      font-family: var(--pl-fonte-titulo);
      font-size: 20px;
      font-weight: 600;
      line-height: 1.18;
      letter-spacing: -0.01em;
      text-wrap: balance;
    }
    .nome a {
      color: #fff;
      text-decoration: none;
    }
    .nome a::after {
      content: '';
      position: absolute;
      inset: 0;
      z-index: 1;
      border-radius: 20px;
    }
    .nome a:focus-visible {
      outline: none;
    }
    .nome a:focus-visible::after {
      outline: 2px solid #fff;
      outline-offset: -3px;
    }
    .hora {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      margin: 8px 0 0;
      font-size: 14.5px;
      font-weight: 600;
      line-height: 1.35;
    }
    .hora app-icone {
      flex: none;
      margin-top: 2px;
      color: var(--pl-texto-3);
    }
    .resumo {
      margin: 8px 0 0;
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.45;
      text-wrap: pretty;
    }
    .pe {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 14px;
      margin-top: auto;
      padding-top: 14px;
    }
    .preco {
      font-size: 18px;
    }
    .avisar {
      position: relative;
      z-index: 2;
      display: inline-flex;
      align-items: center;
      align-self: stretch;
      justify-content: center;
      gap: 8px;
      min-height: 48px;
      margin-top: 14px;
      padding: 0 18px;
      border: 0;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.1);
      color: #fff;
      font: 700 15px/1.2 var(--pl-fonte);
      cursor: pointer;
      transition: background-color 150ms;
    }
    .avisar:hover {
      background: rgba(255, 255, 255, 0.17);
    }
    .avisar.ligado {
      background: rgba(94, 224, 143, 0.12);
      color: var(--pronto);
    }
    .avisar:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .menor .nome {
      font-size: 18px;
    }
    @media (hover: hover) {
      .cartao:hover {
        background: #232428;
      }
      .cartao:hover .nome a {
        text-decoration: underline;
        text-decoration-thickness: 1px;
        text-underline-offset: 3px;
      }
    }
    @media (hover: hover) and (prefers-reduced-motion: no-preference) {
      .cartao:hover .foto app-imagem-do-item {
        transform: scale(1.035);
      }
    }
    @media (prefers-reduced-motion: no-preference) {
      .cartao:active:not(:has(button:active)) {
        transform: scale(0.99);
      }
    }
  `,
})
export class CartaoDoEncontro {
  readonly item = input.required<ItemDaLoja>();
  /** A largura do cartão na tela, para o navegador escolher a foto. */
  readonly tamanhos = input('(min-width: 37.5rem) 340px, 80vw');
  protected readonly loja = inject(LojaDoPortal);
  protected readonly fmt = fmt;

  /** A data que a folha mostra: a da sua vaga, a próxima com lugar ou a próxima que encheu. */
  protected readonly data = computed(() => {
    const it = this.item();
    if (it.minhaVaga) {
      const fim = new Date(it.minhaVaga.getTime() + (it.duracao ?? 120) * 60_000);
      return { inicio: it.minhaVaga, faixa: faixa(it.minhaVaga, fim), rotulo: '', outras: 0 };
    }
    const o = it.opcoes[0] ?? it.esgotadas[0];
    return o
      ? {
          inicio: o.inicio,
          faixa: faixa(o.inicio, o.fim),
          rotulo: o.rotulo,
          outras: Math.max(0, it.opcoes.length - 1),
        }
      : null;
  });

  /** O estado em ícone e texto. Sem data aberta, não há o que dizer: o "Avise-me" já diz. */
  protected readonly selo = computed<{ tom: string; icone: NomeDoIcone; texto: string } | null>(
    () => {
      const it = this.item();
      const e = this.loja.estado(it);
      if (it.minhaVaga) return { tom: 'trocar', icone: 'ok', texto: e.titulo };
      switch (e.situacao) {
        case 'trocar': {
          const poucas = vagasQueRestam(it.opcoes[0]);
          return poucas
            ? { tom: 'quase', icone: 'raio', texto: poucas }
            : { tom: 'trocar', icone: 'ok', texto: 'Dá para pedir' };
        }
        case 'quase':
        case 'adiante':
          return {
            tom: e.situacao,
            icone: ICONE_DA_SITUACAO[e.situacao],
            texto: `${e.faltam === 1 ? 'Falta' : 'Faltam'} ${creditos(e.faltam)}`,
          };
        case 'esgotado':
          return it.esgotadas.length
            ? { tom: 'esgotado', icone: 'pessoas', texto: e.titulo }
            : null;
        case 'consulta':
          return null;
        default:
          return { tom: e.situacao, icone: ICONE_DA_SITUACAO[e.situacao], texto: e.titulo };
      }
    },
  );

  protected readonly podeAvisar = computed(
    () => !this.item().opcoes.length && this.loja.podePedirAviso(this.item()),
  );
  protected readonly avisando = computed(() => this.loja.avisos().has(this.item().id));
}
