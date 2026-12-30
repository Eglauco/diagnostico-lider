import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  booleanAttribute,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone, NomeDoIcone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { PortalEstado } from '../portal-estado';
import { Adiamento, Aviso, AvisosDoPortal, TipoDeAviso } from './avisos-do-portal';
import { dataCompleta, haQuanto } from './quando';

const ICONES: Record<TipoDeAviso, NomeDoIcone> = {
  CERTIFICADO: 'selo',
  INDICACAO: 'bandeira',
  ESTREIA: 'play',
  REVISAO: 'de-novo',
  CHECK_IN: 'calendario',
  MEDIR: 'curva',
  SEMANA: 'calendario',
  NOVIDADE: 'mais',
  NOVO_MODULO: 'aulas',
  EM_BREVE: 'sino',
  LOJA: 'sacola',
  COMUNIDADE: 'conversa',
  MENTOR: 'conversa',
  COMBINADO: 'combinado',
  PLANO: 'cartao',
};

/** Os avisos de conteúdo mostram a capa; os da pessoa (certificado, revisão, semana…), um ícone. */
const COM_CAPA = new Set<TipoDeAviso>([
  'INDICACAO',
  'ESTREIA',
  'NOVIDADE',
  'NOVO_MODULO',
  'EM_BREVE',
]);

/**
 * Um aviso do sino: tocar abre o que ele avisa (e marca como lido); os três pontos mostram o resto
 * (marcar como lido ou não, lembrar depois, o lembrete da estreia e remover). Não lido aparece em
 * negrito, com a bolinha e o "Não lido" para o leitor de tela: nunca só pela cor.
 */
@Component({
  selector: 'app-item-do-aviso',
  imports: [NgOptimizedImage, RouterLink, Icone, FocoDaFoto],
  host: { '[class.compacto]': 'compacto()', '[attr.data-aviso]': 'aviso().id' },
  template: `
    @let a = aviso();
    <div class="aviso" [class.nao-lido]="!a.lido">
      <a
        class="principal"
        [routerLink]="destino()"
        [queryParams]="a.link ? null : { t: a.conteudo }"
        [queryParamsHandling]="a.link ? null : 'merge'"
        [state]="a.link ? undefined : manter"
        (click)="abriu()"
      >
        <!-- A mesma moldura 16:9 para todos: a capa do conteúdo ou o ícone do aviso (o texto fica alinhado). -->
        <span class="midia" [class.seu]="!capa() && a.paraVoce" aria-hidden="true">
          @if (capa(); as f) {
            <img
              [ngSrc]="f + '?ar=16:9'"
              [focoDe]="f"
              fill
              sizes="(min-width: 1024px) 10vw, (min-width: 600px) 16vw, 25vw"
              alt=""
            />
          } @else {
            <app-icone [nome]="icone()" [tamanho]="24" />
          }
        </span>
        <span class="textos">
          <span class="titulo">
            @if (!a.lido) {
              <span class="sr-only">Não lido: </span>
            }
            {{ a.titulo }}
          </span>
          @if (a.texto) {
            <span class="texto">{{ a.texto }}</span>
          }
          <span class="rodape">
            @if (a.novo && !a.lido) {
              <span class="etiqueta">Novo</span>
            }
            <time [attr.datetime]="a.quando" [attr.title]="completa()">{{ quando() }}</time>
          </span>
        </span>
        @if (!a.lido) {
          <span class="bolinha" aria-hidden="true"></span>
        }
      </a>
      <button
        #botaoMais
        type="button"
        class="mais"
        [attr.aria-expanded]="aberto()"
        [attr.aria-controls]="uid"
        [attr.aria-label]="'Mais ações: ' + a.titulo"
        (click)="aberto.set(!aberto())"
      >
        <app-icone nome="reticencias" [tamanho]="20" />
      </button>
    </div>
    @if (aberto()) {
      <div class="acoes" [id]="uid" role="group" [attr.aria-label]="'Ações: ' + a.titulo">
        <button type="button" (click)="marcar()">
          {{ a.lido ? 'Marcar como não lido' : 'Marcar como lido' }}
        </button>
        @if (a.adiavel) {
          <button type="button" (click)="adiar('AMANHA')">Lembrar amanhã</button>
          <button type="button" (click)="adiar('SEGUNDA')">Lembrar na segunda</button>
        }
        @if (a.tipo === 'EM_BREVE' && a.conteudo) {
          <button type="button" [attr.aria-pressed]="lembrando()" (click)="lembrar()">
            {{ lembrando() ? 'Lembrete da estreia ativo' : 'Lembrar-me da estreia' }}
          </button>
        }
        <button type="button" (click)="remover()">Remover</button>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      /* A largura da moldura da capa ou do ícone (16:9); o texto e as ações começam depois dela. */
      --midia: 128px;
    }
    :host(.compacto) {
      --midia: 96px;
    }
    .aviso {
      position: relative;
      display: flex;
      align-items: flex-start;
      border-radius: 14px;
      transition: background-color 150ms;
    }
    .aviso:hover {
      background: rgba(255, 255, 255, 0.06);
    }
    .principal {
      display: flex;
      flex: 1;
      align-items: flex-start;
      gap: 14px;
      min-width: 0;
      min-height: 48px;
      padding: 12px 4px 12px 14px;
      border-radius: 14px;
      color: #fff;
      text-decoration: none;
    }
    .midia {
      position: relative;
      display: grid;
      place-items: center;
      flex: none;
      width: var(--midia);
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.07);
      color: var(--pl-texto-2);
    }
    .midia img {
      object-fit: cover;
    }
    .midia.seu {
      background: rgba(47, 203, 107, 0.14);
      color: var(--pl-destaque);
    }
    .textos {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }
    .titulo {
      color: var(--pl-texto-2);
      font-size: 15px;
      font-weight: 500;
      line-height: 1.35;
      overflow-wrap: anywhere;
    }
    .nao-lido .titulo {
      color: #fff;
      font-weight: 700;
    }
    .texto {
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.45;
      overflow-wrap: anywhere;
    }
    :host(.compacto) .texto {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    .rodape {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 2px;
      color: var(--pl-texto-3);
      font-size: 12px;
    }
    .etiqueta {
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--pl-destaque);
      color: var(--pl-sobre-destaque);
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    .bolinha {
      flex: none;
      width: 10px;
      height: 10px;
      margin-top: 6px;
      border-radius: 50%;
      background: var(--pl-destaque);
    }
    .mais {
      display: grid;
      place-items: center;
      flex: none;
      width: 48px;
      height: 48px;
      margin: 4px 2px 0 0;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--pl-texto-2);
      cursor: pointer;
    }
    .mais:hover,
    .mais[aria-expanded='true'] {
      background: rgba(255, 255, 255, 0.1);
      color: #fff;
    }
    .acoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding: 2px 14px 14px calc(var(--midia) + 28px);
    }
    :host(.compacto) .acoes {
      padding-left: 14px;
    }
    .acoes button {
      min-height: 48px;
      padding: 0 16px;
      border: 0;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.1);
      color: #fff;
      font: 600 14px/1.2 var(--pl-fonte);
      cursor: pointer;
    }
    .acoes button:hover {
      background: rgba(255, 255, 255, 0.17);
    }
    .acoes button[aria-pressed='true'] {
      background: rgba(47, 203, 107, 0.2);
    }
    a:focus-visible,
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    @media (max-width: 599px) {
      :host,
      :host(.compacto) {
        --midia: 88px;
      }
      .acoes {
        padding-left: 14px;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .aviso {
        transition: none;
      }
    }
  `,
})
export class ItemDoAviso {
  private static proximo = 0;

  private readonly avisos = inject(AvisosDoPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly estado = inject(PortalEstado);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly botaoMais = viewChild.required<ElementRef<HTMLButtonElement>>('botaoMais');

  readonly aviso = input.required<Aviso>();
  /** No painel do sino: capa menor e o texto em até 2 linhas. */
  readonly compacto = input(false, { transform: booleanAttribute });
  /** O agora de quem mostra a lista (o "há 5 min" anda junto). */
  readonly agora = input.required<number>();
  /** Saiu da lista (removido ou adiado): quem mostra a lista cuida do foco. */
  readonly saiu = output<'removido' | 'adiado'>();

  protected readonly manter = MANTER_ROLAGEM;
  /** O id das ações deste item (o mesmo aviso pode estar no painel e na página ao mesmo tempo). */
  protected readonly uid = `acoes-do-aviso-${++ItemDoAviso.proximo}`;
  protected readonly aberto = signal(false);
  protected readonly icone = computed(() => ICONES[this.aviso().tipo]);
  protected readonly capa = computed(() => {
    const a = this.aviso();
    return a.conteudo && COM_CAPA.has(a.tipo)
      ? (this.catalogo.titulo(a.conteudo)?.foto ?? null)
      : null;
  });
  /** Para onde o aviso leva. Um link com ?… (o da comunidade: /portal-lider/comunidade?post=<id>) vira a árvore da URL,
   *  para os parâmetros não irem parar dentro do caminho. */
  protected readonly destino = computed(() => {
    const a = this.aviso();
    if (a.link && /[?#]/.test(a.link)) return this.router.parseUrl(a.link);
    return a.link ?? (a.conteudo ? [] : '/portal-lider/avisos');
  });
  protected readonly quando = computed(() => haQuanto(this.aviso().quando, this.agora()));
  protected readonly completa = computed(() => dataCompleta(this.aviso().quando));
  protected readonly lembrando = computed(() => {
    const id = this.aviso().conteudo;
    return id ? this.estado.temLembrete(id) : false;
  });

  protected abriu(): void {
    this.avisos.abriu(this.aviso());
  }

  /** As ações fecham e o foco volta para os três pontos (o aviso continua na lista). */
  protected marcar(): void {
    this.aberto.set(false);
    this.avisos.marcar(this.aviso(), !this.aviso().lido);
    afterNextRender(() => this.botaoMais().nativeElement.focus(), { injector: this.injector });
  }

  protected adiar(para: Adiamento): void {
    this.aberto.set(false);
    this.avisos.adiar(this.aviso(), para);
    this.saiu.emit('adiado');
  }

  protected lembrar(): void {
    const id = this.aviso().conteudo;
    if (id) this.estado.alternarLembrete(id);
  }

  protected remover(): void {
    this.aberto.set(false);
    this.avisos.remover(this.aviso());
    this.saiu.emit('removido');
  }
}
