import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { fmt, ItemDaLoja, restamPoucos } from './dados-da-loja';
import { ICONE_DA_SITUACAO, LojaDoPortal } from './loja-do-portal';
import { MiniaturaDoItem } from './miniatura-do-item';

/**
 * Um item da vitrine. No celular, uma linha com a miniatura de 72 px e, ao lado, o nome e o preço no meio dela
 * (cabem mais itens na tela); a partir de 600 px, um cartão em pé com o preço no alto e o resumo. O selo "Novo"
 * acompanha o preço. O estado vem em texto e ícone, e a barra só aparece quando o item está ao seu alcance pelo
 * saldo.
 */
@Component({
  selector: 'app-cartao-do-item',
  imports: [RouterLink, Icone, MiniaturaDoItem],
  template: `
    @let e = estado();
    <a class="cartao" [routerLink]="['/portal-lider/store', item().id]" [class.e-meta]="eMeta()">
      <app-miniatura-do-item class="mini" [item]="item()" [tamanho]="72" />
      <span class="texto">
        <strong class="nome">{{ item().nome }}</strong>
        <span class="linha-do-preco">
          <span class="preco"><app-icone nome="credito" [tamanho]="17" />{{ fmt(item().preco) }}<span class="sr-only"> créditos</span></span>
          @if (item().novo) {
            <span class="novo">Novo</span>
          }
        </span>
      </span>
      <span class="resumo">{{ item().resumo }}</span>
      <span class="estado">
        @if (eMeta()) {
          <span class="selo-meta"><app-icone nome="alvo" [tamanho]="14" />Sua meta</span>
        }
        <span class="situacao {{ e.situacao }}"><app-icone [nome]="icone()" [tamanho]="16" />{{ e.titulo }}</span>
        @if (e.barra) {
          <span class="barra" aria-hidden="true"><span [style.width.%]="e.progresso * 100"></span></span>
        }
        @if (e.situacao !== 'trocar' && e.situacao !== 'consulta') {
          <span class="estado-texto">{{ e.texto }}</span>
        }
        @if (restam(); as ed) {
          <span class="restam"><app-icone nome="selo" [tamanho]="14" />Restam {{ ed.restam }} dos {{ ed.total }} {{ ed.periodo === 'por trimestre' ? 'deste trimestre' : 'deste ano' }}</span>
        }
      </span>
    </a>
  `,
  styleUrls: ['../jornada/jornada-base.css', './loja-base.css'],
  styles: `
    :host {
      padding: 0;
    }
    .cartao {
      display: grid;
      grid-template-columns: 72px minmax(0, 1fr);
      grid-template-areas:
        'mini texto'
        'estado estado';
      align-content: start;
      gap: 0 14px;
      height: 100%;
      padding: 14px;
      border-radius: 18px;
      background: var(--pl-superficie);
      color: #fff;
      text-decoration: none;
      transition:
        background-color 150ms,
        transform 200ms var(--pl-curva);
    }
    .cartao.e-meta {
      box-shadow: inset 0 0 0 1.5px rgba(255, 201, 77, 0.55);
    }
    @media (hover: hover) {
      .cartao:hover {
        background: #232428;
      }
      .cartao:hover .nome {
        text-decoration: underline;
        text-decoration-thickness: 1px;
        text-underline-offset: 3px;
      }
    }
    .mini {
      grid-area: mini;
    }
    /* No celular, o nome e o preço ficam no meio da altura da miniatura. */
    .texto {
      display: flex;
      flex-direction: column;
      gap: 6px;
      grid-area: texto;
      align-self: center;
      min-width: 0;
    }
    .linha-do-preco {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
      grid-area: preco;
    }
    .novo {
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .nome {
      grid-area: nome;
      font-family: var(--pl-fonte-titulo);
      font-size: 17px;
      font-weight: 600;
      line-height: 1.22;
      text-wrap: balance;
    }
    .resumo {
      display: none;
      grid-area: resumo;
    }
    .preco {
      font-size: 17px;
    }
    .estado {
      display: flex;
      flex-direction: column;
      gap: 7px;
      grid-area: estado;
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }
    .selo-meta {
      display: inline-flex;
      align-items: center;
      align-self: flex-start;
      gap: 5px;
      padding: 3px 9px 3px 7px;
      border-radius: 999px;
      background: var(--credito-fundo);
      color: var(--credito-texto);
      font-size: 12px;
      font-weight: 700;
    }
    .restam {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--credito-texto);
      font-size: 13px;
      font-weight: 600;
    }
    .estado-texto {
      color: var(--pl-texto-2);
      font-size: 13.5px;
      line-height: 1.4;
      text-wrap: pretty;
    }
    @media (min-width: 37.5rem) {
      .cartao {
        grid-template-columns: 56px minmax(0, 1fr);
        grid-template-rows: auto auto 1fr auto;
        grid-template-areas:
          'mini preco'
          'nome nome'
          'resumo resumo'
          'estado estado';
        padding: 18px;
      }
      .mini {
        width: 56px !important;
        height: 56px !important;
        margin-bottom: 14px;
      }
      /* O nome e o preço viram peças da grade: o preço no alto, à direita, com o "Novo" antes dele. */
      .texto {
        display: contents;
      }
      .linha-do-preco {
        flex-direction: row-reverse;
        align-self: start;
        justify-self: end;
        margin-top: 2px;
      }
      .preco {
        font-size: 19px;
      }
      .nome {
        font-size: 18px;
      }
      .resumo {
        display: block;
        margin-top: 6px;
        color: var(--pl-texto-2);
        font-size: 14px;
        line-height: 1.45;
        text-wrap: pretty;
      }
      .estado {
        margin-top: 16px;
      }
    }
    @media (prefers-reduced-motion: no-preference) {
      .cartao:active {
        transform: scale(0.985);
      }
    }
  `,
})
export class CartaoDoItem {
  readonly item = input.required<ItemDaLoja>();
  private readonly loja = inject(LojaDoPortal);
  protected readonly fmt = fmt;
  protected readonly estado = computed(() => this.loja.estado(this.item()));
  protected readonly icone = computed(() => ICONE_DA_SITUACAO[this.estado().situacao]);
  protected readonly eMeta = computed(() => this.loja.meta() === this.item().id);
  /** A tiragem limitada, só quando restam poucos e o item ainda está à venda. */
  protected readonly restam = computed(() => {
    const ed = this.item().edicao;
    const s = this.estado().situacao;
    return ed && restamPoucos(ed) && s !== 'esgotado' && s !== 'em-breve' ? ed : null;
  });
}
