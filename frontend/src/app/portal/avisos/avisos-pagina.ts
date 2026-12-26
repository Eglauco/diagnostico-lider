import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { Aviso, AvisosDoPortal } from './avisos-do-portal';
import { ItemDoAviso } from './item-do-aviso';
import { Grupo, grupoDe } from './quando';

/**
 * A página de avisos (/portal-lider/avisos): todos os avisos, de hoje para trás, com o filtro "Não lidos",
 * o "Marcar todos como lidos" e os mais antigos sob demanda. No celular, o sino abre esta página (o voltar
 * do aparelho fecha); no computador, o "Ver todos os avisos" do painel.
 */
@Component({
  selector: 'app-avisos-pagina',
  imports: [RouterLink, Icone, ItemDoAviso],
  template: `
    <header class="cabeca">
      <div class="cabeca-linha">
        <h1 tabindex="-1" #titulo>Avisos</h1>
        <a class="j-link" routerLink="/portal-lider/avisos/preferencias"><app-icone nome="ajustes" [tamanho]="20" />Preferências</a>
      </div>
      <p>O que chegou para você e as novidades do portal. Cada aviso sai sozinho quando deixa de valer.</p>
    </header>

    <div class="barra">
      <div class="filtros" role="group" aria-label="Quais avisos mostrar">
        <button type="button" [attr.aria-pressed]="avisos.filtro() === 'todos'" (click)="avisos.carregar('todos')">Todos</button>
        <button type="button" [attr.aria-pressed]="avisos.filtro() === 'naoLidos'" (click)="avisos.carregar('naoLidos')">
          Não lidos
          @if (avisos.contagem().naoLidos; as n) {
            <span class="n">{{ n > 99 ? '99+' : n }}</span>
          }
        </button>
      </div>
      @if (avisos.contagem().naoLidos) {
        <button type="button" class="j-botao j-botao-cinza" (click)="todosLidos()">Marcar todos como lidos</button>
      }
    </div>

    @if (avisos.itens(); as lista) {
      @if (lista.length) {
        @for (g of grupos(); track g.nome) {
          <section class="grupo" [attr.aria-labelledby]="'grupo-' + $index">
            <h2 class="grupo-titulo" [id]="'grupo-' + $index">{{ g.nome }}</h2>
            <ul class="lista">
              @for (a of g.avisos; track a.id) {
                <li><app-item-do-aviso [aviso]="a" [agora]="agora()" (saiu)="saiu($event)" /></li>
              }
            </ul>
          </section>
        }
        @if (avisos.mais()) {
          <div class="mais">
            <button type="button" class="j-botao j-botao-cinza" [disabled]="avisos.carregando()" (click)="carregarMais()">
              {{ avisos.carregando() ? 'Carregando…' : 'Ver avisos mais antigos' }}
            </button>
          </div>
        }
      } @else {
        <div class="vazio">
          <span class="vazio-sino" aria-hidden="true"><app-icone nome="sino" [tamanho]="28" /></span>
          @if (avisos.filtro() === 'naoLidos') {
            <p class="j-titulo">Você está em dia</p>
            <p class="j-texto">Nenhum aviso não lido. Os que você já leu continuam em Todos.</p>
          } @else {
            <p class="j-titulo">Nada por aqui ainda</p>
            <p class="j-texto">
              Quando o seu certificado ficar pronto, um conteúdo for indicado para você ou estrear algo novo, o aviso aparece aqui
              e no sino.
            </p>
          }
        </div>
      }
    } @else if (avisos.erro()) {
      <div class="falha" role="alert">
        <p>Não deu para carregar os seus avisos agora. Confira a conexão e tente de novo.</p>
        <button type="button" class="j-botao j-botao-verde" (click)="avisos.carregar()">Tentar de novo</button>
      </div>
    } @else {
      <div class="lista-carregando" aria-busy="true">
        <p class="sr-only" role="status">Carregando os seus avisos</p>
        <div class="esqueleto" aria-hidden="true"></div>
        <div class="esqueleto" aria-hidden="true"></div>
        <div class="esqueleto" aria-hidden="true"></div>
      </div>
    }

    <div class="status" role="status">
      @if (avisos.mensagem()) {
        <div
          class="status-caixa"
          (focusin)="avisos.segurarMensagem()"
          (focusout)="avisos.soltarMensagem()"
          (mouseenter)="avisos.segurarMensagem()"
          (mouseleave)="avisos.soltarMensagem()"
        >
          <span>{{ avisos.mensagem() }}</span>
          @if (avisos.removido()) {
            <button type="button" #botaoDesfazer (click)="desfazer()">Desfazer</button>
          }
        </div>
      }
    </div>

    <p class="quem">
      <app-icone nome="cadeado" [tamanho]="16" />Seus avisos são só seus: nenhuma empresa vê o que chega para você aqui.
    </p>
  `,
  styleUrls: ['../jornada/jornada-base.css', '../jornada/pagina-de-detalhe.css'],
  styles: `
    :host {
      max-width: 880px;
    }
    .cabeca {
      padding-top: 12px;
    }
    .cabeca-linha {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 16px;
    }
    .cabeca h1 {
      outline: none;
    }
    .barra {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 0 var(--pl-margem) 12px;
    }
    .filtros {
      display: flex;
      gap: 8px;
    }
    .filtros button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 48px;
      padding: 0 18px;
      border: 1px solid var(--pl-linha);
      border-radius: 999px;
      background: none;
      color: var(--pl-texto-2);
      font: 600 15px/1 var(--pl-fonte);
      cursor: pointer;
    }
    .filtros button[aria-pressed='true'] {
      border-color: #fff;
      background: #fff;
      color: #111214;
    }
    .n {
      min-width: 22px;
      padding: 3px 7px;
      border-radius: 999px;
      background: var(--pl-destaque);
      color: var(--pl-sobre-destaque);
      font-size: 12px;
      font-weight: 800;
      text-align: center;
    }
    .grupo {
      margin: 12px var(--pl-margem) 0;
    }
    .grupo-titulo {
      margin: 0 0 4px;
      padding: 0 14px;
      color: var(--pl-texto-3);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }
    .lista {
      margin: 0;
      padding: 6px 0;
      border-radius: 20px;
      background: var(--pl-superficie);
      list-style: none;
    }
    .lista li + li {
      border-top: 1px solid rgba(255, 255, 255, 0.06);
    }
    .mais {
      display: flex;
      justify-content: center;
      margin: 20px var(--pl-margem) 0;
    }
    .vazio {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      margin: 8px var(--pl-margem) 0;
      padding: 24px 22px;
      border-radius: 20px;
      background: var(--pl-superficie);
    }
    .vazio-sino {
      display: grid;
      place-items: center;
      width: 52px;
      height: 52px;
      margin-bottom: 8px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.08);
      color: var(--pl-texto-2);
    }
    .lista-carregando {
      display: grid;
      gap: 12px;
      margin: 8px var(--pl-margem) 0;
    }
    .lista-carregando .esqueleto {
      height: 84px;
    }
    .status {
      position: fixed;
      right: 0;
      bottom: calc(16px + var(--pl-embaixo, 0px) + env(safe-area-inset-bottom));
      left: 0;
      z-index: 20;
      display: flex;
      justify-content: center;
      padding: 0 12px;
      pointer-events: none;
    }
    .status-caixa {
      display: flex;
      align-items: center;
      gap: 16px;
      max-width: 520px;
      padding: 6px 6px 6px 18px;
      border-radius: 14px;
      background: #f4f5f7;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
      color: #111214;
      font-size: 15px;
      line-height: 1.4;
      pointer-events: auto;
    }
    .status-caixa button {
      min-height: 48px;
      padding: 0 16px;
      border: 0;
      border-radius: 10px;
      background: #111214;
      color: #fff;
      font: 700 15px/1 var(--pl-fonte);
      cursor: pointer;
    }
    .status-caixa button:focus-visible {
      outline: 2px solid #111214;
      outline-offset: 2px;
    }
  `,
})
export class AvisosPagina {
  protected readonly avisos = inject(AvisosDoPortal);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly titulo = viewChild.required<ElementRef<HTMLElement>>('titulo');
  private readonly botaoDesfazer = viewChild<ElementRef<HTMLButtonElement>>('botaoDesfazer');
  /** Depois do "Ver avisos mais antigos", o foco vai para o primeiro que chegou (esta posição da lista). */
  private focarNaPosicao: number | null = null;

  /** O "há 5 min" anda enquanto a página está aberta. */
  protected readonly agora = signal(Date.now());

  /** Os avisos em grupos (hoje, ontem, nesta semana e antes), na ordem em que chegaram. */
  protected readonly grupos = computed(() => {
    const agora = this.agora();
    const grupos: { nome: Grupo; avisos: Aviso[] }[] = [];
    for (const a of this.avisos.itens() ?? []) {
      const nome = grupoDe(a.quando, agora);
      const ultimo = grupos.at(-1);
      if (ultimo?.nome === nome) ultimo.avisos.push(a);
      else grupos.push({ nome, avisos: [a] });
    }
    return grupos;
  });

  constructor() {
    const fechar = this.avisos.abrir();
    const relogio = setInterval(() => this.agora.set(Date.now()), 60_000);
    inject(DestroyRef).onDestroy(() => {
      fechar();
      clearInterval(relogio);
    });
    effect(() => {
      const itens = this.avisos.itens();
      if (this.avisos.carregando() || this.focarNaPosicao === null || !itens) return;
      const primeiro = itens[this.focarNaPosicao];
      this.focarNaPosicao = null;
      if (primeiro) this.focar(() => this.linkDo(primeiro.id));
    });
  }

  protected carregarMais(): void {
    this.focarNaPosicao = this.avisos.itens()?.length ?? null;
    this.avisos.carregarMais();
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

  /** O aviso saiu da lista: o foco vai para o "Desfazer" (removido) ou para o título da página. */
  protected saiu(como: 'removido' | 'adiado'): void {
    this.focar(() => (como === 'removido' ? this.botaoDesfazer()?.nativeElement : undefined) ?? this.titulo().nativeElement);
  }

  private linkDo(id: number): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(`[data-aviso="${id}"] .principal`);
  }

  private focar(alvo: () => HTMLElement | null | undefined): void {
    afterNextRender(() => alvo()?.focus(), { injector: this.injector });
  }
}
