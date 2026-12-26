import { Component, DestroyRef, effect, ElementRef, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { semMovimento } from '../../compartilhado/util';

/** Uma parte da página do mentor: o id da seção, o nome no índice e quantos itens ela tem (nulo: não conta). */
export interface ParteDaPagina {
  id: string;
  nome: string;
  total: number | null;
}

/** Até quando o toque num item segura o destaque nele, se o navegador não avisar que a rolagem acabou. */
const ROLAGEM_LONGA = 1200;
/** O cabeçalho do portal (no celular estreito ele tem 64 px). */
const ALTURA_DO_CABECALHO = 76;

/**
 * O índice da página do mentor (Conteúdos, Dúvidas, Comunidade, Sobre), fixo no alto enquanto a pessoa rola. Não são
 * abas: tudo está na mesma página, e o toque só desce até a parte. O item da parte que está na tela fica marcado. No
 * celular ele toma o lugar do cabeçalho; no computador, fica embaixo dele.
 */
@Component({
  selector: 'app-mentor-indice',
  imports: [RouterLink],
  template: `
    <nav aria-label="Partes desta página">
      @for (p of partes(); track p.id) {
        <a
          [routerLink]="[]"
          [fragment]="p.id"
          queryParamsHandling="preserve"
          [replaceUrl]="true"
          [state]="manter"
          [class.atual]="p.id === atual()"
          [attr.aria-current]="p.id === atual() ? 'true' : null"
          (click)="ir(p.id)"
        >
          {{ p.nome }}
          @if (p.total !== null) {
            <span class="total">{{ numero(p.total) }}</span>
          }
        </a>
      }
    </nav>
  `,
  styles: `
    :host {
      position: sticky;
      top: 76px;
      z-index: 20;
      display: block;
      margin-top: 8px;
      border-bottom: 1px solid var(--pl-linha);
      background: var(--pl-fundo);
    }
    nav {
      display: flex;
      gap: 6px;
      padding: 8px calc(var(--pl-margem) - 8px);
      overflow-x: auto;
      scrollbar-width: none;
    }
    a {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 8px;
      min-height: 48px;
      padding: 0 18px;
      border-radius: 999px;
      color: var(--pl-texto-2);
      font-size: 16px;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
      transition:
        background-color 150ms,
        color 150ms;
    }
    a:hover {
      color: #fff;
    }
    a:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -2px;
    }
    a.atual {
      background: #fff;
      color: #0b0b0c;
    }
    a.atual:focus-visible {
      outline-color: #0b0b0c;
      outline-offset: -5px;
    }
    .total {
      font-size: 13px;
      font-variant-numeric: tabular-nums;
      opacity: 0.68;
    }
    @media (max-width: 799px) {
      :host {
        top: 0;
      }
      /* Ao encostar no cabeçalho ele passa por cima; longe dele, os menus do cabeçalho abrem por cima do índice. */
      :host(.preso) {
        z-index: 31;
      }
      nav {
        justify-content: space-between;
        gap: 0;
        padding: 8px 10px;
      }
      a {
        padding: 0 12px;
        font-size: 14.5px;
      }
      .total {
        display: none;
      }
    }
    /* Aqui o cabeçalho ainda tem 76 px: o índice cobre ele todo. */
    @media (min-width: 600px) and (max-width: 799px) {
      nav {
        justify-content: flex-start;
        gap: 6px;
        padding: 14px calc(var(--pl-margem) - 8px);
      }
    }
    @media (max-width: 374px) {
      a {
        padding: 0 9px;
        font-size: 14px;
      }
    }
  `,
  host: { '[class.preso]': 'preso()' },
})
export class MentorIndice {
  readonly partes = input.required<ParteDaPagina[]>();

  protected readonly numero = numero;
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly atual = signal<string | null>(null);
  protected readonly preso = signal(false);

  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Enquanto a página desce até a parte tocada, o destaque fica nela (não passa pelas do caminho). */
  private segurando: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    let quadro = 0;
    const medirJa = () => {
      quadro = 0;
      this.medir();
    };
    const medir = () => {
      quadro ||= requestAnimationFrame(medirJa);
    };
    const parou = () => this.soltar();
    addEventListener('scroll', medir, { passive: true });
    addEventListener('resize', medir, { passive: true });
    addEventListener('scrollend', parou);
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(quadro);
      clearTimeout(this.segurando);
      removeEventListener('scroll', medir);
      removeEventListener('resize', medir);
      removeEventListener('scrollend', parou);
    });
    effect(() => {
      this.partes();
      medir();
    });
  }

  /** Desce até a parte e leva o foco para ela (o teclado e o leitor de tela continuam dali). */
  ir(id: string): void {
    const parte = document.getElementById(id);
    if (!parte) return;
    clearTimeout(this.segurando);
    this.segurando = setTimeout(() => this.soltar(), ROLAGEM_LONGA);
    this.atual.set(id);
    parte.scrollIntoView({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'start' });
    parte.focus({ preventScroll: true });
  }

  private soltar(): void {
    clearTimeout(this.segurando);
    this.segurando = undefined;
  }

  private medir(): void {
    const caixa = this.elemento.getBoundingClientRect();
    this.preso.set(caixa.top < ALTURA_DO_CABECALHO);
    if (this.segurando !== undefined) return;
    const partes = this.partes();
    // A linha de leitura: um pouco abaixo do índice. A última parte que passou dela é a que a pessoa está vendo.
    const linha = caixa.bottom + 40;
    let atual = partes[0]?.id ?? null;
    for (const p of partes) {
      const topo = document.getElementById(p.id)?.getBoundingClientRect().top;
      if (topo !== undefined && topo <= linha) atual = p.id;
    }
    this.atual.set(atual);
  }
}
