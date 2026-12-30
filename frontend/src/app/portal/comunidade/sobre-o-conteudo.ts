import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { duracao, nomeEmPartes } from '../catalogo';
import { Icone } from '../icone';
import { CapaDoConteudo } from './capa-do-conteudo';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { contar, ConteudoLigado } from './dados-da-comunidade';

/**
 * "Sobre o conteúdo": o cartão compacto embaixo do texto de um post (no mural e na conversa), como o anexo de um post
 * no LinkedIn. A pergunta de quem escreveu é a protagonista; o conteúdo diz de que ela fala, com a miniatura da capa,
 * o nome e quantas conversas ele tem. O toque leva às conversas sobre o conteúdo; aberto lá, é só o cartão, sem a seta.
 */
@Component({
  selector: 'app-sobre-o-conteudo',
  imports: [NgTemplateOutlet, RouterLink, Icone, CapaDoConteudo],
  template: `
    @let c = conteudo();
    @if (link()) {
      <a
        class="sobre"
        routerLink="/portal-lider/comunidade"
        [queryParams]="{ conteudo: c.titulo.id }"
        [attr.aria-label]="'Sobre o conteúdo ' + c.titulo.nome + ': ver as conversas sobre ele'"
        (click)="abriu.emit()"
      >
        <ng-container [ngTemplateOutlet]="dentro" />
        <app-icone class="seta" nome="seta-direita" [tamanho]="20" />
      </a>
    } @else {
      <div class="sobre">
        <ng-container [ngTemplateOutlet]="dentro" />
      </div>
    }
    <ng-template #dentro>
      <app-capa-do-conteudo
        [titulo]="c.titulo"
        tamanhos="(min-width: 640px) 20vw, 30vw"
        [prioridade]="prioridade()"
      />
      <span class="texto">
        <span class="rotulo">Sobre o conteúdo</span>
        <span class="nome">{{ nomeEmPartes(c.titulo.nome)[0] }}</span>
        <span class="meta"
          >{{ duracao(c.titulo) }}
          @if (conversas(); as n) {
            · {{ n }}
          }
        </span>
      </span>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      margin-top: 14px;
    }
    .sobre {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 64px;
      padding: 8px 12px 8px 8px;
      border: 1px solid var(--pl-linha);
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.03);
      color: inherit;
      text-decoration: none;
      transition:
        background-color 0.2s ease,
        border-color 0.2s ease;
    }
    app-capa-do-conteudo {
      --capa-largura: 88px;
      border-radius: 8px;
    }
    .texto {
      display: grid;
      flex: 1;
      gap: 2px;
      min-width: 0;
    }
    .rotulo {
      overflow: hidden;
      color: var(--pl-texto-3);
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-overflow: ellipsis;
      text-transform: uppercase;
      white-space: nowrap;
    }
    .nome {
      display: -webkit-box;
      overflow: hidden;
      color: #fff;
      font-size: 15px;
      font-weight: 700;
      line-height: 1.25;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
    }
    .meta {
      overflow: hidden;
      color: var(--pl-texto-3);
      font-size: 13px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .seta {
      flex: none;
      color: var(--pl-texto-2);
      transition: transform 0.2s ease;
    }
    a.sobre:hover {
      border-color: rgba(255, 255, 255, 0.22);
      background: rgba(255, 255, 255, 0.07);
    }
    a.sobre:hover .seta {
      color: #fff;
      transform: translateX(3px);
    }
    a.sobre:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    @media (min-width: 40rem) {
      app-capa-do-conteudo {
        --capa-largura: 128px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .sobre,
      .seta {
        transition: none;
      }
    }
  `,
})
export class SobreOConteudo {
  readonly conteudo = input.required<ConteudoLigado>();
  /** Fora das conversas do conteúdo, o cartão leva até elas; lá dentro, só diz de que conteúdo a conversa fala. */
  readonly link = input(true);
  /** Nos primeiros posts do mural, a miniatura carrega antes. */
  readonly prioridade = input(false);
  /** Tocou para ir às conversas do conteúdo (a janela da conversa fecha sem voltar no histórico). */
  readonly abriu = output<void>();

  private readonly estado = inject(ComunidadeDoPortal);
  protected readonly duracao = duracao;
  protected readonly nomeEmPartes = nomeEmPartes;

  /** "3 conversas" (vazio enquanto as contagens do conteúdo chegam). */
  protected readonly conversas = computed(() => {
    const info = this.estado.infoDe(this.conteudo().titulo.id);
    return info ? contar(info.conversas, 'conversa', 'conversas') : '';
  });
}
