import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { noMeioDaFrase } from '../catalogo';
import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { PontoPreso } from '../comunidade/ponto-preso';
import { SeloDoMentor } from '../comunidade/selo-do-mentor';
import { Icone } from '../icone';
import type { Alguem } from './tipos-das-mensagens';

const ACAO: Record<Alguem['situacao'], string> = {
  nova: 'Mandar mensagem',
  'pedido-enviado': 'Ver o seu pedido',
  'pedido-recebido': 'Ver o pedido',
  aceita: 'Abrir a conversa',
};

/**
 * Líderes para começar uma conversa: em cartões lado a lado (o convite, com espaço) ou em linhas (as listas e o
 * celular). O motivo diz por que aquela pessoa ("Respondeu a três líderes sobre este tema.").
 */
@Component({
  selector: 'app-pessoas-para-falar',
  imports: [RouterLink, AvatarDaComunidade, PontoPreso, SeloDoMentor, Icone],
  template: `
    <ul [class.cartoes]="cartoes()">
      @for (a of pessoas(); track a.pessoa.codigo) {
        <li>
          <a
            [routerLink]="['/portal-lider/mensagens', a.pessoa.codigo]"
            [queryParams]="tema() ? { tema: tema() } : {}"
          >
            <app-avatar-da-comunidade
              [nome]="a.pessoa.nome"
              [cor]="a.pessoa.cor"
              [foto]="a.pessoa.foto"
              [foco]="a.pessoa.foco"
              [tamanho]="48"
            />
            <span class="quem">
              <b>
                {{ a.pessoa.nome }}
                @if (a.pessoa.mentor) {
                  <app-selo-do-mentor />
                }
              </b>
              @if (a.pessoa.linha) {
                <span class="linha">{{ a.pessoa.linha | pontoPreso }}</span>
              }
            </span>
            @if (a.motivo || tema()) {
              <span class="motivo">{{
                a.motivo || 'Topa ajudar com ' + noMeioDaFrase(tema() ?? '')
              }}</span>
            }
            <span class="acao">{{ acao[a.situacao] }}</span>
            <app-icone class="ir" nome="seta-direita" [tamanho]="20" [espessura]="1.8" />
          </a>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
      container-type: inline-size;
    }
    ul {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    a {
      display: grid;
      grid-template: 'foto quem ir' auto 'foto motivo ir' auto / auto minmax(0, 1fr) auto;
      column-gap: 14px;
      align-items: center;
      min-height: 68px;
      margin: 0 -10px;
      padding: 10px;
      border-radius: 14px;
      color: #fff;
      text-decoration: none;
    }
    a:hover {
      background: rgba(255, 255, 255, 0.05);
    }
    a:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -2px;
    }
    app-avatar-da-comunidade {
      grid-area: foto;
    }
    .quem {
      display: grid;
      grid-area: quem;
      min-width: 0;
    }
    b {
      font-size: 16px;
      font-weight: 600;
      line-height: 1.3;
    }
    .linha {
      overflow: hidden;
      color: rgba(255, 255, 255, 0.64);
      font-size: 14px;
      line-height: 1.4;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .motivo {
      display: -webkit-box;
      grid-area: motivo;
      overflow: hidden;
      color: #7fe3a7;
      font-size: 14px;
      line-height: 1.4;
      text-wrap: pretty;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    .acao {
      display: none;
    }
    .ir {
      grid-area: ir;
      color: rgba(255, 255, 255, 0.5);
    }

    /* Com espaço, cartões: a foto e o nome, o motivo e a ação escrita. */
    @container (min-width: 560px) {
      .cartoes {
        grid-template-columns: repeat(auto-fill, minmax(232px, 1fr));
        gap: 12px;
      }
      .cartoes a {
        grid-template:
          'foto quem' auto
          'motivo motivo' 1fr
          'acao acao' auto / auto minmax(0, 1fr);
        gap: 12px;
        height: 100%;
        margin: 0;
        padding: 18px;
        border-radius: 18px;
        background: #1b1c1f;
        transition: background-color 150ms;
      }
      .cartoes a:hover {
        background: #222428;
      }
      .cartoes .linha {
        display: -webkit-box;
        white-space: normal;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
      }
      .cartoes .motivo {
        -webkit-line-clamp: 4;
        align-self: start;
        color: rgba(255, 255, 255, 0.8);
        font-size: 14.5px;
        line-height: 1.45;
      }
      .cartoes .acao {
        display: grid;
        grid-area: acao;
        place-items: center;
        min-height: 44px;
        margin-top: 4px;
        border-radius: 999px;
        background: rgba(47, 203, 107, 0.16);
        color: #8fe9b2;
        font-size: 15px;
        font-weight: 600;
      }
      .cartoes a:hover .acao {
        background: rgba(47, 203, 107, 0.26);
      }
      .cartoes .ir {
        display: none;
      }
    }
  `,
})
export class PessoasParaFalar {
  readonly pessoas = input.required<Alguem[]>();
  readonly cartoes = input(false);
  /** O assunto escolhido: vai junto no endereço e entra no pedido. */
  readonly tema = input<string | null>(null);

  protected readonly acao = ACAO;
  protected readonly noMeioDaFrase = noMeioDaFrase;
}
