import { Component, computed, DestroyRef, ElementRef, inject, input, model, signal, viewChild } from '@angular/core';

import { posicaoDaFoto, veuDaApresentacao } from '../../compartilhado/foto-fundo';
import { FundoEmpresa, LogoEmpresa, TemaMarca } from '../../compartilhado/tema-marca';
import { FotoPreparada, prepararFundo } from './preparar-fundo';

export interface Foco {
  x: number;
  y: number;
}

/** O que mudou na foto (vai para o servidor quando o formulário for salvo). */
export type MudancaFundo =
  | { tipo: 'nova'; foto: FotoPreparada; foco: Foco }
  | { tipo: 'foco'; foco: Foco }
  | { tipo: 'remover' }
  | null;

const PASSO_TECLADO = 4;

/**
 * O que a foto pede: o tamanho ideal (para pedir ao cliente), o mínimo que não fica borrado e o texto pronto do
 * pedido. A apresentação é 16 por 9 (o telão e o notebook); no celular em pé a foto é cortada pelo foco.
 */
const ESPEC = {
  titulo: 'Foto da apresentação',
  descricao:
    'Aparece na capa e no resumo da apresentação para a diretoria, por trás do título e com um véu na cor da marca. Uma foto da empresa (fachada, equipe, uma obra) faz a diretoria reconhecer a casa.',
  ideal: '2400 × 1350 px',
  formato: 'deitada (16 por 9, como o telão)',
  minimo: { largura: 1600, altura: 900 },
  rotuloMinimo: '1600 × 900 px',
  pedido:
    'Foto para a apresentação do Diagnóstico do Líder à diretoria: deitada, 2400 × 1350 pixels (no mínimo 1600 × 900), em JPG ou PNG. Pode ser a fachada, a equipe ou uma obra, com o principal no centro e sem textos por cima.',
  enviar: 'Enviar a foto da apresentação',
} as const;

/**
 * A foto da apresentação para a diretoria (desde 21/12/2026 a única foto da empresa: a do topo era do Portal do
 * Gestor, que saiu): o tamanho ideal para pedir ao cliente, enviar a foto, tocar ou arrastar nela para escolher o
 * ponto que fica sempre à vista (o foco) e ver na hora como fica cortada no telão e no celular, já com o véu.
 */
@Component({
  selector: 'app-campo-fundo',
  host: { class: 'block' },
  template: `
    <p class="text-[15px] font-semibold" id="foto-rotulo">{{ espec.titulo }}</p>
    <p class="mt-1 text-[14px] text-abeto-2">{{ espec.descricao }}</p>

    <!-- O tamanho ideal, para pedir ao cliente do jeito certo. -->
    <div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-nevoa-2 px-3.5 py-2.5 ring-1 ring-linha/70">
      <svg class="shrink-0 text-abeto-2" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <rect x="2.5" y="6" width="19" height="12" rx="2" />
      </svg>
      <p class="min-w-0 flex-[1_1_14rem] text-[14px] leading-snug">
        Tamanho ideal: <strong class="font-semibold tabular-nums">{{ espec.ideal }}</strong>, {{ espec.formato }}.
        <span class="text-abeto-2">Mínimo {{ espec.rotuloMinimo }}. JPG ou PNG.</span>
      </p>
      <button type="button" class="min-h-12 rounded-full px-3 text-[14px] font-semibold text-abeto underline lg:min-h-10 decoration-linha underline-offset-4 hover:decoration-abeto" (click)="copiarPedido()">
        {{ pedidoCopiado() ? 'Pedido copiado' : 'Copiar o pedido para o cliente' }}
      </button>
    </div>

    @if (exibida(); as foto) {
      <div class="mt-3 rounded-[20px] bg-white p-3 ring-1 ring-linha sm:p-4">
        <!-- A foto inteira: tocar ou arrastar escolhe o ponto de foco. -->
        <div
          #area
          class="area-foco relative mx-auto overflow-hidden rounded-[14px]"
          [style.aspect-ratio]="foto.largura + ' / ' + foto.altura"
          [style.width]="'min(100%, ' + larguraMaxima(foto) + 'px)'"
          (pointerdown)="apontar($event)"
          (pointermove)="arrastar($event)"
          (pointerup)="soltar($event)"
          (pointercancel)="soltar($event)"
        >
          <img [src]="foto.url" class="pointer-events-none block size-full object-cover" alt="" draggable="false" />
          <button
            type="button"
            class="mira"
            [style.left.%]="foto.foco.x"
            [style.top.%]="foto.foco.y"
            [attr.aria-label]="'Ponto de foco: ' + foto.foco.x + '% da esquerda e ' + foto.foco.y + '% do topo. Use as setas para mover.'"
            aria-describedby="foto-dica"
            (keydown)="tecla($event)"
            (pointerdown)="$event.stopPropagation(); apontar($event)"
          ></button>
        </div>
        <p id="foto-dica" class="mt-2.5 flex items-center gap-2 text-[13px] leading-snug text-abeto-2">
          <svg class="shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke-linecap="round" /></svg>
          {{ computador ? 'Clique ou arraste' : 'Toque' }} na foto no que precisa ficar sempre à vista (um rosto, a fachada, a logo da obra).
        </p>

        <!-- Como fica cortada em cada lugar, com o véu na cor da marca. -->
        <div class="mx-auto mt-4 grid max-w-[30rem] grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)] items-end gap-2.5">
          <figure>
            <div class="miniatura" style="aspect-ratio: 16 / 9" [style.background]="fundoDaTela()">
              <img class="foto" [src]="foto.url" alt="" [style.object-position]="posicao()" />
              <i class="veu" [style.background]="veu()"></i>
              <span class="absolute top-[12%] left-[7%] flex max-w-[60%] items-center gap-1.5">
                <span class="grid size-5 shrink-0 place-items-center overflow-hidden rounded-md bg-white p-0.5 text-[7px] font-bold" [style.color]="tema().acao">@if (logo(); as lg) {<img class="block size-full object-contain" [src]="lg.url" alt="" />} @else {{{ sigla() }}}</span>
                <span class="display line-clamp-1 text-[10px] font-bold text-white">{{ nome() || 'Nome da empresa' }}</span>
              </span>
              <span class="absolute bottom-[18%] left-[7%] block w-[52%]">
                <span class="block h-1 w-[38%] rounded-full" [style.background]="tema().destaque"></span>
                <span class="mt-1.5 block h-2 w-full rounded-full bg-white"></span>
                <span class="mt-1 block h-2 w-[70%] rounded-full bg-white"></span>
              </span>
            </div>
            <figcaption class="mt-1.5 text-[12px] text-abeto-2">Capa no telão</figcaption>
          </figure>
          <figure>
            <div class="miniatura" style="aspect-ratio: 9 / 16" [style.background]="fundoDaTela()">
              <img class="foto" [src]="foto.url" alt="" [style.object-position]="posicao()" />
              <i class="veu" [style.background]="veu()"></i>
              <span class="absolute top-[8%] left-[12%] grid size-4 place-items-center overflow-hidden rounded bg-white p-px text-[6px] font-bold" [style.color]="tema().acao">@if (logo(); as lg) {<img class="block size-full object-contain" [src]="lg.url" alt="" />} @else {{{ sigla() }}}</span>
              <span class="absolute right-[12%] bottom-[14%] left-[12%] block">
                <span class="block h-1 w-[45%] rounded-full" [style.background]="tema().destaque"></span>
                <span class="mt-1.5 block h-1.5 w-full rounded-full bg-white"></span>
                <span class="mt-1 block h-1.5 w-[70%] rounded-full bg-white"></span>
              </span>
            </div>
            <figcaption class="mt-1.5 text-[12px] text-abeto-2">No celular</figcaption>
          </figure>
        </div>
      </div>

      @if (abaixoDoIdeal(); as aviso) {
        <p class="mt-2 text-[13.5px] text-[#855300]">{{ aviso }}</p>
      }

      <div class="mt-3 flex flex-wrap gap-2">
        <button type="button" class="botao-pequeno" [disabled]="processando()" (click)="escolher()">Trocar</button>
        <button type="button" class="botao-pequeno" [disabled]="processando()" (click)="remover()">Remover</button>
      </div>
      @if (processando()) {
        <p class="mt-2 flex items-center gap-2 text-[14px] text-abeto-2" role="status">
          <span class="size-4 animate-spin rounded-full border-2 border-linha border-t-abeto" aria-hidden="true"></span>
          Preparando a imagem…
        </p>
      }
    } @else {
      <button
        type="button"
        class="zona-fundo mt-3"
        [class.zona-fundo-ativa]="arrastando()"
        aria-describedby="foto-rotulo"
        (click)="escolher()"
        (dragover)="arrastou($event)"
        (dragleave)="arrastando.set(false)"
        (drop)="soltou($event)"
      >
        @if (processando()) {
          <span class="size-6 animate-spin rounded-full border-[3px] border-linha border-t-abeto" aria-hidden="true"></span>
          <span class="text-[15px] font-semibold">Preparando a imagem…</span>
        } @else {
          <svg class="text-abeto-2" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M3.5 8.5A2 2 0 0 1 5.5 6.5h2l1.5-2h6l1.5 2h2a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" stroke-linejoin="round" /><circle cx="12" cy="13" r="3.5" />
          </svg>
          <span class="text-[15px] font-semibold">{{ espec.enviar }}</span>
          <span class="text-[13px] text-abeto-2">
            <span class="hidden sm:inline">Arraste o arquivo para cá ou clique para escolher · </span>JPG, PNG ou WebP
          </span>
          <span class="text-[13px] text-abeto-2">Sem foto, a apresentação fica nas cores da marca.</span>
        }
      </button>
    }

    <input #seletor type="file" class="sr-only" tabindex="-1" aria-hidden="true" accept="image/jpeg,image/png,image/webp,image/avif" (change)="escolheu($event)" />
    <p class="mt-2 min-h-5 text-[14px] font-medium text-travada" aria-live="polite">{{ erro() }}</p>
  `,
  styles: `
    .botao-pequeno {
      display: inline-flex;
      align-items: center;
      min-height: 40px;
      padding: 0 14px;
      border-radius: 999px;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      background: rgb(255 255 255 / 0.6);
      color: var(--color-abeto);
      font-size: 14px;
      font-weight: 600;
    }
    .botao-pequeno:hover {
      background: #fff;
    }
    .zona-fundo {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      width: 100%;
      min-height: 148px;
      padding: 18px;
      border: 1.5px dashed var(--color-abeto-3);
      border-radius: 20px;
      background: rgb(255 255 255 / 0.6);
      text-align: center;
      transition:
        background-color 160ms,
        border-color 160ms;
    }
    .zona-fundo:hover,
    .zona-fundo-ativa {
      border-color: var(--color-abeto);
      background: #fff;
    }

    .area-foco {
      max-height: 320px;
      cursor: crosshair;
      touch-action: none;
      user-select: none;
      background: var(--color-nevoa);
    }
    /* A mira do ponto de foco: um alvo branco com sombra, que se vê em qualquer foto. */
    .mira {
      position: absolute;
      width: 44px;
      height: 44px;
      margin: -22px 0 0 -22px;
      border-radius: 999px;
      border: 3px solid #fff;
      background: radial-gradient(circle, #fff 0 4px, transparent 5px);
      box-shadow:
        0 0 0 1.5px rgb(15 43 38 / 0.55),
        0 6px 18px rgb(0 0 0 / 0.35),
        inset 0 0 0 1.5px rgb(15 43 38 / 0.35);
      cursor: grab;
      transition: transform 160ms var(--ease-mola);
    }
    .mira:focus-visible {
      outline: 3px solid var(--color-acao);
      outline-offset: 3px;
    }
    .area-foco:active .mira {
      transform: scale(1.12);
      cursor: grabbing;
    }

    .miniatura {
      position: relative;
      overflow: hidden;
      border-radius: 12px;
      background: var(--color-nevoa);
    }
    .miniatura .foto {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      transition: object-position 240ms var(--ease-mola);
    }
    .miniatura .veu {
      position: absolute;
      inset: 0;
    }
  `,
})
export class CampoFundo {
  /** A foto que já está salva (edição). */
  readonly atual = input<FundoEmpresa | null>(null);
  /** A paleta escolhida: o véu da prévia é a cor da marca de verdade. */
  readonly tema = input.required<TemaMarca>();
  readonly nome = input('');
  readonly sigla = input('');
  readonly logo = input<LogoEmpresa | null>(null);
  readonly mudanca = model<MudancaFundo>(null);

  protected readonly computador = matchMedia('(pointer: fine)').matches;
  protected readonly espec = ESPEC;
  private readonly seletor = viewChild.required<ElementRef<HTMLInputElement>>('seletor');
  private readonly area = viewChild<ElementRef<HTMLElement>>('area');
  private arrastandoFoco = false;

  protected readonly preparada = computed(() => {
    const m = this.mudanca();
    return m?.tipo === 'nova' ? m.foto : null;
  });

  /** A foto na tela: a nova (ainda não salva), a salva com o foco novo, ou nenhuma. */
  protected readonly exibida = computed(() => {
    const m = this.mudanca();
    if (m?.tipo === 'remover') return null;
    if (m?.tipo === 'nova') return { url: m.foto.url, largura: m.foto.largura, altura: m.foto.altura, foco: m.foco };
    const a = this.atual();
    if (!a) return null;
    return { url: a.url, largura: a.largura, altura: a.altura, foco: m?.tipo === 'foco' ? m.foco : { x: a.focoX, y: a.focoY } };
  });
  protected readonly posicao = computed(() => {
    const f = this.exibida()?.foco ?? { x: 50, y: 50 };
    return posicaoDaFoto({ focoX: f.x, focoY: f.y });
  });

  /** Uma foto nova abaixo do tamanho ideal: aceita, mas avisa. */
  protected readonly abaixoDoIdeal = computed(() => {
    const p = this.preparada();
    const min = this.espec.minimo;
    if (!p || (p.largura >= min.largura && p.altura >= min.altura)) return null;
    return `A imagem tem ${p.largura} × ${p.altura} px, abaixo de ${this.espec.rotuloMinimo}: em telas grandes pode ficar um pouco borrada.`;
  });

  protected readonly processando = signal(false);
  protected readonly arrastando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly pedidoCopiado = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.liberar());
  }

  /** O fundo das telas da apresentação (a tinta da marca, mais funda) e o véu por cima da foto, como no telão. */
  protected readonly fundoDaTela = computed(() => `color-mix(in oklab, ${this.tema().tinta} 50%, #000)`);
  protected readonly veu = computed(() => veuDaApresentacao(this.fundoDaTela()));

  /** A foto inteira cabe em até 320 px de altura (uma foto em pé não toma a tela). */
  protected larguraMaxima(foto: { largura: number; altura: number }): number {
    return Math.round((320 * foto.largura) / foto.altura);
  }

  /** O pedido pronto para mandar ao cliente (tamanho, formato e o que evitar). */
  protected async copiarPedido() {
    try {
      await navigator.clipboard.writeText(this.espec.pedido);
      this.pedidoCopiado.set(true);
      setTimeout(() => this.pedidoCopiado.set(false), 2200);
    } catch {
      this.erro.set('Não deu para copiar agora. O tamanho ideal está escrito acima.');
    }
  }

  protected escolher() {
    this.seletor().nativeElement.click();
  }

  protected escolheu(evento: Event) {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (arquivo) void this.processar(arquivo);
  }

  protected arrastou(evento: DragEvent) {
    evento.preventDefault();
    this.arrastando.set(true);
  }

  protected soltou(evento: DragEvent) {
    evento.preventDefault();
    this.arrastando.set(false);
    const arquivo = evento.dataTransfer?.files?.[0];
    if (arquivo) void this.processar(arquivo);
  }

  protected remover() {
    this.liberar();
    this.erro.set(null);
    this.mudanca.set(this.atual() ? { tipo: 'remover' } : null);
  }

  protected apontar(evento: PointerEvent) {
    const area = this.area()?.nativeElement;
    if (!area) return;
    this.arrastandoFoco = true;
    area.setPointerCapture?.(evento.pointerId);
    this.focarEm(evento, area);
  }

  protected arrastar(evento: PointerEvent) {
    const area = this.area()?.nativeElement;
    if (this.arrastandoFoco && area) this.focarEm(evento, area);
  }

  protected soltar(evento: PointerEvent) {
    this.arrastandoFoco = false;
    this.area()?.nativeElement.releasePointerCapture?.(evento.pointerId);
  }

  /** As setas movem o foco de 4 em 4 (com Shift, de 1 em 1). */
  protected tecla(evento: KeyboardEvent) {
    const passo = evento.shiftKey ? 1 : PASSO_TECLADO;
    const atual = this.exibida()?.foco;
    if (!atual) return;
    const mover: Record<string, Foco> = {
      ArrowLeft: { x: atual.x - passo, y: atual.y },
      ArrowRight: { x: atual.x + passo, y: atual.y },
      ArrowUp: { x: atual.x, y: atual.y - passo },
      ArrowDown: { x: atual.x, y: atual.y + passo },
    };
    const novo = mover[evento.key];
    if (!novo) return;
    evento.preventDefault();
    this.definirFoco(novo);
  }

  private focarEm(evento: PointerEvent, area: HTMLElement) {
    const caixa = area.getBoundingClientRect();
    this.definirFoco({
      x: ((evento.clientX - caixa.left) / caixa.width) * 100,
      y: ((evento.clientY - caixa.top) / caixa.height) * 100,
    });
  }

  private definirFoco(bruto: Foco) {
    const foco = { x: Math.round(Math.min(100, Math.max(0, bruto.x))), y: Math.round(Math.min(100, Math.max(0, bruto.y))) };
    const m = this.mudanca();
    if (m?.tipo === 'nova') {
      this.mudanca.set({ ...m, foco });
      return;
    }
    const a = this.atual();
    if (!a) return;
    // De volta ao foco que já está salvo: nada a mandar.
    this.mudanca.set(a.focoX === foco.x && a.focoY === foco.y ? null : { tipo: 'foco', foco });
  }

  private async processar(arquivo: File) {
    this.processando.set(true);
    this.erro.set(null);
    try {
      const foto = await prepararFundo(arquivo);
      this.liberar();
      this.mudanca.set({ tipo: 'nova', foto, foco: { x: 50, y: 50 } });
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : 'Não foi possível usar essa imagem.');
    } finally {
      this.processando.set(false);
    }
  }

  private liberar() {
    const p = this.preparada();
    if (p) URL.revokeObjectURL(p.url);
  }
}
