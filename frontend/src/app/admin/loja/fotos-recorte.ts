import { Component, computed, ElementRef, input, model, viewChild } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import {
  CENTRALIZADO,
  Enquadramento,
  FotoAberta,
  LARGURA_IDEAL,
  limitar,
  recorteDe,
  zoomMaximo,
} from './fotos-do-item';

/** Quanto as setas movem o recorte: 4% do que aparece (com Shift, 1%). */
const PASSO = 0.04;
const PASSO_FINO = 0.01;
const PASSO_DO_ZOOM = 0.1;

/**
 * O enquadramento de uma foto nova: a moldura 4:3 da galeria, onde a foto é arrastada para escolher o que
 * aparece; o controle de aproximar; "Centralizar"; e o recorte quadrado do cartão, que pega o meio da foto.
 * Pelo teclado, as setas movem e + e − aproximam.
 */
@Component({
  selector: 'app-fotos-recorte',
  template: `
    <div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_112px] sm:items-start">
      <figure>
        <div
          #moldura
          class="moldura"
          (pointerdown)="apontar($event)"
          (pointermove)="arrastar($event)"
          (pointerup)="soltar($event)"
          (pointercancel)="soltar($event)"
          (wheel)="rodinha($event)"
        >
          <img
            [src]="foto().previa"
            alt=""
            draggable="false"
            [style.width.%]="galeria().largura"
            [style.left.%]="galeria().esquerda"
            [style.top.%]="galeria().topo"
          />
          <span class="tercos" aria-hidden="true"></span>
          <button
            type="button"
            class="tecla"
            [attr.aria-label]="
              'Enquadramento da foto, ' +
              porcento() +
              ' de aproximação. Use as setas para mover a foto e as teclas mais e menos para aproximar.'
            "
            (keydown)="tecla($event)"
          ></button>
        </div>
        <figcaption class="mt-1.5 text-[12.5px] text-abeto-2">Na galeria do item (4:3)</figcaption>
      </figure>
      <figure class="w-[112px]">
        <div class="quadrado" aria-hidden="true">
          <img
            [src]="foto().previa"
            alt=""
            draggable="false"
            [style.width.%]="cartao().largura"
            [style.left.%]="cartao().esquerda"
            [style.top.%]="cartao().topo"
          />
        </div>
        <figcaption class="mt-1.5 text-[12.5px] leading-snug text-abeto-2">
          No cartão da Store (o meio da foto)
        </figcaption>
      </figure>
    </div>

    <p class="ajuda mt-3">
      {{ computador ? 'Arraste a foto' : 'Arraste a foto com o dedo' }} para escolher o que aparece
      na moldura.
    </p>

    <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <label for="zoom-da-foto" class="text-[15px] font-semibold">Aproximar</label>
      <input
        #campoZoom
        id="zoom-da-foto"
        type="range"
        min="1"
        step="0.01"
        class="h-12 min-w-0 flex-1 accent-[var(--color-abeto)]"
        [max]="maximo()"
        [disabled]="maximo() <= 1"
        [value]="enquadramento().zoom"
        [attr.aria-valuetext]="porcento()"
        aria-describedby="zoom-da-foto-ajuda"
        (input)="aproximar(+campoZoom.value)"
      />
      <button type="button" class="botao-pequeno" (click)="enquadramento.set(centro)">
        Centralizar
      </button>
    </div>
    <p id="zoom-da-foto-ajuda" class="sr-only">
      {{
        maximo() <= 1
          ? 'Esta foto não dá para aproximar sem ficar borrada.'
          : 'Até ' + porcentoMaximo() + '.'
      }}
    </p>
    @if (maximo() <= 1) {
      <p class="mt-1 text-[13.5px] text-abeto-2">
        Esta foto não dá para aproximar sem ficar borrada.
      </p>
    }
    @if (estreita(); as largura) {
      <p class="mt-2 text-[13.5px] leading-snug text-[#855300]">
        O recorte fica com {{ numero(largura) }} px de largura, abaixo de {{ numero(ideal) }}: na
        galeria do computador a foto pode ficar um pouco borrada.
      </p>
    }
  `,
  styleUrls: ['../conteudos/conteudos.css'],
  styles: `
    :host {
      display: block;
    }
    .moldura,
    .quadrado {
      position: relative;
      overflow: hidden;
      border-radius: 14px;
      background: var(--color-nevoa);
      box-shadow: inset 0 0 0 1px var(--color-linha);
    }
    .moldura {
      aspect-ratio: 4 / 3;
      cursor: grab;
      touch-action: none;
      user-select: none;
    }
    .moldura:active {
      cursor: grabbing;
    }
    .quadrado {
      aspect-ratio: 1;
    }
    img {
      position: absolute;
      max-width: none;
      height: auto;
      pointer-events: none;
      user-select: none;
    }
    /* As linhas dos terços ajudam a enquadrar; somem quando a moldura não está em uso. */
    .tercos {
      position: absolute;
      inset: 0;
      background:
        linear-gradient(
          to right,
          transparent calc(33.33% - 0.5px),
          rgb(255 255 255 / 0.7) calc(33.33% - 0.5px) calc(33.33% + 0.5px),
          transparent calc(33.33% + 0.5px) calc(66.66% - 0.5px),
          rgb(255 255 255 / 0.7) calc(66.66% - 0.5px) calc(66.66% + 0.5px),
          transparent calc(66.66% + 0.5px)
        ),
        linear-gradient(
          to bottom,
          transparent calc(33.33% - 0.5px),
          rgb(255 255 255 / 0.7) calc(33.33% - 0.5px) calc(33.33% + 0.5px),
          transparent calc(33.33% + 0.5px) calc(66.66% - 0.5px),
          rgb(255 255 255 / 0.7) calc(66.66% - 0.5px) calc(66.66% + 0.5px),
          transparent calc(66.66% + 0.5px)
        );
      opacity: 0;
      pointer-events: none;
      transition: opacity 160ms;
    }
    .moldura:hover .tercos,
    .moldura:active .tercos,
    .moldura:has(.tecla:focus-visible) .tercos {
      opacity: 1;
    }
    .tecla {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      cursor: inherit;
    }
    .tecla:focus-visible {
      outline: 3px solid var(--color-abeto);
      outline-offset: -3px;
    }
  `,
})
export class FotosRecorte {
  readonly foto = input.required<FotoAberta>();
  readonly enquadramento = model<Enquadramento>(CENTRALIZADO);

  private readonly moldura = viewChild.required<ElementRef<HTMLElement>>('moldura');
  protected readonly computador = matchMedia('(pointer: fine)').matches;
  protected readonly numero = numero;
  protected readonly ideal = LARGURA_IDEAL;
  protected readonly centro = CENTRALIZADO;

  protected readonly maximo = computed(() => zoomMaximo(this.foto()));
  protected readonly recorte = computed(() => recorteDe(this.foto(), this.enquadramento()));
  protected readonly porcento = computed(
    () => `${Math.round(limitar(this.foto(), this.enquadramento()).zoom * 100)}%`,
  );
  protected readonly porcentoMaximo = computed(() => `${Math.round(this.maximo() * 100)}%`);

  /** A foto inteira dentro da moldura 4:3: a largura e o deslocamento em % da moldura. */
  protected readonly galeria = computed(() => {
    const f = this.foto();
    const r = this.recorte();
    return {
      largura: (f.largura / r.largura) * 100,
      esquerda: (-r.x / r.largura) * 100,
      topo: (-r.y / r.altura) * 100,
    };
  });

  /** O quadrado do cartão: o meio do recorte, da altura dele. */
  protected readonly cartao = computed(() => {
    const f = this.foto();
    const r = this.recorte();
    const x = r.x + (r.largura - r.altura) / 2;
    return {
      largura: (f.largura / r.altura) * 100,
      esquerda: (-x / r.altura) * 100,
      topo: (-r.y / r.altura) * 100,
    };
  });

  /** A largura do recorte, quando fica abaixo da ideal. */
  protected readonly estreita = computed(() => {
    const l = Math.round(this.recorte().largura);
    return l < LARGURA_IDEAL ? l : null;
  });

  private arraste: {
    id: number;
    x: number;
    y: number;
    inicio: Enquadramento;
    escala: number;
  } | null = null;

  protected apontar(evento: PointerEvent): void {
    if (evento.button !== 0) return;
    const moldura = this.moldura().nativeElement;
    const caixa = moldura.getBoundingClientRect();
    moldura.setPointerCapture?.(evento.pointerId);
    // Quantos pixels da foto cabem em cada pixel da tela.
    this.arraste = {
      id: evento.pointerId,
      x: evento.clientX,
      y: evento.clientY,
      inicio: this.enquadramento(),
      escala: this.recorte().largura / caixa.width,
    };
  }

  protected arrastar(evento: PointerEvent): void {
    const a = this.arraste;
    if (!a || a.id !== evento.pointerId) return;
    const f = this.foto();
    this.mover({
      ...a.inicio,
      x: a.inicio.x - ((evento.clientX - a.x) * a.escala) / f.largura,
      y: a.inicio.y - ((evento.clientY - a.y) * a.escala) / f.altura,
    });
  }

  protected soltar(evento: PointerEvent): void {
    if (this.arraste?.id !== evento.pointerId) return;
    this.arraste = null;
    this.moldura().nativeElement.releasePointerCapture?.(evento.pointerId);
  }

  /** O gesto de pinça do touchpad (Ctrl + rodinha) aproxima; a rodinha sozinha continua rolando a janela. */
  protected rodinha(evento: WheelEvent): void {
    if (!evento.ctrlKey) return;
    evento.preventDefault();
    this.aproximar(this.enquadramento().zoom * Math.exp(-evento.deltaY / 200));
  }

  protected aproximar(zoom: number): void {
    this.mover({ ...this.enquadramento(), zoom });
  }

  protected tecla(evento: KeyboardEvent): void {
    const e = this.enquadramento();
    const r = this.recorte();
    const f = this.foto();
    const passo = evento.shiftKey ? PASSO_FINO : PASSO;
    const dx = (r.largura * passo) / f.largura;
    const dy = (r.altura * passo) / f.altura;
    const novos: Record<string, Enquadramento> = {
      ArrowLeft: { ...e, x: e.x - dx },
      ArrowRight: { ...e, x: e.x + dx },
      ArrowUp: { ...e, y: e.y - dy },
      ArrowDown: { ...e, y: e.y + dy },
      '+': { ...e, zoom: e.zoom + PASSO_DO_ZOOM },
      '=': { ...e, zoom: e.zoom + PASSO_DO_ZOOM },
      '-': { ...e, zoom: e.zoom - PASSO_DO_ZOOM },
    };
    const novo = novos[evento.key];
    if (!novo) return;
    evento.preventDefault();
    this.mover(novo);
  }

  private mover(e: Enquadramento): void {
    this.enquadramento.set(limitar(this.foto(), e));
  }
}
