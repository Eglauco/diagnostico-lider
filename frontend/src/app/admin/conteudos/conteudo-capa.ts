import { Component, computed, DestroyRef, inject, input, linkedSignal, output, signal } from '@angular/core';

import { problemaDe } from '../../api/diagnostico-api';
import { ConteudoDetalhe, ConteudosApi, fotoDeExemplo, urlDaImagem } from './conteudos-api';
import { prepararImagem } from './preparar-imagem';

/**
 * A capa do conteúdo: uma foto deitada, enviada em três tamanhos, com o ponto de foco (um toque na foto
 * ou os controles deslizantes). As prévias mostram como ela fica no cartão, no pôster e no destaque
 * do portal, que cortam a mesma foto em proporções diferentes.
 */
@Component({
  selector: 'app-conteudo-capa',
  styleUrls: ['../admin.css', './conteudos.css'],
  styles: `
    .foto-foco {
      position: relative;
      overflow: hidden;
      border-radius: 18px;
      background: var(--color-nevoa);
      cursor: crosshair;
      touch-action: manipulation;
    }
    .foto-foco img {
      display: block;
      width: 100%;
      height: auto;
    }
    .ponto-foco {
      position: absolute;
      width: 34px;
      height: 34px;
      border: 3px solid #fff;
      border-radius: 50%;
      box-shadow: 0 0 0 2px rgb(15 43 38 / 0.6), 0 6px 16px rgb(0 0 0 / 0.35);
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    .ponto-foco::after {
      content: '';
      position: absolute;
      inset: 11px;
      border-radius: 50%;
      background: #fff;
    }
    .previa {
      overflow: hidden;
      border-radius: 12px;
      background: var(--color-nevoa);
    }
    .previa img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .deslizar {
      width: 100%;
      height: 44px;
      accent-color: var(--color-abeto);
    }
  `,
  template: `
    @let c = conteudo();
    <section class="bloco" aria-labelledby="titulo-capa">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 id="titulo-capa" class="bloco-titulo">Capa</h2>
          <p class="ajuda mt-1">Uma foto deitada, de pelo menos 1280 × 720 pixels. Clique ou toque na foto para marcar o que não pode ser cortado.</p>
        </div>
        <label class="botao-pequeno cursor-pointer" [class.opacity-50]="enviando()">
          <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" [disabled]="enviando()" (change)="escolher($event)" />
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5M5 19.5h14" stroke-linecap="round" stroke-linejoin="round" /></svg>
          {{ enviando() ? 'Enviando…' : c.capa ? 'Trocar a capa' : 'Escolher a capa' }}
        </label>
      </div>

      @if (erro(); as e) {
        <p class="erro-campo" role="alert">{{ e }}</p>
      }

      @if (fonte(); as f) {
        <div class="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div>
            <div class="foto-foco" (click)="focarPeloToque($event)">
              <img [src]="f" alt="Capa do conteúdo" />
              @if (c.capa) {
                <span class="ponto-foco" [style.left.%]="foco().x" [style.top.%]="foco().y" aria-hidden="true"></span>
              }
            </div>
            @if (c.capa) {
              <div class="mt-3 grid gap-2 sm:grid-cols-2">
                <label class="text-[13.5px] font-semibold">
                  Ponto de foco, na horizontal
                  <input type="range" min="0" max="100" class="deslizar" [value]="foco().x" (input)="mover('x', $any($event.target).value)" />
                </label>
                <label class="text-[13.5px] font-semibold">
                  Na vertical
                  <input type="range" min="0" max="100" class="deslizar" [value]="foco().y" (input)="mover('y', $any($event.target).value)" />
                </label>
              </div>
            } @else if (c.capaExemplo) {
              <p class="aviso-falta mt-2">Foto de exemplo (Unsplash): troque pela de vocês antes de publicar.</p>
            }
          </div>
          <div class="grid grid-cols-[1fr_0.56fr] gap-3 self-start">
            <figure class="col-span-2">
              <div class="previa aspect-[21/9]"><img [src]="f" alt="" [style.object-position]="posicao()" /></div>
              <figcaption class="mt-1 text-[12.5px] text-abeto-2">Destaque do topo</figcaption>
            </figure>
            <figure>
              <div class="previa aspect-video"><img [src]="f" alt="" [style.object-position]="posicao()" /></div>
              <figcaption class="mt-1 text-[12.5px] text-abeto-2">Cartão</figcaption>
            </figure>
            <figure>
              <div class="previa aspect-[2/3]"><img [src]="f" alt="" [style.object-position]="posicao()" /></div>
              <figcaption class="mt-1 text-[12.5px] text-abeto-2">Pôster</figcaption>
            </figure>
          </div>
        </div>
        @if (c.capa) {
          <button type="button" class="botao-pequeno perigo mt-4" [disabled]="enviando()" (click)="remover()">Tirar a capa</button>
        }
      } @else {
        <div class="mt-4 grid aspect-video max-w-xl place-items-center rounded-2xl border-2 border-dashed border-linha bg-nevoa-2 text-center">
          <p class="px-6 text-[15px] text-abeto-2">Sem capa ainda. Ela aparece no cartão, no destaque e na página do conteúdo.</p>
        </div>
      }
    </section>
  `,
})
export class ConteudoCapa {
  readonly conteudo = input.required<ConteudoDetalhe>();
  readonly mudou = output<ConteudoDetalhe>();

  private readonly api = inject(ConteudosApi);
  private relogio: ReturnType<typeof setTimeout> | undefined;

  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly foco = linkedSignal(() => ({ x: this.conteudo().capa?.focoX ?? 50, y: this.conteudo().capa?.focoY ?? 50 }));
  protected readonly posicao = computed(() => `${this.foco().x}% ${this.foco().y}%`);
  protected readonly fonte = computed(() => {
    const c = this.conteudo();
    if (c.capa) return urlDaImagem(c.capa, 1280);
    return c.capaExemplo ? fotoDeExemplo(c.capaExemplo, 1280) : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.relogio));
  }

  protected async escolher(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo) return;
    this.erro.set(null);
    this.enviando.set(true);
    try {
      const imagem = await prepararImagem(arquivo, [640, 1280, 1920], { largura: 1280, altura: 720 }, 'paisagem');
      URL.revokeObjectURL(imagem.url);
      this.mudou.emit(await this.api.enviarCapa(this.conteudo().id, imagem.tamanhos, 50, 50));
    } catch (e) {
      this.erro.set(e instanceof Error ? e.message : (problemaDe(e).detail ?? 'Não deu para enviar a capa. Tente de novo.'));
    } finally {
      this.enviando.set(false);
    }
  }

  protected focarPeloToque(evento: MouseEvent): void {
    if (!this.conteudo().capa) return;
    const caixa = (evento.currentTarget as HTMLElement).getBoundingClientRect();
    const x = Math.round(((evento.clientX - caixa.left) / caixa.width) * 100);
    const y = Math.round(((evento.clientY - caixa.top) / caixa.height) * 100);
    this.foco.set({ x: limitar(x), y: limitar(y) });
    this.salvarFoco();
  }

  protected mover(eixo: 'x' | 'y', valor: string): void {
    this.foco.update((f) => ({ ...f, [eixo]: limitar(Number(valor)) }));
    this.salvarFoco();
  }

  /** O foco vai para o servidor meio segundo depois do último toque. */
  private salvarFoco(): void {
    clearTimeout(this.relogio);
    this.relogio = setTimeout(async () => {
      try {
        this.mudou.emit(await this.api.focarCapa(this.conteudo().id, this.foco().x, this.foco().y));
      } catch (e) {
        this.erro.set(problemaDe(e).detail ?? 'Não deu para guardar o ponto de foco.');
      }
    }, 500);
  }

  protected async remover(): Promise<void> {
    this.erro.set(null);
    this.enviando.set(true);
    try {
      this.mudou.emit(await this.api.removerCapa(this.conteudo().id));
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para tirar a capa.');
    } finally {
      this.enviando.set(false);
    }
  }
}

const limitar = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
