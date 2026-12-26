import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AvatarDaComunidade } from '../comunidade/avatar-da-comunidade';
import { ParaOPerfil } from '../comunidade/para-o-perfil';
import { PontoPreso } from '../comunidade/ponto-preso';
import { SeloDoMentor } from '../comunidade/selo-do-mentor';
import { Icone } from '../icone';
import { EmComumDosDois } from './em-comum';
import { Impedimento } from './impedimento';
import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';
import { LIMITE_DO_PEDIDO } from './regras-das-mensagens';

/**
 * Falar com alguém pela primeira vez: um pedido curto, com o assunto escolhido entre os temas da pessoa. Ela decide se
 * aceita, e até lá não chega mais nada. O que foi escrito fica guardado neste aparelho.
 */
@Component({
  selector: 'app-escrever-pedido',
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
    @if (mesa.conversa(); as c) {
      <form class="meio" (submit)="enviar($event)" novalidate>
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

        @if (apagado(); as m) {
          <div class="apagado">
            <p>
              {{
                c.pessoa
                  ? mesa.nome() + ' apagou o pedido que mandou para você.'
                  : 'Quem mandou este pedido excluiu a conta.'
              }}
              Se ele incomodou você, ainda dá para denunciar.
            </p>
            <button
              type="button"
              class="m-texto m-perigo"
              (click)="mesa.janela.set({ qual: 'denunciar', marcada: m.seq })"
            >
              Denunciar
            </button>
          </div>
        }
        @if (!c.pessoa) {
          <!-- A conta saiu, e o aviso de cima já diz. -->
        } @else if (c.impedimento) {
          <app-impedimento />
        } @else {
          @if (post()) {
            <p class="veio">
              <app-icone nome="conversa" [tamanho]="18" [espessura]="1.8" />
              Sobre a conversa no mural
            </p>
          } @else if (c.temas.length) {
            <fieldset>
              <legend>Sobre o quê?</legend>
              <div class="temas">
                @for (t of c.temas; track t) {
                  <button type="button" [attr.aria-pressed]="assunto() === t" (click)="escolher(t)">
                    @if (assunto() === t) {
                      <app-icone nome="ok" [tamanho]="16" [espessura]="2.4" />
                    }
                    {{ t }}
                  </button>
                }
              </div>
            </fieldset>
          }
          <label for="pedido">A sua mensagem para {{ mesa.nome() }}</label>
          <div class="campo" [class.passou]="faltam() < 0">
            <textarea
              #campo
              id="pedido"
              rows="4"
              autocapitalize="sentences"
              placeholder="Conte o que você está vivendo e faça uma pergunta"
              aria-describedby="pedido-conta pedido-regra"
              [attr.aria-invalid]="faltam() < 0 || null"
              [value]="texto()"
              (input)="escreveu()"
            ></textarea>
            <p id="pedido-conta" class="conta">{{ texto().length }} de {{ limite }}</p>
          </div>
          <p id="pedido-regra" class="m-nota">
            <app-icone nome="acenar" [tamanho]="18" [espessura]="1.8" />
            <span
              >{{ mesa.nome() }} decide se aceita e responde quando puder. Links e telefone, só
              depois disso. Aqui a conversa é profissional: sem cantada e sem venda.</span
            >
          </p>
          @if (falha(); as f) {
            <p class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
          }
          <button
            type="submit"
            class="m-botao m-verde"
            [attr.aria-disabled]="!pronto() || enviando() || null"
          >
            @if (enviando()) {
              <span class="m-girando" aria-hidden="true"></span>
            }
            Enviar pedido
          </button>
        }
        <app-em-comum class="comum" [conversa]="c" />
      </form>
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
    .quem {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 24px;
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
      color: #fff;
      text-decoration: none;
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
    .apagado {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 4px 16px;
      margin-bottom: 24px;
      padding: 12px 10px 12px 18px;
      border-radius: 16px;
      background: #1b1c1f;
    }
    .apagado p {
      flex: 1 1 260px;
      margin: 0;
      color: rgba(255, 255, 255, 0.78);
      font-size: 14.5px;
      line-height: 1.45;
      text-wrap: pretty;
    }
    .apagado .m-texto {
      margin-left: -10px;
    }
    fieldset {
      min-width: 0;
      margin: 0 0 20px;
      padding: 0;
      border: 0;
    }
    legend,
    label {
      padding: 0;
      font: 600 15px/1.35 var(--pl-fonte);
    }
    .temas {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 10px;
    }
    .temas button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 44px;
      padding: 0 16px;
      border: 1px solid rgba(255, 255, 255, 0.24);
      border-radius: 999px;
      background: none;
      color: #fff;
      font: 600 15px/1.2 var(--pl-fonte);
      cursor: pointer;
      transition: background-color 150ms;
    }
    .temas button:hover {
      background: rgba(255, 255, 255, 0.08);
    }
    .temas [aria-pressed='true'] {
      border-color: transparent;
      background: rgba(47, 203, 107, 0.18);
      color: #8fe9b2;
    }
    .veio {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 18px;
      color: #8fe9b2;
      font-size: 14.5px;
      font-weight: 600;
    }
    .campo {
      margin-top: 10px;
      border-radius: 20px;
      background: #1f2125;
    }
    .campo:focus-within {
      box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.55);
    }
    .passou:focus-within,
    .passou {
      box-shadow: 0 0 0 1.5px #ff8a8a;
    }
    textarea {
      display: block;
      box-sizing: border-box;
      width: 100%;
      min-height: 128px;
      max-height: 40vh;
      padding: 16px 20px 4px;
      border: 0;
      background: none;
      color: #fff;
      font: 400 17px/1.5 var(--pl-fonte);
      outline: none;
      field-sizing: content;
      resize: none;
    }
    textarea:focus-visible {
      outline: none;
    }
    textarea::placeholder {
      color: rgba(255, 255, 255, 0.56);
    }
    .conta {
      margin: 0;
      padding: 0 18px 12px;
      color: rgba(255, 255, 255, 0.6);
      font-size: 13px;
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    .passou .conta {
      color: #ffb3b3;
      font-weight: 600;
    }
    .m-nota {
      margin: 14px 4px 0;
    }
    .m-botao {
      margin-top: 20px;
    }
    app-impedimento {
      padding: 20px;
      border-radius: 20px;
      background: #1b1c1f;
    }
    .comum {
      display: none;
      margin-top: 24px;
      padding-top: 18px;
      border-top: 1px solid rgba(255, 255, 255, 0.1);
    }
    .comum:not(:has(ul)) {
      border: 0;
    }
    @media (max-width: 1199px) {
      .comum {
        display: block;
      }
    }
    @media (max-width: 839px), (pointer: coarse) {
      .temas button {
        min-height: 48px;
      }
    }
    @container pedido (max-width: 480px) {
      .meio {
        justify-content: flex-start;
        padding: 16px 20px calc(24px + env(safe-area-inset-bottom));
      }
      .quem {
        gap: 14px;
        margin-bottom: 18px;
      }
      h2 {
        font-size: 22px;
      }
    }
  `,
})
export class EscreverPedido {
  /** O tema que a pessoa tocou no perfil. */
  readonly tema = input<string>();
  /** A conversa do mural de onde veio. */
  readonly post = input<string>();

  protected readonly mesa = inject(MesaDaConversa);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly router = inject(Router);
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');
  protected readonly limite = LIMITE_DO_PEDIDO;

  /** O pedido que a pessoa mandou, você leu e ela apagou: o texto fica guardado um tempo, só para uma denúncia. */
  protected readonly apagado = computed(
    () => this.mesa.conversa()?.mensagens.find((m) => !m.minha && m.guardada) ?? null,
  );
  /** Começa com o que ficou escrito neste aparelho, mesmo que o campo só apareça depois. */
  protected readonly texto = signal(this.mensagens.rascunhoDoPedido(this.mesa.codigo()));
  protected readonly assunto = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly faltam = computed(() => LIMITE_DO_PEDIDO - this.texto().length);
  protected readonly pronto = computed(() => !!this.texto().trim() && this.faltam() >= 0);

  constructor() {
    // O tema do endereço só vale se for mesmo um dos temas da pessoa.
    effect(() => {
      const tema = this.tema();
      untracked(() => {
        if (tema && this.mesa.conversa()?.temas.includes(tema)) this.assunto.set(tema);
      });
    });
    // No celular, o teclado não sobe sozinho: ele cobriria os assuntos.
    const comDedo = inject(DOCUMENT).defaultView!.matchMedia('(pointer: coarse)').matches;
    afterNextRender(() => {
      if (!comDedo && !this.apagado()) this.campo()?.nativeElement.focus({ preventScroll: true });
    });
  }

  protected escolher(tema: string): void {
    this.assunto.update((a) => (a === tema ? null : tema));
    this.campo()?.nativeElement.focus();
  }

  protected escreveu(): void {
    const texto = this.campo()?.nativeElement.value ?? '';
    this.texto.set(texto);
    this.falha.set(null);
    this.mensagens.guardarPedido(this.mesa.codigo(), texto);
  }

  protected async enviar(e: Event): Promise<void> {
    e.preventDefault();
    if (!this.pronto() || this.enviando()) return;
    this.enviando.set(true);
    this.falha.set(null);
    const post = this.post();
    const tema = this.assunto();
    const falha = await this.mensagens.mandar(this.mesa.codigo(), {
      tipo: 'texto',
      texto: this.texto().trim(),
      ...(post ? { post } : tema ? { tema } : {}),
    });
    this.enviando.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.mensagens.guardarPedido(this.mesa.codigo(), '');
    // O assunto já foi com o pedido: sai do endereço.
    if (this.tema() || post)
      void this.router.navigate([], {
        queryParams: { tema: null, post: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
  }
}
