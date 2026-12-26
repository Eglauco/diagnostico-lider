import { Component } from '@angular/core';

import { PRECISA_DE_AJUDA } from '../../compartilhado/regras-da-comunidade';

/** Os telefones de ajuda, à vista no pé de toda janela de denúncia. No celular, tocar no número abre a ligação. */
@Component({
  selector: 'app-precisa-de-ajuda',
  template: `<p>
    @for (parte of partes; track $index) {
      @if ($odd) {
        <a [href]="'tel:' + parte">{{ parte }}</a>
      } @else {
        <span>{{ parte }}</span>
      }
    }
  </p>`,
  styles: `
    :host {
      display: block;
    }
    p {
      margin: 0;
      color: rgba(255, 255, 255, 0.78);
      font: 400 13.5px/1.5 var(--pl-fonte);
      text-wrap: pretty;
    }
    a {
      padding: 6px 0;
      color: #fff;
      font-weight: 700;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    a:focus-visible {
      border-radius: 4px;
      outline: 2px solid #fff;
    }
  `,
})
export class PrecisaDeAjuda {
  /** A frase cortada nos números: os pedaços ímpares são os telefones. */
  protected readonly partes = PRECISA_DE_AJUDA.split(/\b(\d{3})\b/);
}
