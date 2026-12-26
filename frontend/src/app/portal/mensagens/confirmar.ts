import {
  afterNextRender,
  Component,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Icone } from '../icone';
import type { Falha } from './mensagens-do-portal';

/**
 * A pergunta antes de uma ação que não volta (apagar, limpar, bloquear). O que a ação faz com a outra pessoa vem escrito
 * no texto. A ação devolve nulo quando deu certo, ou o que deu errado, que aparece aqui mesmo.
 */
@Component({
  selector: 'app-confirmar',
  imports: [Icone],
  template: `
    <dialog
      #dialogo
      aria-labelledby="confirmar-titulo"
      (click)="fundo($event)"
      (cancel)="segurar($event)"
      (keydown.escape)="esc($event)"
      (close)="fechou.emit()"
    >
      <div class="d-corpo">
        <h2 id="confirmar-titulo" class="d-titulo">{{ titulo() }}</h2>
        <p class="texto">{{ texto() }}</p>
        @if (falha(); as f) {
          <p class="m-falha" role="alert"><app-icone nome="alerta" [tamanho]="18" /> {{ f }}</p>
        }
        <div class="botoes">
          <button
            type="button"
            class="m-botao m-cinza"
            [attr.aria-disabled]="fazendo() || null"
            (click)="voltar()"
          >
            Voltar
          </button>
          <button
            type="button"
            class="m-botao"
            [class.perigo]="perigo()"
            [class.m-claro]="!perigo()"
            [attr.aria-disabled]="fazendo() || null"
            (click)="confirmar()"
          >
            @if (fazendo()) {
              <span class="m-girando" aria-hidden="true"></span>
            }
            {{ sim() }}
          </button>
        </div>
      </div>
    </dialog>
  `,
  styleUrls: ['./mensagens-base.css', '../jornada/dialogo-da-jornada.css'],
  styles: `
    dialog {
      width: min(100vw - 32px, 420px);
    }
    .texto {
      margin: 12px 0 0;
      color: var(--pl-texto-2);
      font-size: 16px;
      line-height: 1.5;
      text-wrap: pretty;
    }
    .botoes {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-top: 22px;
    }
    .botoes .m-botao {
      padding: 0 14px;
    }
    .perigo {
      background: #e5484d;
      color: #fff;
    }
    .perigo:hover {
      background: #f05a5f;
    }
    @media (max-width: 599px) {
      dialog {
        width: 100vw;
      }
    }
  `,
})
export class Confirmar {
  readonly titulo = input.required<string>();
  readonly texto = input.required<string>();
  readonly sim = input.required<string>();
  readonly perigo = input(true);
  readonly acao = input.required<() => Promise<Falha>>();
  readonly fechou = output<void>();
  /** Deu certo (a tela de quem chamou segue em frente). */
  readonly feito = output<void>();

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly foco = inject(DOCUMENT).activeElement;
  protected readonly fazendo = signal(false);
  protected readonly falha = signal<string | null>(null);

  constructor() {
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  protected async confirmar(): Promise<void> {
    if (this.fazendo()) return;
    this.fazendo.set(true);
    this.falha.set(null);
    const falha = await this.acao()();
    this.fazendo.set(false);
    if (falha) {
      this.falha.set(falha);
      return;
    }
    this.fechar();
    this.feito.emit();
  }

  protected fundo(e: MouseEvent): void {
    if (e.target === this.dialogo().nativeElement) this.voltar();
  }

  protected voltar(): void {
    if (!this.fazendo()) this.fechar();
  }

  /** Com a ação a caminho, nada fecha a pergunta: fechar não desfaria, e uma falha não teria onde aparecer. */
  protected segurar(e: Event): void {
    if (this.fazendo()) e.preventDefault();
  }

  /** O Esc fecha só a pergunta, e não o que está atrás dela. */
  protected esc(e: Event): void {
    e.stopPropagation();
    this.segurar(e);
  }

  private fechar(): void {
    this.dialogo().nativeElement.close();
    if (this.foco instanceof HTMLElement && this.foco.isConnected) this.foco.focus();
  }
}
