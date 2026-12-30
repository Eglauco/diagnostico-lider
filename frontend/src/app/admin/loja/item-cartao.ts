import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { diaPorExtenso } from '../../portal/loja/encontros';
import { Icone } from '../../portal/icone';
import { MiniaturaDoItem, ParaMiniatura } from '../../portal/loja/miniatura-do-item';
import { entregaPorExtenso, ItemNaLista } from './itens-api';
import { ItemSituacao } from './item-situacao';

/** O que o cartão da lista recebe: o item e o que a lista já calculou. */
export interface ItemDaLista {
  item: ItemNaLista;
  miniatura: ParaMiniatura;
  esgotado: boolean;
}

/**
 * Um item na lista do painel: a imagem como o líder vê, a entrega, o nome, o preço, a situação
 * (com "Esgotado" à parte) e o movimento (pedidos, a próxima data de um encontro, "Avise-me", estoque ou edição). O cartão
 * inteiro abre o editor.
 */
@Component({
  selector: 'app-item-cartao',
  imports: [Icone, ItemSituacao, MiniaturaDoItem, RouterLink],
  template: `
    @let i = dados().item;
    <a [routerLink]="['/administrador/loja/itens', i.id]" class="cartao-item">
      <app-miniatura-do-item class="mini" [item]="dados().miniatura" [tamanho]="64" />
      <span class="topo">
        <span
          class="block truncate text-[12.5px] font-bold tracking-[0.06em] text-abeto-2 uppercase"
          >{{ entrega() }}</span
        >
        <span class="nome display mt-0.5 block text-[19px] leading-tight font-bold">{{
          i.nome
        }}</span>
        <span class="mt-1 inline-flex items-center gap-1.5 text-[15px] font-semibold tabular-nums">
          <app-icone nome="credito" [tamanho]="16" class="text-plato" />
          {{ numero(i.preco) }} {{ i.preco === 1 ? 'crédito' : 'créditos' }}
        </span>
      </span>
      <span class="base">
        <app-item-situacao
          [situacao]="i.situacao"
          [esgotado]="dados().esgotado && i.situacao !== 'arquivado'"
        />
        <span class="fatos">
          @for (f of fatos(); track f.texto) {
            <span [class.destaque]="f.destaque">{{ f.texto }}</span>
          }
        </span>
      </span>
    </a>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }
    .cartao-item {
      display: grid;
      grid-template-columns: 64px minmax(0, 1fr);
      grid-template-areas:
        'mini topo'
        'base base';
      gap: 14px;
      height: 100%;
      padding: 16px;
      border-radius: 22px;
      background: #fff;
      box-shadow: inset 0 0 0 1px rgb(210 221 216 / 0.7);
      transition:
        box-shadow 200ms,
        transform 200ms var(--ease-mola);
    }
    .cartao-item:hover {
      box-shadow:
        inset 0 0 0 1px var(--color-abeto-3),
        0 18px 40px -28px rgb(15 43 38 / 0.5);
    }
    .cartao-item:hover .nome {
      text-decoration: underline;
      text-decoration-thickness: 1px;
      text-underline-offset: 3px;
    }
    .cartao-item:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 3px;
    }
    .cartao-item:active {
      transform: scale(0.99);
    }
    .mini {
      grid-area: mini;
    }
    .topo {
      grid-area: topo;
      min-width: 0;
    }
    .base {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
      grid-area: base;
      align-self: end;
      padding-top: 12px;
      border-top: 1px solid var(--color-nevoa);
    }
    .fatos {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 12px;
      color: var(--color-abeto-2);
      font-size: 13.5px;
      line-height: 1.4;
    }
    .fatos .destaque {
      color: var(--color-abeto);
      font-weight: 600;
    }
  `,
})
export class ItemCartao {
  readonly dados = input.required<ItemDaLista>();
  protected readonly numero = numero;
  protected readonly entrega = computed(() => {
    const i = this.dados().item;
    return i.encontro ? 'Encontro ao vivo' : entregaPorExtenso(i.entrega);
  });

  /** O movimento do item, só o que tem algo a dizer (os pedidos sempre). */
  protected readonly fatos = computed(() => {
    const i = this.dados().item;
    const fatos: { texto: string; destaque: boolean }[] = [
      {
        texto:
          i.trocas === 0
            ? 'Nenhum pedido'
            : i.trocas === 1
              ? '1 pedido'
              : `${numero(i.trocas)} pedidos`,
        destaque: false,
      },
    ];
    if (i.encontro)
      fatos.push({
        texto: i.proximaData
          ? `Próxima data: ${diaPorExtenso(new Date(i.proximaData))}`
          : 'Sem data marcada',
        destaque: !i.proximaData,
      });
    if (i.abertos > 0)
      fatos.push({
        texto:
          i.abertos === 1 ? '1 em andamento' : `${numero(i.abertos)} em andamento`,
        destaque: true,
      });
    if (i.avisos > 0)
      fatos.push({
        texto: i.avisos === 1 ? '1 pediu “Avise-me”' : `${numero(i.avisos)} pediram “Avise-me”`,
        destaque: true,
      });
    if (i.estoque !== null)
      fatos.push({
        texto: i.estoque === 0 ? 'Estoque zerado' : `Estoque: ${numero(i.estoque)}`,
        destaque: i.estoque === 0,
      });
    if (i.edicaoTotal !== null) {
      const restam = i.edicaoRestam ?? i.edicaoTotal;
      fatos.push({
        texto:
          `Edição limitada: restam ${numero(restam)} de ${numero(i.edicaoTotal)} ${i.edicaoPeriodo ?? ''}`.trim(),
        destaque: restam === 0,
      });
    }
    return fatos;
  });
}
