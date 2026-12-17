import { Component, computed, input } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { Icone, NomeDoIcone } from '../../portal/icone';
import { Foto, restamPoucos } from '../../portal/loja/dados-da-loja';
import { MiniaturaDoItem } from '../../portal/loja/miniatura-do-item';
import { diaPorExtenso, SituacaoDoItem } from './itens-api';

/** O que a prévia mostra: o cadastro como está na tela (ainda sem salvar) e o estado do item. */
export interface DadosDaPrevia {
  nome: string;
  resumo: string;
  icone: NomeDoIcone;
  preco: number | null;
  fotos: Foto[];
  novo: boolean;
  situacao: SituacaoDoItem;
  /** Estoque zerado. */
  esgotado: boolean;
  abreEm: string | null;
  edicao: { total: number; restam: number; periodo: string } | null;
}

/**
 * O cartão do item como o líder vê no celular (o portal é escuro, cartao-do-item.ts): a miniatura e, no meio
 * da altura dela, o nome e o preço com o selo "Novo"; embaixo, a situação. O saldo de cada líder muda o texto
 * de baixo; aqui fica o caso de quem já pode trocar.
 */
@Component({
  selector: 'app-item-previa',
  imports: [Icone, MiniaturaDoItem],
  template: `
    @let d = dados();
    <div class="tela">
      <div class="cartao">
        <app-miniatura-do-item
          class="mini"
          [item]="{ icone: d.icone, fotos: d.fotos }"
          [tamanho]="72"
        />
        <span class="cabeca">
          <strong class="nome">{{ d.nome || 'Nome do item' }}</strong>
          <span class="linha-do-preco">
            <span class="preco"
              ><app-icone nome="credito" [tamanho]="17" />{{
                d.preco === null ? '—' : numero(d.preco)
              }}<span class="sr-only"> créditos</span></span
            >
            @if (d.novo) {
              <span class="novo">Novo</span>
            }
          </span>
        </span>
        <span class="estado">
          <span class="situacao" [class.pronto]="estado().pronto"
            ><app-icone [nome]="estado().icone" [tamanho]="16" />{{ estado().titulo }}</span
          >
          @if (estado().texto; as t) {
            <span class="texto">{{ t }}</span>
          }
          @if (restam(); as r) {
            <span class="restam"><app-icone nome="selo" [tamanho]="14" />{{ r }}</span>
          }
        </span>
      </div>
      <p class="resumo">{{ d.resumo }}</p>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .tela {
      padding: 14px;
      border-radius: 22px;
      background: #111214;
      color: #fff;
      font-family: var(--font-sans);
    }
    .cartao {
      display: grid;
      grid-template-columns: 72px minmax(0, 1fr);
      grid-template-areas:
        'mini cabeca'
        'estado estado';
      gap: 0 14px;
      padding: 14px;
      border-radius: 18px;
      background: #1b1c1f;
    }
    .mini {
      grid-area: mini;
    }
    .cabeca {
      display: flex;
      flex-direction: column;
      gap: 6px;
      grid-area: cabeca;
      align-self: center;
      min-width: 0;
    }
    .linha-do-preco {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 10px;
    }
    .novo {
      padding: 2px 7px;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.12);
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .nome {
      font-family: var(--font-display);
      font-size: 17px;
      font-weight: 600;
      line-height: 1.22;
      overflow-wrap: anywhere;
    }
    .preco {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      color: #ffd36b;
      font-family: var(--font-display);
      font-size: 17px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .preco app-icone {
      color: #ffc94d;
    }
    .estado {
      display: flex;
      flex-direction: column;
      gap: 7px;
      grid-area: estado;
      margin-top: 12px;
      padding-top: 12px;
      border-top: 1px solid rgb(255 255 255 / 0.08);
    }
    .situacao {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: rgb(255 255 255 / 0.74);
      font-size: 13px;
      font-weight: 700;
    }
    .situacao.pronto {
      color: #5ee08f;
    }
    .texto {
      color: rgb(255 255 255 / 0.74);
      font-size: 13.5px;
      line-height: 1.4;
    }
    .restam {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: #ffd36b;
      font-size: 13px;
      font-weight: 600;
    }
    .resumo {
      margin: 12px 4px 2px;
      color: rgb(255 255 255 / 0.74);
      font-size: 14px;
      line-height: 1.45;
    }
  `,
})
export class ItemPrevia {
  readonly dados = input.required<DadosDaPrevia>();
  protected readonly numero = numero;

  /** A situação como o portal escreve (para quem já tem o saldo). */
  protected readonly estado = computed<{
    titulo: string;
    texto: string | null;
    icone: NomeDoIcone;
    pronto: boolean;
  }>(() => {
    const d = this.dados();
    if (d.situacao === 'em-breve') {
      return {
        titulo: 'Em breve',
        texto: d.abreEm
          ? `Abre em ${diaPorExtenso(d.abreEm).replace(/ de \d{4}$/, '')}.`
          : 'Abre em breve.',
        icone: 'calendario',
        pronto: false,
      };
    }
    if (d.esgotado || d.edicao?.restam === 0) {
      return { titulo: 'Esgotado', texto: 'Chega mais em breve.', icone: 'alerta', pronto: false };
    }
    return { titulo: 'Dá para trocar', texto: null, icone: 'ok', pronto: true };
  });

  /** "Restam N" só quando é escassez de verdade, como no portal. */
  protected readonly restam = computed(() => {
    const e = this.dados().edicao;
    if (!e || !restamPoucos(e) || this.estado().titulo !== 'Dá para trocar') return null;
    return `Restam ${numero(e.restam)} dos ${numero(e.total)} ${e.periodo === 'ano' ? 'deste ano' : 'deste trimestre'}`;
  });
}
