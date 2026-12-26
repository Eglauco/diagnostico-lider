import { Component, computed, effect, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { PontoPreso } from '../comunidade/ponto-preso';
import { SeloDoMentor } from '../comunidade/selo-do-mentor';
import { Icone } from '../icone';
import { AbrindoOuErro } from './abrindo-ou-erro';
import { MensagensDoPortal } from './mensagens-do-portal';
import { quandoNaLista } from './regras-das-mensagens';

/**
 * Pedidos de conversa: quem ainda não fala com você, com o começo do que escreveu. Abrir um deles não conta nada à
 * pessoa. Com um pedido só, a tela vai direto a ele.
 */
@Component({
  selector: 'app-pedidos-pagina',
  imports: [RouterLink, Icone, AvatarDaComunidade, PontoPreso, SeloDoMentor, AbrindoOuErro],
  template: `
    <header class="m-topo">
      <a
        class="m-icone m-volta"
        routerLink="/portal-lider/mensagens"
        aria-label="Voltar para as mensagens"
      >
        <app-icone nome="voltar" [tamanho]="24" [espessura]="1.8" />
      </a>
      <h2>Pedidos de conversa</h2>
    </header>
    <div class="rolagem">
      <div class="miolo">
        @if (pedidos().length) {
          <p class="abre">
            Abra para ler com calma. A pessoa só sabe que você leu se você aceitar.
          </p>
          <ul>
            @for (p of pedidos(); track p.codigo) {
              <li>
                <a [routerLink]="['/portal-lider/mensagens', p.codigo]">
                  <app-avatar-da-comunidade
                    [nome]="p.nome"
                    [cor]="p.pessoa?.cor ?? '#4a4d55'"
                    [foto]="p.pessoa?.foto ?? null"
                    [foco]="p.pessoa?.foco ?? null"
                    [tamanho]="52"
                  />
                  <span class="meio">
                    <span class="cima">
                      <b>{{ p.nome }}</b>
                      @if (p.pessoa?.mentor) {
                        <app-selo-do-mentor />
                      }
                      <span class="quando">{{ p.quando }}</span>
                    </span>
                    @if (p.pessoa?.linha; as l) {
                      <span class="linha">{{ l | pontoPreso }}</span>
                    }
                    @if (p.sobre; as s) {
                      <span class="sobre">
                        <app-icone nome="mensagem" [tamanho]="15" [espessura]="1.9" />
                        {{ s.tipo === 'tema' ? 'Sobre o seu tema: ' : 'Sobre a conversa do mural: '
                        }}{{ s.texto }}
                      </span>
                    }
                    @if (p.ultima; as u) {
                      <span class="texto">{{ u.resumo }}</span>
                    }
                  </span>
                </a>
              </li>
            }
          </ul>
        } @else if (mensagens.carregada()) {
          <div class="vazia">
            <h3>Nenhum pedido agora</h3>
            <p>
              Quando alguém que ainda não conversa com você mandar uma mensagem, ela aparece aqui.
            </p>
          </div>
        } @else {
          <app-abrindo-ou-erro abrindo="Abrindo os pedidos…" />
        }
      </div>
    </div>
  `,
  styleUrls: ['./mensagens-base.css', './tela-de-dentro.css'],
  styles: `
    .abre {
      margin: 0 0 12px;
      color: rgba(255, 255, 255, 0.7);
      font-size: 15.5px;
      line-height: 1.5;
    }
    ul {
      display: grid;
      gap: 10px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li a {
      display: flex;
      gap: 14px;
      padding: 16px;
      border-radius: 18px;
      background: #1b1c1f;
      color: #fff;
      text-decoration: none;
      transition: background-color 150ms;
    }
    li a:hover {
      background: #222428;
    }
    .meio {
      display: grid;
      flex: 1;
      min-width: 0;
      gap: 2px;
    }
    .cima {
      display: flex;
      align-items: center;
    }
    b {
      overflow: hidden;
      font-size: 16.5px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .quando {
      flex: none;
      margin-left: auto;
      padding-left: 10px;
      color: rgba(255, 255, 255, 0.58);
      font-size: 13px;
    }
    .linha {
      overflow: hidden;
      color: rgba(255, 255, 255, 0.64);
      font-size: 14px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sobre {
      margin-top: 8px;
      color: #8fe9b2;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.4;
    }
    .sobre app-icone {
      margin-right: 4px;
      vertical-align: -3px;
    }
    .texto {
      display: -webkit-box;
      margin-top: 4px;
      overflow: hidden;
      color: rgba(255, 255, 255, 0.88);
      font-size: 16px;
      line-height: 1.5;
      overflow-wrap: anywhere;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
    }
    .vazia h3 {
      margin: 0;
      font: 700 22px/1.2 var(--pl-fonte-titulo);
    }
    .vazia p {
      margin: 8px 0 0;
      color: rgba(255, 255, 255, 0.7);
      font-size: 16px;
      line-height: 1.5;
    }
  `,
})
export class PedidosPagina {
  protected readonly mensagens = inject(MensagensDoPortal);
  protected readonly pedidos = computed(() =>
    this.mensagens
      .pedidos()
      .map((p) => ({ ...p, quando: quandoNaLista(p.em, this.mensagens.agora()) })),
  );

  constructor() {
    const router = inject(Router);
    // Um pedido só: direto a ele (vale também para o link antigo de um aviso).
    let foi = false;
    effect(() => {
      const p = this.mensagens.pedidos();
      if (foi || !this.mensagens.carregada()) return;
      foi = true;
      if (p.length === 1)
        void router.navigate(['/portal-lider/mensagens', p[0].codigo], { replaceUrl: true });
    });
  }
}
