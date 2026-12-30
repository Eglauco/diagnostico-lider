import {
  afterNextRender,
  booleanAttribute,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Icone } from '../icone';
import { acompanharOTeclado } from './teclado';

let proxima = 0;

/**
 * A janela das Mensagens: no computador, no meio da tela; no celular, a tela inteira, com o botão sempre à vista acima do
 * teclado. O conteúdo vai no meio (rola) e o que tem o atributo pe, embaixo (fica parado): o botão e o que deu errado.
 * Com folha, no celular ela sobe do pé da tela só até onde o conteúdo pede, e o que estava atrás continua à vista.
 */
@Component({
  selector: 'app-janela',
  imports: [Icone],
  template: `
    <dialog
      #dialogo
      [class.folha]="folha()"
      [attr.aria-labelledby]="id"
      (pointerdown)="apertou = $event.target"
      (click)="fundo($event)"
      (cancel)="segurar($event)"
      (keydown.escape)="esc($event)"
      (close)="fechou.emit()"
    >
      <!-- Dentro de um dialog, header e footer ainda contam como os da página: aqui são só o topo e o pé da janela. -->
      <header role="presentation">
        @if (comVolta()) {
          <button type="button" class="m-icone" aria-label="Voltar" (click)="tocouEmVoltar()">
            <app-icone nome="voltar" [tamanho]="23" [espessura]="1.8" />
          </button>
        }
        <h2 [id]="id" tabindex="-1" autofocus>{{ titulo() }}</h2>
        <button type="button" class="m-icone" aria-label="Fechar" (click)="tocouEmFechar()">
          <app-icone nome="fechar" [tamanho]="22" [espessura]="1.8" />
        </button>
      </header>
      <div class="corpo"><ng-content /></div>
      <footer role="presentation"><ng-content select="[pe]" /></footer>
    </dialog>
  `,
  styleUrls: ['./mensagens-base.css'],
  styles: `
    dialog {
      box-sizing: border-box;
      width: min(100vw - 32px, 520px);
      max-width: none;
      max-height: min(92dvh, 820px);
      margin: auto;
      padding: 0;
      border: 0;
      border-radius: 22px;
      background: #1b1c1f;
      color: #fff;
      overflow: hidden;
      box-shadow: 0 24px 70px rgba(0, 0, 0, 0.6);
    }
    dialog[open] {
      display: flex;
      flex-direction: column;
    }
    dialog::backdrop {
      background: rgba(0, 0, 0, 0.66);
    }
    header {
      display: flex;
      flex: none;
      align-items: center;
      gap: 4px;
      min-height: 72px;
      padding: 0 12px 0 24px;
    }
    header:has(.m-icone:first-child) {
      padding-left: 12px;
    }
    h2 {
      flex: 1;
      min-width: 0;
      margin: 0;
      font: 700 21px/1.2 var(--pl-fonte-titulo);
      letter-spacing: -0.01em;
    }
    /* O foco começa no título (o leitor de tela lê o nome da janela), sem moldura: ele não é um botão. */
    h2[tabindex]:focus-visible {
      outline: none;
    }
    .corpo {
      flex: 1;
      min-height: 0;
      padding: 2px 24px 24px;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
    }
    footer {
      flex: none;
      padding: 14px 24px 20px;
      border-top: 1px solid rgba(255, 255, 255, 0.09);
    }
    footer:empty,
    footer:has(> [hidden]) {
      display: none;
    }
    @media (max-width: 599px) {
      dialog {
        width: 100vw;
        height: var(--pl-altura, 100dvh);
        max-height: none;
        margin: 0;
        border-radius: 0;
        background: #111214;
      }
      header {
        min-height: calc(64px + env(safe-area-inset-top));
        padding: env(safe-area-inset-top) 4px 0 20px;
      }
      header:has(.m-icone:first-child) {
        padding-left: 4px;
      }
      .corpo {
        padding: 2px 20px 20px;
      }
      footer {
        padding: 10px 16px calc(14px + env(safe-area-inset-bottom));
      }
      .folha {
        height: fit-content;
        max-height: calc(100dvh - 20px);
        margin: auto 0 0;
        border-radius: 22px 22px 0 0;
        background: #1b1c1f;
      }
      .folha header {
        min-height: 64px;
        padding-top: 4px;
      }
      .folha footer {
        padding-inline: 20px;
      }
    }
    /* Celular deitado: o topo e o rodapé encolhem, e sobra tela para o que importa. */
    @media (max-height: 480px) {
      dialog {
        max-height: calc(100dvh - 12px);
      }
      header,
      .folha header {
        min-height: 54px;
      }
      footer {
        padding-block: 8px 10px;
      }
    }
    /* E com o teclado aberto: só o campo e o botão. */
    @media (max-height: 240px) {
      dialog {
        max-height: 100dvh;
      }
      header {
        display: none;
      }
      .corpo {
        padding-bottom: 8px;
      }
      footer {
        padding-block: 4px;
      }
    }
    /* O teclado do iPhone cobre a tela sem encolher a página: a folha sobe para logo acima dele (veja subirComOTeclado). */
    .no-teclado {
      max-height: calc(var(--a-vista) - 20px);
      margin-bottom: var(--coberta);
    }
    .no-teclado.apertada {
      max-height: var(--a-vista);
    }
    .apertada header {
      display: none;
    }
    .apertada .corpo {
      padding-bottom: 8px;
    }
    .apertada footer {
      padding-block: 4px;
    }
    @media (prefers-reduced-motion: no-preference) {
      dialog[open] {
        animation: abrir-janela 200ms cubic-bezier(0.25, 0.8, 0.25, 1);
      }
      dialog[open]::backdrop {
        animation: escurecer 200ms ease;
      }
      @media (max-width: 599px) {
        .folha[open] {
          animation: subir-folha 260ms cubic-bezier(0.2, 0.8, 0.2, 1);
        }
      }
    }
    @keyframes abrir-janela {
      from {
        opacity: 0;
        transform: translateY(16px);
      }
    }
    @keyframes subir-folha {
      from {
        transform: translateY(100%);
      }
    }
    @keyframes escurecer {
      from {
        opacity: 0;
      }
    }
  `,
})
export class Janela {
  readonly titulo = input.required<string>();
  /** Enquanto envia, nada fecha a janela por engano. */
  readonly ocupada = input(false);
  readonly comVolta = input(false);
  readonly folha = input(false, { transform: booleanAttribute });
  readonly voltou = output<void>();
  readonly fechou = output<void>();
  /** A altura que o teclado do iPhone deixou à vista numa folha (nula: sem teclado). No Android, é a página que encolhe. */
  readonly aVista = signal<number | null>(null);

  readonly id = `janela-das-mensagens-${++proxima}`;
  protected apertou: EventTarget | null = null;
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  constructor() {
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      this.dialogo().nativeElement.showModal();
      if (this.folha()) destruir.onDestroy(this.subirComOTeclado());
    });
  }

  /** A folha fica presa ao pé da tela: com o teclado do iPhone por cima dele, ela sobe e encolhe junto. */
  private subirComOTeclado(): () => void {
    const dialogo = this.dialogo().nativeElement;
    const janela = dialogo.ownerDocument.defaultView!;
    return acompanharOTeclado(janela, (vista) => {
      this.aVista.set(vista && vista.height);
      dialogo.classList.toggle('no-teclado', !!vista);
      dialogo.classList.toggle('apertada', !!vista && vista.height < 240);
      if (!vista) return;
      const coberta = Math.max(0, janela.innerHeight - vista.height - vista.offsetTop);
      dialogo.style.setProperty('--a-vista', `${Math.round(vista.height)}px`);
      dialogo.style.setProperty('--coberta', `${Math.round(coberta)}px`);
    });
  }

  /** Tocou no botão e ainda falta alguma coisa: leva a pessoa até ela. */
  irPara(seletor: string): void {
    const alvo = this.dialogo().nativeElement.querySelector<HTMLElement>(seletor);
    alvo?.focus({ preventScroll: true });
    (alvo?.closest('.campo, label') ?? alvo)?.scrollIntoView({ block: 'center' });
  }

  /** Fecha (o navegador devolve o foco para onde ele estava). */
  fechar(): void {
    this.dialogo().nativeElement.close();
  }

  protected tocouEmFechar(): void {
    if (!this.ocupada()) this.fechar();
  }

  protected tocouEmVoltar(): void {
    if (!this.ocupada()) this.voltou.emit();
  }

  protected segurar(e: Event): void {
    if (this.ocupada()) e.preventDefault();
  }

  /** O Esc fecha só a janela, e não o que está atrás dela. */
  protected esc(e: Event): void {
    e.stopPropagation();
    this.segurar(e);
  }

  /** Só o clique que começa e termina fora fecha: quem arrasta para selecionar um texto pode soltar do lado de fora. */
  protected fundo(e: MouseEvent): void {
    const dialogo = this.dialogo().nativeElement;
    if (e.target === dialogo && this.apertou === dialogo) this.tocouEmFechar();
  }
}
