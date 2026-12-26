import { booleanAttribute, Component, computed, DestroyRef, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { RostoDaEquipe } from './rosto-da-equipe';
import { CAMINHO, SuporteDoPortal } from './suporte-do-portal';

/**
 * O atendimento aberto acompanha a pessoa pelo portal: o lugar na fila, "Ana entrou na conversa", "Ana respondeu". Tocar volta para
 * a conversa. Onde ela está, o Suporte fica ligado (a linha, o som e o aviso do navegador). Onde há algo preso embaixo (as telas
 * de altura cheia, o vídeo, a avaliação, o campo de responder, o pedido da Loja), só aparece quando é a vez dela, e no alto: a
 * página abre espaço (--pl-no-alto), e ela não cobre nada. Com o atalho das Mensagens à vista, não aparece. O convite para
 * avaliar e o recado de quando a equipe está fechada têm como fechar.
 */
@Component({
  selector: 'app-barra-do-suporte',
  imports: [RouterLink, Icone, RostoDaEquipe],
  host: { '[class.no-alto]': 'soQuandoChama()' },
  template: `
    <p class="sr-only" role="status">{{ suporte.anuncio() }}</p>
    @if (mostra(); as b) {
      <div class="pilula" [class.chama]="b.tom === 'chama'" animate.enter="entra">
        <a [routerLink]="[caminho, suporte.atual()?.id()]">
          <app-rosto-da-equipe
            [nome]="quem()?.nome ?? null"
            [foto]="quem()?.foto ?? null"
            [tamanho]="32"
          />
          <span class="texto"><span class="sr-only">Suporte: </span>{{ b.texto }}</span>
          @if (!suporte.daParaFechar() && suporte.novas(); as n) {
            <span class="numero" aria-hidden="true">{{ n > 9 ? '9+' : n }}</span>
          }
          @if (!suporte.daParaFechar()) {
            <app-icone nome="seta-direita" [tamanho]="18" [espessura]="2.2" />
          }
        </a>
        @if (suporte.daParaFechar()) {
          <button type="button" aria-label="Fechar este aviso" (click)="suporte.dispensar()">
            <app-icone nome="fechar" [tamanho]="19" [espessura]="2.2" />
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host {
      position: fixed;
      right: 12px;
      bottom: calc(16px + env(safe-area-inset-bottom));
      left: 12px;
      z-index: 44;
      display: flex;
      justify-content: center;
      pointer-events: none;
    }
    :host(.no-alto) {
      top: calc(var(--pl-topo, 70px) + 6px + env(safe-area-inset-top));
      bottom: auto;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .pilula {
      display: flex;
      box-sizing: border-box;
      max-width: 100%;
      min-height: 52px;
      border-radius: 999px;
      background: #2b2e33;
      color: #fff;
      font: 600 15px/1.25 var(--pl-fonte, var(--font-sans));
      box-shadow:
        0 0 0 1px rgba(255, 255, 255, 0.08),
        0 14px 36px rgba(0, 0, 0, 0.55);
      pointer-events: auto;
      transition: background-color 180ms;
    }
    .pilula:hover {
      background: #373b41;
    }
    a {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      padding: 8px 14px 8px 10px;
      border-radius: inherit;
      color: inherit;
      text-decoration: none;
    }
    button {
      display: grid;
      flex: none;
      place-items: center;
      width: 50px;
      margin-left: -10px;
      padding: 0;
      border: 0;
      border-radius: inherit;
      background: none;
      color: inherit;
      cursor: pointer;
    }
    :is(a, button):focus-visible {
      outline: 2px solid #fff;
      outline-offset: 3px;
    }
    /* A vez é da pessoa. */
    .chama {
      background: var(--pl-destaque, #2fcb6b);
      color: var(--pl-sobre-destaque, #07101f);
    }
    .chama:hover {
      background: #4bdb82;
    }
    .texto {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .numero {
      display: grid;
      flex: none;
      place-items: center;
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      box-sizing: border-box;
      border-radius: 999px;
      background: #07101f;
      color: #fff;
      font-size: 12px;
      font-weight: 800;
    }
    app-icone {
      flex: none;
      opacity: 0.8;
    }
    .entra {
      animation: barra-entra 320ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
    :host(.no-alto) .entra {
      animation-name: barra-desce;
    }
    @keyframes barra-entra {
      from {
        opacity: 0;
        transform: translateY(18px);
      }
    }
    @keyframes barra-desce {
      from {
        opacity: 0;
        transform: translateY(-18px);
      }
    }
  `,
})
export class BarraDoSuporte {
  protected readonly suporte = inject(SuporteDoPortal);
  protected readonly caminho = CAMINHO;

  readonly soQuandoChama = input(false, { transform: booleanAttribute });

  protected readonly mostra = computed(() =>
    this.suporte.chamando() || !this.soQuandoChama() ? this.suporte.barraFlutuando() : null,
  );
  protected readonly quem = computed(() => this.suporte.atual()?.estado()?.atendente ?? null);

  constructor() {
    inject(DestroyRef).onDestroy(this.suporte.ligar());
  }
}
