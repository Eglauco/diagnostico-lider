import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { ParaOPerfil } from '../comunidade/para-o-perfil';
import { PontoPreso } from '../comunidade/ponto-preso';
import { SeloDoMentor } from '../comunidade/selo-do-mentor';
import { Icone } from '../icone';
import { EmComumDosDois } from './em-comum';
import { Impedimento } from './impedimento';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';

/**
 * Um pedido de conversa: quem é, sobre o que quer falar e o que escreveu, com a decisão embaixo. Recusar não avisa a
 * outra pessoa. Quem tem mais de um passa de um para o outro sem voltar à lista.
 */
@Component({
  selector: 'app-pedido-recebido',
  imports: [
    RouterLink,
    ParaOPerfil,
    AvatarDaComunidade,
    PontoPreso,
    SeloDoMentor,
    Icone,
    EmComumDosDois,
    Impedimento,
  ],
  template: `
    @if (conversa(); as c) {
      <div class="meio">
        @if (fila(); as f) {
          <nav aria-label="Os seus pedidos de conversa">
            <a
              class="m-icone"
              aria-label="Pedido anterior"
              [routerLink]="['/portal-lider/mensagens', f.antes]"
              replaceUrl
            >
              <app-icone nome="seta-esquerda" [tamanho]="20" [espessura]="1.8" />
            </a>
            <span>{{ f.este }} de {{ f.total }}</span>
            <a
              class="m-icone"
              aria-label="Próximo pedido"
              [routerLink]="['/portal-lider/mensagens', f.depois]"
              replaceUrl
            >
              <app-icone nome="seta-direita" [tamanho]="20" [espessura]="1.8" />
            </a>
          </nav>
        }
        <div class="quem">
          <app-avatar-da-comunidade
            [nome]="c.nome"
            [cor]="c.pessoa?.cor ?? '#4a4d55'"
            [foto]="c.pessoa?.foto ?? null"
            [foco]="c.pessoa?.foco ?? null"
            [tamanho]="72"
          />
          <div>
            <h2>
              @if (c.recebe && c.pessoa; as p) {
                <a [routerLink]="p | paraOPerfil">{{ c.nome }}</a>
              } @else {
                {{ c.nome }}
              }
              @if (c.pessoa?.mentor) {
                <app-selo-do-mentor />
              }
            </h2>
            @if (c.pessoa?.linha; as l) {
              <p>{{ l | pontoPreso }}</p>
            }
          </div>
        </div>
        <div class="cartao">
          @if (c.sobre; as s) {
            @if (s.tipo === 'post' && s.post) {
              <a class="sobre" [routerLink]="['/portal-lider/comunidade/conversa', s.post]">
                <app-icone nome="conversa" [tamanho]="18" [espessura]="1.8" />
                <span>Sobre a conversa no mural: {{ s.texto }}</span>
              </a>
            } @else {
              <p class="sobre">
                <app-icone nome="conversa" [tamanho]="18" [espessura]="1.8" />
                <span>Sobre o seu tema: {{ s.texto }}</span>
              </p>
            }
          }
          <!-- prettier-ignore -->
          <p class="texto">{{ texto() }}</p>
        </div>
        <p class="m-nota">
          <app-icone nome="cadeado" [tamanho]="18" [espessura]="1.8" />
          <span
            >Se você recusar, não avisamos {{ mesa.nome() }}. Outra mensagem só chega se você
            aceitar.</span
          >
        </p>
        @if (falha(); as f) {
          <p class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
        }
        @if (c.impedimento) {
          <app-impedimento />
        }
        <div class="botoes">
          @if (!c.impedimento) {
            <button
              #aceite
              type="button"
              class="m-botao m-claro aceitar"
              [attr.aria-disabled]="fazendo() || null"
              (click)="aceitar()"
            >
              @if (fazendo() === 'aceitar') {
                <span class="m-girando" aria-hidden="true"></span>
              }
              Aceitar e responder
            </button>
          }
          <button
            type="button"
            class="m-botao m-cinza"
            [attr.aria-disabled]="fazendo() || null"
            (click)="recusar()"
          >
            Recusar
          </button>
        </div>
        <div class="firmes">
          <button
            type="button"
            class="m-texto m-perigo"
            (click)="mesa.janela.set({ qual: 'bloquear' })"
          >
            Bloquear
          </button>
          <button type="button" class="m-texto m-perigo" (click)="denunciar()">Denunciar</button>
        </div>
        <app-em-comum class="comum" [conversa]="c" />
      </div>
    }
  `,
  styleUrls: ['./mensagens-base.css'],
  styles: `
    :host {
      display: block;
      overflow-y: auto;
      overscroll-behavior: contain;
      container: pedido / inline-size;
    }
    .meio {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      justify-content: center;
      width: min(568px, 100%);
      min-height: 100%;
      margin: 0 auto;
      padding: 24px;
    }
    nav {
      display: flex;
      align-items: center;
      align-self: center;
      gap: 6px;
      margin-bottom: 20px;
      color: rgba(255, 255, 255, 0.72);
      font: 600 14px/1 var(--pl-fonte);
    }
    .quem {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    h2 {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      margin: 0;
      overflow-wrap: anywhere;
      font: 700 25px/1.2 var(--pl-fonte-titulo);
      letter-spacing: -0.01em;
    }
    h2 a {
      position: relative;
      color: #fff;
      text-decoration: none;
    }
    h2 a::after {
      position: absolute;
      inset: -10px -8px;
      content: '';
    }
    h2 a:hover {
      text-decoration: underline;
      text-underline-offset: 4px;
    }
    .quem p {
      margin: 3px 0 0;
      color: rgba(255, 255, 255, 0.72);
      font-size: 15.5px;
      line-height: 1.45;
    }
    .cartao {
      margin-top: 22px;
      padding: 20px 22px;
      border-radius: 20px;
      background: #1b1c1f;
    }
    .sobre {
      display: flex;
      gap: 8px;
      margin: 0 0 10px;
      color: #8fe9b2;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.4;
      text-decoration: none;
    }
    a.sobre:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .sobre app-icone {
      flex: none;
      margin-top: 1px;
    }
    .texto {
      margin: 0;
      font-size: 18px;
      line-height: 1.55;
      overflow-wrap: anywhere;
      white-space: pre-wrap;
    }
    .m-nota {
      margin: 14px 4px 0;
    }
    app-impedimento {
      margin-top: 20px;
      padding: 0;
    }
    .botoes {
      display: flex;
      gap: 10px;
      margin-top: 24px;
    }
    .botoes .m-botao {
      flex: 1;
      padding: 0 16px;
    }
    .botoes .aceitar {
      flex: 1.4;
    }
    .firmes {
      display: flex;
      justify-content: center;
      gap: 8px;
      margin-top: 8px;
    }
    .comum {
      display: none;
      margin-top: 12px;
      padding-top: 18px;
      border-top: 1px solid rgba(255, 255, 255, 0.1);
    }
    .comum:not(:has(ul)) {
      border: 0;
    }
    /* Sem a coluna ao lado, o que há em comum fica aqui mesmo. */
    @media (max-width: 1199px) {
      .comum {
        display: block;
      }
    }
    @container pedido (max-width: 480px) {
      .meio {
        justify-content: flex-start;
        padding: 20px 20px calc(24px + env(safe-area-inset-bottom));
      }
      .cartao {
        margin-top: 18px;
        padding: 16px 18px;
      }
      .texto {
        font-size: 17px;
        line-height: 1.5;
      }
      h2 {
        font-size: 23px;
      }
    }
  `,
})
export class PedidoRecebido {
  /** Recusou (ou bloqueou): a tela segue para o próximo ou volta para a lista. */
  readonly recusou = output<void>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  protected readonly conversa = this.mesa.conversa;
  protected readonly fazendo = signal<'aceitar' | 'recusar' | null>(null);
  protected readonly falha = signal<string | null>(null);
  private readonly aceite = viewChild<ElementRef<HTMLButtonElement>>('aceite');

  private readonly pedido = computed(
    () => this.conversa()?.mensagens.find((m) => !m.minha) ?? null,
  );
  protected readonly texto = computed(() => this.pedido()?.texto ?? '');
  /** Com mais de um pedido, onde este está na fila. */
  protected readonly fila = computed(() => {
    const todos = this.mensagens.pedidos().map((p) => p.codigo);
    const i = todos.indexOf(this.mesa.codigo());
    if (i < 0 || todos.length < 2) return null;
    return {
      este: i + 1,
      total: todos.length,
      antes: todos[(i - 1 + todos.length) % todos.length],
      depois: todos[(i + 1) % todos.length],
    };
  });

  constructor() {
    // Viu o pedido: ele sai do número do ícone, e quem pediu não fica sabendo.
    effect(() => {
      const c = this.conversa();
      const ultima = c?.situacao === 'pedido-recebido' ? c.mensagens.at(-1)?.seq : undefined;
      if (c && ultima && this.mensagens.emFoco())
        untracked(() => void this.mensagens.ler(c.codigo, ultima));
    });
    // Ligou as mensagens aqui mesmo: o foco vai para o botão que tomou o lugar.
    effect(() => {
      const botao = this.aceite()?.nativeElement;
      if (this.mesa.foco() && botao) untracked(() => botao.focus());
    });
  }

  protected async aceitar(): Promise<void> {
    if (this.fazendo()) return;
    this.fazendo.set('aceitar');
    this.falha.set(null);
    const falha = await this.mensagens.aceitar(this.mesa.codigo());
    this.fazendo.set(null);
    if (falha) this.falha.set(falha);
    else this.mesa.escrever();
  }

  protected async recusar(): Promise<void> {
    if (this.fazendo()) return;
    const nome = this.mesa.nome();
    this.fazendo.set('recusar');
    this.falha.set(null);
    const falha = await this.mensagens.recusar(this.mesa.codigo());
    this.fazendo.set(null);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.mensagens.dizer(`Pedido recusado. Não avisamos ${nome}.`);
    this.recusou.emit();
  }

  protected denunciar(): void {
    this.mesa.janela.set({ qual: 'denunciar', marcada: this.pedido()?.seq ?? null });
  }
}
