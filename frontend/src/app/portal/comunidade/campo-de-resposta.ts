import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Icone } from '../icone';
import { AvatarDaComunidade } from './avatar-da-comunidade';
import { ComunidadeDoPortal } from './comunidade-do-portal';
import { AlvoDaResposta } from './dados-da-comunidade';

let proximo = 0;

/**
 * O campo de responder, como o "Adicionar comentário…" do LinkedIn: a sua foto, a pílula que cresce com o
 * texto e o botão "Responder", que só aparece quando há o que mandar. Com um alvo (o "Responder" de uma
 * resposta), ele abre dentro do fio dela, diz a quem você responde e desiste pelo ✕ ou pelo Esc. Enquanto a resposta
 * vai, o botão diz "Enviando…"; se ela não vai, o texto fica no campo com o que deu errado.
 */
@Component({
  selector: 'app-campo-de-resposta',
  imports: [Icone, AvatarDaComunidade],
  template: `
    <form (submit)="enviar($event)">
      @if (alvo(); as a) {
        <p class="alvo">
          <span
            >Respondendo a <strong>{{ a.para.autor.nome }}</strong></span
          >
          <button
            type="button"
            class="desistir"
            [attr.aria-label]="'Desistir de responder a ' + a.para.autor.nome"
            (click)="desistir()"
          >
            <app-icone nome="fechar" [tamanho]="18" />
          </button>
        </p>
      }
      <div class="linha">
        @if (estado.voce(); as eu) {
          <app-avatar-da-comunidade
            [nome]="eu.nome"
            [cor]="eu.cor"
            [foto]="estado.fotoDeVoce()"
            [foco]="estado.voce()?.foco ?? null"
            [tamanho]="alvo() ? 32 : 40"
          />
        }
        <label class="sr-only" [for]="id">{{ rotulo() }}</label>
        <textarea
          #campo
          [id]="id"
          class="pilula"
          rows="1"
          maxlength="2000"
          enterkeyhint="enter"
          [placeholder]="
            alvo() ? 'Responder a ' + alvo()!.para.autor.nome + '…' : 'Adicionar uma resposta…'
          "
          [value]="texto()"
          [attr.aria-describedby]="falha() ? id + '-falha' : null"
          (input)="texto.set(campo.value)"
          (keydown.control.enter)="enviar($event)"
          (keydown.meta.enter)="enviar($event)"
          (keydown.escape)="desistirComEsc($event)"
        ></textarea>
      </div>
      @if (falha(); as f) {
        <p class="falha" role="alert" [id]="id + '-falha'">
          <app-icone nome="alerta" [tamanho]="16" /> {{ f }}
        </p>
      }
      @if (pronto() || enviando()) {
        <div class="enviar">
          <button type="submit" [attr.aria-disabled]="enviando()">
            {{ enviando() ? 'Enviando…' : 'Responder' }}
          </button>
        </div>
      }
    </form>
  `,
  styles: `
    :host {
      display: block;
    }
    .alvo {
      display: flex;
      align-items: center;
      gap: 4px;
      margin: 0 0 4px 42px;
      color: var(--pl-texto-2);
      font-size: 13px;
    }
    .alvo strong {
      color: #fff;
    }
    .desistir {
      display: grid;
      place-items: center;
      width: 40px;
      height: 40px;
      margin: -4px 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--pl-texto-2);
      cursor: pointer;
    }
    .desistir:hover {
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
    }
    .linha {
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }
    .linha app-avatar-da-comunidade {
      margin-top: 4px;
    }
    /* 16 px: com menos, o iPhone dá zoom no campo. */
    .pilula {
      flex: 1;
      min-width: 0;
      min-height: 48px;
      max-height: 34dvh;
      margin: 0;
      padding: 12px 18px;
      border: 1px solid rgba(255, 255, 255, 0.24);
      border-radius: 24px;
      background: rgba(0, 0, 0, 0.25);
      color: #fff;
      font: 400 16px/1.4 var(--pl-fonte);
      resize: none;
      field-sizing: content;
    }
    .pilula::placeholder {
      color: var(--pl-texto-3);
    }
    .pilula:focus {
      border-color: #fff;
      outline: none;
    }
    .enviar {
      display: flex;
      justify-content: flex-end;
      margin-top: 8px;
    }
    .enviar button {
      min-height: 48px;
      padding: 0 22px;
      border: 0;
      border-radius: 999px;
      background: var(--pl-destaque);
      color: var(--pl-sobre-destaque);
      font: 700 15px/1 var(--pl-fonte);
      cursor: pointer;
    }
    .enviar button:hover {
      background: #4bdb82;
    }
    .enviar button[aria-disabled='true'] {
      opacity: 0.7;
      cursor: progress;
    }
    .falha {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      margin: 8px 0 0 50px;
      color: #ffd2d2;
      font-size: 14px;
      line-height: 1.45;
    }
    .falha app-icone {
      flex: none;
      margin-top: 1px;
      color: #ff8a8a;
    }
    .enviar button:focus-visible,
    .desistir:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class CampoDeResposta {
  /** A conversa que recebe a resposta. */
  readonly postId = input.required<string>();
  /** A quem você responde (nulo: à conversa). */
  readonly alvo = model<AlvoDaResposta | null>(null);
  /** O id da resposta que acabou de entrar. */
  readonly respondeu = output<string>();
  /** Desistiu de responder a uma resposta (o ✕ ou o Esc): o campo do fio fecha. */
  readonly desistiu = output<void>();

  protected readonly estado = inject(ComunidadeDoPortal);
  protected readonly id = `campo-resposta-${++proximo}`;
  protected readonly texto = signal('');
  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly pronto = computed(() => this.texto().trim().length > 1);
  protected readonly rotulo = computed(() => {
    const a = this.alvo();
    return a ? `Sua resposta a ${a.para.autor.nome}` : 'Sua resposta';
  });
  private readonly campo = viewChild.required<ElementRef<HTMLTextAreaElement>>('campo');

  /** Põe o cursor no campo (ao abrir a janela no computador e ao tocar "Responder" numa resposta). */
  focar(): void {
    this.campo().nativeElement.focus({ preventScroll: false });
  }

  protected desistir(): void {
    this.alvo.set(null);
    this.desistiu.emit();
  }

  /** No fio, o Esc fecha só o campo, e não a janela da conversa. */
  protected desistirComEsc(evento: Event): void {
    if (!this.alvo()) return;
    evento.preventDefault();
    evento.stopPropagation();
    this.desistir();
  }

  protected async enviar(evento: Event): Promise<void> {
    evento.preventDefault();
    const texto = this.texto().trim();
    if (texto.length < 2 || this.enviando()) return;
    const a = this.alvo();
    // A resposta a uma resposta do segundo nível entra no mesmo fio, com o @nome de quem foi respondido.
    const comNome = a && a.para.id !== a.fio.id ? `@${a.para.autor.nome} ${texto}` : texto;
    this.enviando.set(true);
    this.falha.set(null);
    const r = await this.estado.responder(this.postId(), comNome, a?.fio.id);
    this.enviando.set(false);
    if ('erro' in r) {
      this.falha.set(r.erro);
      return;
    }
    this.texto.set('');
    this.alvo.set(null);
    this.respondeu.emit(r.resposta.id);
  }
}
