import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { form, FormField, maxLength } from '@angular/forms/signals';

import { numero } from '../../compartilhado/formatos';
import { Icone } from '../icone';
import { Motivo, MotivoDaDenuncia, MOTIVOS } from './motivos-da-denuncia';

/** Até onde vai a nota de quem denuncia (a mesma conta do servidor). */
const LIMITE_DA_NOTA = 500;

/**
 * Denunciar um post, uma resposta ou um perfil: o motivo, uma nota se a pessoa quiser e o que acontece depois. Os motivos
 * graves (criança ou adolescente, conteúdo íntimo, violência contra a mulher e risco de vida) escondem o alvo de todos na hora; os outros, só de
 * quem denunciou, até a revisão. Abre sozinha ao entrar na tela; quem usa passa a ação (`denunciar`), que devolve nulo ou
 * o que deu errado, e a janela fica aberta com a mensagem até dar certo ou a pessoa desistir.
 */
@Component({
  selector: 'app-denuncia-dialogo',
  imports: [FormField, Icone],
  template: `
    <dialog
      #dialogo
      aria-labelledby="denuncia-titulo"
      (click)="fecharPeloFundo($event)"
      (close)="fechou.emit()"
    >
      <form class="d-corpo" (submit)="enviar($event)" novalidate>
        <div class="d-topo">
          <h2 id="denuncia-titulo" class="d-titulo">Denunciar</h2>
          <button type="button" class="d-fechar" aria-label="Fechar" (click)="fechar()">
            <app-icone nome="fechar" [tamanho]="22" />
          </button>
        </div>
        <fieldset>
          <legend class="j-texto">O que está errado? Ninguém fica sabendo que foi você.</legend>
          @for (m of motivos(); track m.id) {
            <label class="motivo">
              <input
                type="radio"
                name="motivo"
                [value]="m.id"
                [checked]="escolhido()?.id === m.id"
                (change)="escolher(m)"
              />
              <span>{{ m.rotulo }}</span>
            </label>
            <!-- Logo abaixo do que foi escolhido: no fim da lista, um telefone de ajuda ficaria fora da tela. -->
            <div aria-live="polite">
              @if (escolhido()?.id === m.id) {
                <p class="depois">
                  @if (oQue() === 'perfil') {
                    @if (m.grave) {
                      O perfil fica escondido de todos agora e alguém da plataforma revê em poucas
                      horas.
                    } @else {
                      Alguém da plataforma revê este perfil em até 24 horas.
                    }
                  } @else if (m.grave) {
                    {{ oAlvo() }} some para todos agora e alguém da plataforma revê em poucas horas.
                  } @else {
                    {{ oAlvo() }} some para você agora e alguém da plataforma revê em até 24 horas.
                  }
                  @if (m.ajuda) {
                    <strong>{{ m.ajuda }}</strong>
                  }
                </p>
              }
            </div>
          }
        </fieldset>

        <label class="rotulo" for="denuncia-nota">
          Quer contar mais? <span class="opcional">(opcional)</span>
        </label>
        <textarea
          id="denuncia-nota"
          class="nota"
          rows="3"
          autocapitalize="sentences"
          aria-describedby="denuncia-dica denuncia-contador"
          [formField]="formulario.nota"
        ></textarea>
        <div class="sob-nota">
          <span id="denuncia-dica">Só quem revê a denúncia lê.</span>
          <span id="denuncia-contador" class="contador"
            >{{ tamanho() }} de {{ limite }}<span class="sr-only"> caracteres</span></span
          >
        </div>

        @if (falha(); as f) {
          <p class="falha" role="alert">
            <app-icone nome="alerta" [tamanho]="18" /><span>{{ f }}</span>
          </p>
        }
        <div class="j-acoes">
          <button
            type="submit"
            class="j-botao j-botao-verde"
            [disabled]="!escolhido()"
            [attr.aria-disabled]="enviando() || null"
          >
            {{ enviando() ? 'Enviando…' : 'Enviar a denúncia' }}
          </button>
          <button type="button" class="j-botao j-botao-cinza" (click)="fechar()">Cancelar</button>
        </div>
      </form>
    </dialog>
  `,
  styleUrls: ['../jornada/jornada-base.css', '../jornada/dialogo-da-jornada.css'],
  styles: `
    fieldset {
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    legend {
      padding: 0;
    }
    .motivo {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 48px;
      border-bottom: 1px solid var(--pl-linha);
      font-size: 15px;
      cursor: pointer;
    }
    .motivo input {
      flex: none;
      width: 20px;
      height: 20px;
      margin: 0;
      accent-color: var(--pl-destaque);
    }
    .depois {
      margin: 0;
      padding: 10px 0 12px 32px;
      border-bottom: 1px solid var(--pl-linha);
      color: var(--pl-texto-2);
      font-size: 14px;
      line-height: 1.5;
    }
    .depois strong {
      display: block;
      margin-top: 6px;
      color: #fff;
    }
    .rotulo {
      display: block;
      margin-top: 20px;
      font-size: 15px;
      font-weight: 700;
    }
    .opcional {
      color: var(--pl-texto-2);
      font-weight: 400;
    }
    .nota {
      display: block;
      box-sizing: border-box;
      width: 100%;
      min-height: 88px;
      margin-top: 8px;
      scroll-margin-bottom: 120px;
      padding: 12px 14px;
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 12px;
      background: rgba(0, 0, 0, 0.25);
      color: #fff;
      font: 400 16px/1.45 var(--pl-fonte);
      resize: vertical;
    }
    .nota:focus-visible {
      border-color: #fff;
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .sob-nota {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      margin-top: 6px;
      color: var(--pl-texto-2);
      font-size: 13px;
      line-height: 1.4;
    }
    .contador {
      margin-left: auto;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .falha {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      margin: 16px 0 0;
      padding: 14px 16px;
      border-radius: 14px;
      background: rgba(255, 107, 107, 0.12);
      color: #ffd2d2;
      font-size: 15px;
      line-height: 1.45;
    }
    .falha app-icone {
      flex: none;
      margin-top: 2px;
      color: #ff8a8a;
    }
    /* Sempre à vista: com tantos motivos, o botão ficaria fora da tela num notebook. */
    .j-acoes {
      position: sticky;
      bottom: 0;
      margin: 20px -20px calc(-24px - env(safe-area-inset-bottom));
      padding: 12px 20px calc(16px + env(safe-area-inset-bottom));
      border-top: 1px solid var(--pl-linha);
      background: #1d1e22;
    }
    .j-botao:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .j-botao:focus-visible,
    .d-fechar:focus-visible,
    .motivo input:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class DenunciaDialogo {
  /** O que está sendo denunciado: um post, uma resposta ou o perfil de um líder. */
  readonly oQue = input<'post' | 'resposta' | 'perfil'>('post');
  /** Denuncia de fato: nulo quando deu certo, ou o que deu errado (a janela fica aberta com a mensagem). */
  readonly denunciar =
    input.required<(motivo: MotivoDaDenuncia, nota: string) => Promise<string | null>>();
  /** Denunciou (a janela já fechou), com o motivo escolhido. */
  readonly enviou = output<MotivoDaDenuncia>();
  /** Fechou, com ou sem denunciar. */
  readonly fechou = output<void>();

  protected readonly limite = LIMITE_DA_NOTA;
  protected readonly motivos = computed(() =>
    MOTIVOS.filter((m) => !m.soPerfil || this.oQue() === 'perfil'),
  );
  protected readonly escolhido = signal<Motivo | null>(null);
  /** "O post" ou "A resposta", no começo da frase do que acontece depois. */
  protected readonly oAlvo = computed(() => (this.oQue() === 'resposta' ? 'A resposta' : 'O post'));

  /** A nota (opcional) de quem denuncia; o limite vira o maxlength do campo. */
  private readonly modelo = signal({ nota: '' });
  protected readonly formulario = form(this.modelo, (c) => maxLength(c.nota, LIMITE_DA_NOTA));
  protected readonly tamanho = computed(() => numero(this.modelo().nota.length));

  protected readonly enviando = signal(false);
  protected readonly falha = signal<string | null>(null);

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly foco = inject(DOCUMENT).activeElement;
  private readonly origem = this.foco instanceof HTMLElement ? this.foco : null;

  constructor() {
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  protected escolher(m: Motivo): void {
    this.escolhido.set(m);
    this.falha.set(null);
  }

  protected async enviar(evento: Event): Promise<void> {
    evento.preventDefault();
    const m = this.escolhido();
    if (!m || this.enviando()) return;
    this.enviando.set(true);
    this.falha.set(null);
    const falha = await this.denunciar()(m.id, this.modelo().nota);
    this.enviando.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.enviou.emit(m.id);
    this.dialogo().nativeElement.close();
    if (this.origem?.isConnected) this.origem.focus();
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
    if (this.origem?.isConnected) this.origem.focus();
  }

  protected fecharPeloFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement && !this.enviando()) this.fechar();
  }
}
