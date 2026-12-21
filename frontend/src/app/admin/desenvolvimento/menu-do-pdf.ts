import { Component, Directive, DOCUMENT, ElementRef, inject, input, OnInit, output, signal, viewChild, viewChildren } from '@angular/core';

import { IconeDev } from './icone-dev';

export type EscolhaDoPdf = 'imprimir' | 'abrir' | 'baixar';

const OPCOES: { id: EscolhaDoPdf; rotulo: string; icone: string }[] = [
  { id: 'imprimir', rotulo: 'Imprimir', icone: 'impressora' },
  { id: 'abrir', rotulo: 'Abrir', icone: 'abrir' },
  { id: 'baixar', rotulo: 'Baixar', icone: 'baixar' },
];

/** A altura do menu (menu-do-pdf.css): 48 px por opção e 6 px em cima e embaixo. */
const ALTURA = OPCOES.length * 48 + 12;
const LARGURA = 224;

const SUPORTA_POPOVER = typeof HTMLElement !== 'undefined' && 'showPopover' in HTMLElement.prototype;

let proximo = 0;

/**
 * O PDF do relatório num botão só: o botão (com appAbreMenuDoPdf) abre este menu com imprimir, abrir
 * (numa aba nova) e baixar. O menu sobe para a camada de cima da tela (popover), por cima do painel do
 * líder, preso ao botão (embaixo dele; em cima, se não couber); fecha ao tocar fora, com Esc ou ao
 * escolher. As setas andam pelas opções. Ao abrir, avisa (abriu) para o PDF já começar a ser gerado.
 * Sem popover no navegador, o botão imprime direto, como era antes.
 */
@Component({
  selector: 'app-menu-do-pdf',
  imports: [IconeDev],
  styleUrl: './menu-do-pdf.css',
  host: { class: 'contents' },
  template: `
    <div
      #menu
      [id]="id"
      class="menu-pdf"
      popover="auto"
      role="menu"
      [attr.aria-label]="rotulo()"
      (beforetoggle)="antesDeAlternar($event)"
      (toggle)="aoAlternar($event)"
      (keydown)="tecla($event)"
    >
      @for (o of opcoes; track o.id) {
        <button #item type="button" role="menuitem" tabindex="-1" class="menu-pdf-item" (click)="escolher(o.id)">
          <app-icone-dev [nome]="o.icone" [tamanho]="20" />
          {{ o.rotulo }}
        </button>
      }
    </div>
  `,
})
export class MenuDoPdf {
  /** O nome do menu para o leitor de tela ("PDF do relatório de Raquel"). */
  readonly rotulo = input.required<string>();
  readonly abriu = output<void>();
  readonly escolheu = output<EscolhaDoPdf>();

  readonly id = `menu-do-pdf-${++proximo}`;
  readonly suporta = SUPORTA_POPOVER;
  readonly aberto = signal(false);
  /** O botão que abre o menu (a diretiva appAbreMenuDoPdf liga). */
  gatilho: HTMLElement | null = null;

  private readonly documento = inject(DOCUMENT);
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  private readonly itens = viewChildren<ElementRef<HTMLButtonElement>>('item');

  protected readonly opcoes = OPCOES;
  private readonly reposicionar = () => this.posicionar();

  /** O toque no botão sem popover no navegador: imprime, como antes do menu. */
  semMenu(): void {
    if (!this.suporta) this.escolheu.emit('imprimir');
  }

  /** Antes de aparecer, o menu já vai para o lugar (sem piscar no meio da tela). */
  protected antesDeAlternar(evento: Event): void {
    if ((evento as ToggleEvent).newState === 'open') this.posicionar();
  }

  protected aoAlternar(evento: Event): void {
    const aberto = (evento as ToggleEvent).newState === 'open';
    this.aberto.set(aberto);
    const janela = this.documento.defaultView;
    if (aberto) {
      // A rolagem do painel e a tela girando levam o menu junto com o botão.
      janela?.addEventListener('scroll', this.reposicionar, { capture: true, passive: true });
      janela?.addEventListener('resize', this.reposicionar, { passive: true });
      this.itens()[0]?.nativeElement.focus({ preventScroll: true });
      this.abriu.emit();
    } else {
      janela?.removeEventListener('scroll', this.reposicionar, { capture: true });
      janela?.removeEventListener('resize', this.reposicionar);
    }
  }

  protected escolher(escolha: EscolhaDoPdf): void {
    this.fechar();
    this.escolheu.emit(escolha);
  }

  /** ↑ ↓ Início e Fim andam pelas opções; ← e → não passam de líder com o menu aberto; Tab fecha. */
  protected tecla(evento: KeyboardEvent): void {
    const itens = this.itens().map((i) => i.nativeElement);
    const atual = itens.indexOf(this.documento.activeElement as HTMLButtonElement);
    const ultimo = itens.length - 1;
    let destino: number;
    switch (evento.key) {
      case 'ArrowDown':
        destino = atual < 0 || atual === ultimo ? 0 : atual + 1;
        break;
      case 'ArrowUp':
        destino = atual <= 0 ? ultimo : atual - 1;
        break;
      case 'Home':
        destino = 0;
        break;
      case 'End':
        destino = ultimo;
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        evento.preventDefault();
        return;
      case 'Tab':
        this.fechar();
        return;
      default:
        return;
    }
    evento.preventDefault();
    itens[destino]?.focus();
  }

  private fechar(): void {
    const menu = this.menu().nativeElement;
    if (menu.matches(':popover-open')) menu.hidePopover();
    this.gatilho?.focus({ preventScroll: true });
  }

  /**
   * Alinhado ao começo do botão (sem passar da borda da tela), embaixo dele ou, se não couber, em cima.
   * A animação de abrir sai do meio do botão, mesmo quando o menu foi para a esquerda, perto da borda.
   */
  private posicionar(): void {
    const botao = this.gatilho?.getBoundingClientRect();
    if (!botao) return;
    const menu = this.menu().nativeElement;
    const larguraDaTela = this.documento.documentElement.clientWidth;
    const alturaDaTela = this.documento.defaultView?.innerHeight ?? 0;
    const largura = Math.max(botao.width, LARGURA);
    const esquerda = Math.max(8, Math.min(botao.left, larguraDaTela - largura - 8));
    const embaixo = botao.bottom + 6 + ALTURA + 8 <= alturaDaTela || botao.top - 6 - ALTURA < 8;
    const meio = Math.round(Math.min(Math.max(botao.left + botao.width / 2 - esquerda, 0), largura));
    menu.style.left = `${esquerda}px`;
    menu.style.minWidth = `${largura}px`;
    menu.style.top = embaixo ? `${botao.bottom + 6}px` : `${botao.top - 6 - ALTURA}px`;
    menu.style.transformOrigin = `${meio}px ${embaixo ? 'top' : 'bottom'}`;
  }
}

/**
 * O botão que abre o menu do PDF: `<button [appAbreMenuDoPdf]="menu">` ao lado de
 * `<app-menu-do-pdf #menu />`. O botão continua no componente de quem usa (com os estilos de lá); a
 * diretiva liga o popover e diz ao leitor de tela que ele abre um menu.
 */
@Directive({
  selector: 'button[appAbreMenuDoPdf]',
  host: {
    'aria-haspopup': 'menu',
    '[attr.aria-expanded]': 'menu().aberto()',
    '[attr.aria-controls]': 'menu().id',
    '[attr.popovertarget]': 'menu().suporta ? menu().id : null',
    '(click)': 'menu().semMenu()',
  },
})
export class AbreMenuDoPdf implements OnInit {
  readonly menu = input.required<MenuDoPdf>({ alias: 'appAbreMenuDoPdf' });
  private readonly botao = inject<ElementRef<HTMLButtonElement>>(ElementRef);

  ngOnInit(): void {
    this.menu().gatilho = this.botao.nativeElement;
  }
}
