import { Component, input } from '@angular/core';

import { Foto } from './dados-da-loja';

/**
 * Uma foto do item (4:3, 480 e 1.200 px, na S3). Com `legenda`, a foto é anunciada pelo leitor de tela; sem ela,
 * é decorativa. `recorte` enche o espaço (as miniaturas), cortando as bordas.
 */
@Component({
  selector: 'app-imagem-do-item',
  template: `
    <img
      [src]="foto().src"
      [attr.srcset]="foto().srcset"
      [attr.sizes]="tamanhos()"
      [attr.alt]="legenda() ?? ''"
      [class.recorte]="recorte()"
      loading="lazy"
      decoding="async"
      width="1200"
      height="900"
    />
  `,
  styles: `
    :host {
      display: block;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    img.recorte {
      object-fit: cover;
    }
  `,
})
export class ImagemDoItem {
  readonly foto = input.required<Foto>();
  readonly legenda = input<string | null>(null);
  readonly recorte = input(false);
  /** O tamanho na tela, para o navegador escolher entre 480 e 1200 px. */
  readonly tamanhos = input('(min-width: 900px) 560px, 100vw');
}
