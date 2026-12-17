import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';

import { Icone } from '../icone';
import { Foto } from './dados-da-loja';
import { ImagemDoItem } from './imagem-do-item';

/**
 * Como as fotos se arrumam a partir de 600 px: com 3 ou mais, a grande e as duas próximas ao lado; com 2, lado a
 * lado; com 1, sozinha. A página do item usa o mesmo arranjo para dar à coluna das fotos a largura exata do mosaico.
 */
export type ArranjoDasFotos = 'tres' | 'duas' | 'uma' | 'nenhuma';

export function arranjoDasFotos(n: number): ArranjoDasFotos {
  return n >= 3 ? 'tres' : n === 2 ? 'duas' : n === 1 ? 'uma' : 'nenhuma';
}

/**
 * As fotos de um item da Store (até 5). No celular, uma galeria de deslizar para o lado, com as miniaturas embaixo;
 * a partir de 600 px, o mosaico com a foto grande e as próximas ao lado, cada uma no seu quadro e sempre inteira.
 *
 * As fotos trocam sozinhas a cada 5 s (a barra embaixo mostra o tempo). Quem pede menos movimento ao sistema começa
 * com a troca parada; o botão liga e desliga. A troca também para com o mouse ou o foco do teclado nas fotos, com a
 * aba escondida e com as fotos fora da tela (como no padrão de carrossel da W3C).
 */
@Component({
  selector: 'app-galeria-do-item',
  imports: [Icone, ImagemDoItem],
  templateUrl: './galeria-do-item.html',
  styleUrl: './galeria-do-item.css',
  host: {
    '[attr.data-arranjo]': 'arranjo()',
    '(document:visibilitychange)': 'aoMudarDeAba()',
  },
})
export class GaleriaDoItem {
  readonly fotos = input.required<Foto[]>();
  /** O selo "Novo" sobre a foto grande. */
  readonly novo = input(false);

  private readonly trilho = viewChild<ElementRef<HTMLElement>>('trilho');
  /** A foto que está na tela. */
  protected readonly fotoAtual = signal(0);
  protected readonly tocando = signal(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  protected readonly sobre = signal(false);
  protected readonly foco = signal(false);
  private readonly oculta = signal(document.hidden);
  private readonly naTela = signal(true);
  protected readonly parada = computed(() => !this.tocando() || this.sobre() || this.foco() || this.oculta() || !this.naTela());
  protected readonly arranjo = computed(() => arranjoDasFotos(this.fotos().length));
  /** As fotos depois da que está na tela (até 2), em roda; com mais de 3, a segunda diz quantas faltam ver. */
  protected readonly proximas = computed(() => {
    const fotos = this.fotos();
    const n = fotos.length;
    const atual = this.fotoAtual();
    return Array.from({ length: Math.max(0, Math.min(2, n - 1)) }, (_, k) => {
      const indice = (atual + k + 1) % n;
      return { indice, foto: fotos[indice], mais: k === 1 ? n - 3 : 0 };
    });
  });

  constructor() {
    // Ao ir de um item para outro (Perto do seu saldo), a galeria volta para a primeira foto.
    effect(() => {
      this.fotos();
      untracked(() => {
        this.fotoAtual.set(0);
        this.trilho()?.nativeElement.scrollTo({ left: 0 });
      });
    });
    // Com as fotos fora da tela (você desceu para os detalhes), a troca para.
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const io = new IntersectionObserver(([e]) => this.naTela.set(e.isIntersecting), { threshold: 0.4 });
      io.observe(host);
      destroy.onDestroy(() => io.disconnect());
    });
  }

  /** Só o mouse pausa ao passar: no celular, um toque na foto não deixa a troca parada. */
  protected aoPassar(e: PointerEvent, sobre: boolean): void {
    if (e.pointerType === 'mouse') this.sobre.set(sobre);
  }

  /** Só o foco do teclado pausa: o clique do mouse numa foto ao lado também a foca, e a troca seguiria parada. */
  protected aoFocar(e: FocusEvent): void {
    this.foco.set(e.target instanceof Element && e.target.matches(':focus-visible'));
  }

  protected aoMudarDeAba(): void {
    this.oculta.set(document.hidden);
  }

  /** No fim da barra, a próxima foto (da última, volta para a primeira). */
  protected avancar(): void {
    const n = this.fotos().length;
    const trilho = this.trilho()?.nativeElement;
    if (n < 2 || !trilho) return;
    this.irPara(trilho, (this.fotoAtual() + 1) % n);
  }

  protected aoRolar(trilho: HTMLElement): void {
    this.fotoAtual.set(Math.round(trilho.scrollLeft / Math.max(1, trilho.clientWidth)));
  }

  protected irPara(trilho: HTMLElement, i: number): void {
    const suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    trilho.scrollTo({ left: i * trilho.clientWidth, behavior: suave ? 'smooth' : 'auto' });
    this.fotoAtual.set(i);
  }
}
