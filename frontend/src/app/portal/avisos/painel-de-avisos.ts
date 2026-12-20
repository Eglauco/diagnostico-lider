import { afterNextRender, Component, DestroyRef, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { AvisosDoPortal } from './avisos-do-portal';
import { ItemDoAviso } from './item-do-aviso';

/** Quantos avisos o painel do sino mostra (o resto fica na página de avisos). */
const NO_PAINEL = 8;

/**
 * O painel do sino no computador: não é modal (o resto da página continua usável), fecha com Esc ou
 * clicando fora. Mostra os avisos mais recentes, o filtro "Não lidos", o "Marcar todos como lidos" e os
 * caminhos para a página de avisos e para as preferências. No celular, o sino abre a página direto.
 */
@Component({
  selector: 'app-painel-de-avisos',
  imports: [RouterLink, Icone, ItemDoAviso],
  template: `
    <div class="cabeca">
      <h2 id="painel-avisos-titulo" tabindex="-1" #titulo>Avisos</h2>
      @if (avisos.contagem().naoLidos) {
        <button type="button" class="texto-botao" (click)="todosLidos()">Marcar todos como lidos</button>
      }
    </div>
    <div class="filtros" role="group" aria-label="Quais avisos mostrar">
      <button type="button" [attr.aria-pressed]="avisos.filtro() === 'todos'" (click)="avisos.carregar('todos')">Todos</button>
      <button type="button" [attr.aria-pressed]="avisos.filtro() === 'naoLidos'" (click)="avisos.carregar('naoLidos')">
        Não lidos
        @if (avisos.contagem().naoLidos; as n) {
          <span class="n">{{ n > 99 ? '99+' : n }}</span>
        }
      </button>
    </div>

    @if (avisos.itens(); as lista) {
      @if (lista.length) {
        <ul class="lista">
          @for (a of lista.slice(0, noPainel); track a.id) {
            <li><app-item-do-aviso [aviso]="a" [agora]="agora()" compacto (saiu)="saiu($event)" /></li>
          }
        </ul>
        @if (lista.length > noPainel || avisos.mais()) {
          <a class="ver-mais" routerLink="/portal-lider/avisos">Ver os outros avisos</a>
        }
      } @else {
        <p class="vazio">
          {{
            avisos.filtro() === 'naoLidos'
              ? 'Você está em dia: nenhum aviso não lido.'
              : 'Nada por aqui ainda. Quando o seu certificado ficar pronto, um conteúdo for indicado para você ou estrear algo novo, aparece aqui.'
          }}
        </p>
      }
    } @else if (avisos.erro()) {
      <div class="vazio" role="alert">
        <p>Não deu para carregar os avisos. Confira a conexão.</p>
        <button type="button" class="texto-botao" (click)="avisos.carregar()">Tentar de novo</button>
      </div>
    } @else {
      <p class="vazio" role="status">Carregando os avisos…</p>
    }

    <div
      class="status"
      role="status"
      (focusin)="avisos.segurarMensagem()"
      (focusout)="avisos.soltarMensagem()"
      (mouseenter)="avisos.segurarMensagem()"
      (mouseleave)="avisos.soltarMensagem()"
    >
      @if (avisos.mensagem()) {
        <span class="status-texto">{{ avisos.mensagem() }}</span>
        @if (avisos.removido()) {
          <button type="button" class="texto-botao" #botaoDesfazer (click)="desfazer()">Desfazer</button>
        }
      }
    </div>

    <div class="pe">
      <a routerLink="/portal-lider/avisos">Ver todos os avisos</a>
      <a routerLink="/portal-lider/avisos/preferencias"><app-icone nome="ajustes" [tamanho]="18" />Preferências</a>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      max-height: min(78vh, 720px);
    }
    .cabeca {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 6px 8px 4px 18px;
    }
    h2 {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      outline: none;
    }
    .texto-botao {
      min-height: 44px;
      padding: 0 10px;
      border: 0;
      border-radius: 8px;
      background: none;
      color: #fff;
      font: 600 14px/1.2 var(--pl-fonte);
      text-decoration: underline;
      text-underline-offset: 3px;
      cursor: pointer;
    }
    .texto-botao:hover {
      background: rgba(255, 255, 255, 0.08);
    }
    .filtros {
      display: flex;
      gap: 8px;
      padding: 4px 18px 10px;
    }
    .filtros button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 40px;
      padding: 0 14px;
      border: 1px solid var(--pl-linha);
      border-radius: 999px;
      background: none;
      color: var(--pl-texto-2);
      font: 600 14px/1 var(--pl-fonte);
      cursor: pointer;
    }
    .filtros button[aria-pressed='true'] {
      border-color: #fff;
      background: #fff;
      color: #111214;
    }
    .n {
      min-width: 20px;
      padding: 3px 6px;
      border-radius: 999px;
      background: var(--pl-destaque);
      color: var(--pl-sobre-destaque);
      font-size: 11px;
      font-weight: 800;
      text-align: center;
    }
    .lista {
      flex: 1;
      min-height: 0;
      margin: 0;
      padding: 0 6px;
      overflow-y: auto;
      overscroll-behavior: contain;
      list-style: none;
    }
    .ver-mais {
      display: block;
      padding: 12px 18px;
      color: #fff;
      font-size: 14px;
      font-weight: 600;
    }
    .vazio {
      margin: 0;
      padding: 14px 18px 18px;
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.5;
    }
    .vazio p {
      margin: 0 0 6px;
    }
    .status:not(:empty) {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin: 6px 12px 0;
      padding: 4px 6px 4px 14px;
      border-radius: 10px;
      background: #2a2c30;
      font-size: 14px;
    }
    .pe {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-top: 6px;
      padding: 6px 10px 0;
      border-top: 1px solid var(--pl-linha);
    }
    .pe a {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 44px;
      padding: 0 8px;
      border-radius: 8px;
      color: #fff;
      font-size: 14px;
      font-weight: 600;
      text-decoration: none;
    }
    .pe a:hover {
      background: rgba(255, 255, 255, 0.08);
      text-decoration: underline;
    }
    a:focus-visible,
    button:focus-visible,
    h2:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class PainelDeAvisos {
  protected readonly avisos = inject(AvisosDoPortal);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly titulo = viewChild.required<ElementRef<HTMLElement>>('titulo');
  private readonly botaoDesfazer = viewChild<ElementRef<HTMLButtonElement>>('botaoDesfazer');

  protected readonly noPainel = NO_PAINEL;
  /** O "há 5 min" anda enquanto o painel está aberto. */
  protected readonly agora = signal(Date.now());

  constructor() {
    const fechar = this.avisos.abrir();
    const relogio = setInterval(() => this.agora.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => {
      fechar();
      clearInterval(relogio);
    });
  }

  /** O botão some (não sobra nada não lido): o foco vai para o título. */
  protected todosLidos(): void {
    this.avisos.todosLidos();
    this.focar(() => this.titulo().nativeElement);
  }

  /** O aviso voltou: o foco volta para ele. */
  protected desfazer(): void {
    const aviso = this.avisos.desfazer();
    this.focar(() => (aviso ? this.linkDo(aviso.id) : null) ?? this.titulo().nativeElement);
  }

  /** O aviso saiu da lista: o foco vai para o "Desfazer" (removido) ou para o título do painel. */
  protected saiu(como: 'removido' | 'adiado'): void {
    this.focar(() => (como === 'removido' ? this.botaoDesfazer()?.nativeElement : undefined) ?? this.titulo().nativeElement);
  }

  protected linkDo(id: number): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(`[data-aviso="${id}"] .principal`);
  }

  protected focar(alvo: () => HTMLElement | null | undefined): void {
    afterNextRender(() => alvo()?.focus(), { injector: this.injector });
  }
}
