import {
  afterNextRender,
  booleanAttribute,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Icone } from '../../portal/icone';

let proxima = 0;

/**
 * Uma janela da central do Suporte: no celular sobe do pé da tela; no computador, fica no meio. O conteúdo rola e o que leva o
 * atributo `pe` fica embaixo, sempre à vista. Abre ao nascer; quem a usa a tira da tela quando ela avisa que fechou. Com algo por
 * salvar, o X, o Esc e o clique fora perguntam antes.
 */
@Component({
  selector: 'app-janela-da-central',
  imports: [Icone],
  styleUrls: ['./suporte.css', './formulario-da-central.css'],
  styles: `
    dialog {
      width: 100%;
      max-width: 100%;
      max-height: 92dvh;
      margin: auto 0 0;
      padding: 0;
      border: 0;
      border-radius: 24px 24px 0 0;
      background: #fff;
      box-shadow: 0 -20px 60px -30px rgb(15 43 38 / 0.5);
      color: var(--color-abeto);
      overflow: hidden;
    }
    dialog[open] {
      display: flex;
      flex-direction: column;
      animation: subir 280ms var(--ease-mola);
    }
    dialog::backdrop {
      background: rgb(15 43 38 / 0.45);
    }
    @keyframes subir {
      from {
        opacity: 0;
        transform: translateY(20px);
      }
    }
    header {
      display: flex;
      flex: none;
      align-items: flex-start;
      gap: 8px;
      padding: 20px 10px 10px 20px;
    }
    h2 {
      min-width: 0;
      flex: 1;
      padding-top: 5px;
      font: 700 24px/1.15 var(--font-display);
      font-stretch: 84%;
      letter-spacing: -0.015em;
    }
    h2:focus-visible {
      outline: none;
    }
    header button {
      display: grid;
      width: 48px;
      height: 48px;
      flex: none;
      margin-top: -6px;
      place-items: center;
      border-radius: 50%;
      color: var(--color-abeto-2);
    }
    header button:hover {
      background: var(--color-nevoa);
      color: var(--color-abeto);
    }
    header button:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: -2px;
    }
    .corpo {
      position: relative;
      min-height: 0;
      flex: 1;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 2px 20px 20px;
    }
    footer {
      flex: none;
      padding: 14px 20px max(18px, env(safe-area-inset-bottom));
      border-top: 1px solid var(--color-linha);
    }
    footer:empty,
    footer[hidden] {
      display: none;
    }
    .sair p {
      margin-bottom: 12px;
      font-size: 15.5px;
      font-weight: 600;
      line-height: 1.4;
    }
    @media (width >= 40rem) {
      dialog {
        width: min(100vw - 48px, 32rem);
        max-height: min(88dvh, 52rem);
        margin: auto;
        border-radius: 24px;
        box-shadow: 0 30px 80px -30px rgb(15 43 38 / 0.55);
      }
      dialog.larga {
        width: min(100vw - 48px, 52rem);
      }
      header {
        padding: 24px 14px 10px 28px;
      }
      .corpo {
        padding: 2px 28px 24px;
      }
      footer {
        padding: 16px 28px 22px;
      }
    }
  `,
  template: `
    <dialog
      #dialogo
      [class.larga]="larga()"
      [attr.aria-labelledby]="id"
      (pointerdown)="apertaram($event.target)"
      (click)="fundo($event)"
      (cancel)="cancelou($event)"
      (keydown)="teclou($event)"
      (close)="fechou.emit()"
    >
      <header>
        <h2 [id]="id" tabindex="-1" autofocus>{{ titulo() }}</h2>
        <button type="button" aria-label="Fechar" [disabled]="ocupada()" (click)="desistir($event)">
          <app-icone nome="fechar" [tamanho]="20" />
        </button>
      </header>
      <div class="corpo"><ng-content /></div>
      <footer [hidden]="perguntando()"><ng-content select="[pe]" /></footer>
      @if (perguntando()) {
        <footer class="sair">
          <p [id]="id + '-sair'">Você ainda não salvou o que mudou aqui.</p>
          <div class="botoes">
            <button
              type="button"
              class="botao-mesa forte grande"
              data-continuar
              [attr.aria-describedby]="id + '-sair'"
              (click)="continuar()"
            >
              Continuar aqui
            </button>
            <button type="button" class="botao-mesa perigo grande" (click)="fechar()">
              Sair sem salvar
            </button>
          </div>
        </footer>
      }
    </dialog>
  `,
})
export class JanelaDaCentral {
  readonly titulo = input.required<string>();
  readonly larga = input(false, { transform: booleanAttribute });
  /** Gravando: não fecha no meio. */
  readonly ocupada = input(false);
  /** Tem algo que se perderia ao fechar. */
  readonly porSalvar = input(false);
  readonly fechou = output();

  protected readonly id = `janela-da-central-${proxima++}`;
  protected apertou: EventTarget | null = null;
  protected readonly perguntando = signal(false);
  /** Onde a pessoa estava: o clique no X ou fora da janela leva o foco com ele. */
  private antesDoToque: Element | null = null;
  private onde: Element | null = null;
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly injetor = inject(Injector);

  constructor() {
    afterNextRender(() => this.dialogo().nativeElement.showModal());
  }

  fechar(): void {
    this.dialogo().nativeElement.close();
  }

  /** Não salvou: leva a pessoa ao primeiro campo com erro, que pode estar fora da vista. */
  mostrarAFalha(): void {
    this.focar('[aria-invalid="true"]');
  }

  /**
   * O X e o "Cancelar" de quem usa a janela: perguntam antes de perder algo. Pelo teclado (detail 0) não houve toque: a pessoa está
   * no próprio botão.
   */
  desistir(e: MouseEvent): void {
    this.querFechar(e.detail ? this.antesDoToque : (e.currentTarget as Element));
  }

  private querFechar(onde: Element | null): void {
    if (!this.porSalvar()) {
      this.fechar();
      return;
    }
    if (!this.perguntando()) this.onde = onde;
    this.perguntando.set(true);
    this.focar('[data-continuar]');
  }

  protected continuar(): void {
    this.perguntando.set(false);
    if (this.onde instanceof HTMLElement && this.onde.isConnected) this.onde.focus();
    else this.focar('h2');
  }

  protected apertaram(onde: EventTarget | null): void {
    this.apertou = onde;
    this.antesDoToque = document.activeElement;
  }

  /** Só fecha pelo fundo se o toque começou e terminou nele: o teclado do celular muda a janela de lugar no meio do toque. */
  protected fundo(e: Event): void {
    const janela = this.dialogo().nativeElement;
    if (e.target === janela && this.apertou === janela && !this.ocupada()) {
      this.querFechar(this.antesDoToque);
    }
  }

  /** As teclas daqui não chegam aos atalhos da página. O Esc desfaz o que está por cima: a pergunta, ou a janela. */
  protected teclou(e: KeyboardEvent): void {
    e.stopPropagation();
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
    if (this.ocupada() || !this.porSalvar()) return;
    e.preventDefault();
    if (this.perguntando()) this.continuar();
    else this.querFechar(document.activeElement);
  }

  /** O gesto de voltar do celular. */
  protected cancelou(e: Event): void {
    if (!this.ocupada() && !this.porSalvar()) return;
    e.preventDefault();
    if (!this.ocupada()) this.querFechar(document.activeElement);
  }

  private focar(onde: string): void {
    afterNextRender(() => this.dialogo().nativeElement.querySelector<HTMLElement>(onde)?.focus(), {
      injector: this.injetor,
    });
  }
}
