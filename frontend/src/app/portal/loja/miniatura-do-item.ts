import { Component, computed, input } from '@angular/core';

import { Icone, NomeDoIcone } from '../icone';
import { COR_DA_STORE, Foto } from './dados-da-loja';
import { ImagemDoItem } from './imagem-do-item';

/** O que a miniatura precisa: o ícone e, se houver, as imagens. */
export interface ParaMiniatura {
  icone: NomeDoIcone;
  fotos?: Foto[];
}

/**
 * A miniatura do item: o ícone no tom da Store, sobre um fundo tingido do mesmo tom. Os itens com imagem
 * mostram a primeira foto.
 */
@Component({
  selector: 'app-miniatura-do-item',
  imports: [Icone, ImagemDoItem],
  template: `
    @if (item().fotos?.[0]; as f) {
      <app-imagem-do-item class="foto" [foto]="f" [recorte]="true" [tamanhos]="tamanho() + 'px'" />
    } @else {
      <app-icone [nome]="item().icone" [tamanho]="icone()" [espessura]="1.8" />
    }
  `,
  host: {
    'aria-hidden': 'true',
    '[style.--cor]': 'cor',
    '[style.width.px]': 'tamanho()',
    '[style.height.px]': 'tamanho()',
    '[style.border-radius.px]': 'tamanho() * 0.26',
  },
  styles: `
    :host {
      display: grid;
      flex: none;
      place-items: center;
      position: relative;
      overflow: hidden;
      background:
        radial-gradient(120% 90% at 85% 10%, color-mix(in srgb, var(--cor) 34%, transparent), transparent 60%),
        color-mix(in srgb, var(--cor) 13%, #17181b);
      color: var(--cor);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cor) 26%, transparent);
    }
    .foto {
      position: absolute;
      inset: 0;
    }
  `,
})
export class MiniaturaDoItem {
  readonly item = input.required<ParaMiniatura>();
  readonly tamanho = input(72);
  protected readonly cor = COR_DA_STORE;
  protected readonly icone = computed(() => Math.round(this.tamanho() * 0.44));
}
