import { Component, computed, input, model } from '@angular/core';

import { CENTRALIZADO, Enquadramento, FotoAberta, recorteDe } from '../recorte/recortar-foto';
import { RecorteDaFoto } from '../recorte/recorte-da-foto';

/**
 * O enquadramento de uma foto da Loja: a moldura 4:3 da galeria e, ao lado, o recorte quadrado do cartão, que
 * pega o meio da foto.
 */
@Component({
  selector: 'app-fotos-recorte',
  imports: [RecorteDaFoto],
  template: `
    <app-recorte-da-foto
      legenda="Na galeria do item (4:3)"
      [foto]="foto()"
      [(enquadramento)]="enquadramento"
    >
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
          No cartão da Loja (o meio da foto)
        </figcaption>
      </figure>
    </app-recorte-da-foto>
  `,
  styles: `
    :host {
      display: block;
    }
    .quadrado {
      position: relative;
      aspect-ratio: 1;
      overflow: hidden;
      border-radius: 14px;
      background: var(--color-nevoa);
      box-shadow: inset 0 0 0 1px var(--color-linha);
    }
    img {
      position: absolute;
      max-width: none;
      height: auto;
    }
  `,
})
export class FotosRecorte {
  readonly foto = input.required<FotoAberta>();
  readonly enquadramento = model<Enquadramento>(CENTRALIZADO);

  /** O quadrado do cartão: o meio do recorte, da altura dele. */
  protected readonly cartao = computed(() => {
    const f = this.foto();
    const r = recorteDe(f, this.enquadramento());
    const x = r.x + (r.largura - r.altura) / 2;
    return {
      largura: (f.largura / r.altura) * 100,
      esquerda: (-x / r.altura) * 100,
      topo: (-r.y / r.altura) * 100,
    };
  });
}
