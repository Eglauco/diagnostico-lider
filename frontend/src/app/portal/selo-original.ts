import { Component, input } from '@angular/core';

import { MarcaDaLideranca } from '../compartilhado/marca-da-lideranca';

/** Os conteúdos originais, sobre a foto: o símbolo da marca, de uma cor só, e de quem é o conteúdo. */
@Component({
  selector: 'app-selo-original',
  imports: [MarcaDaLideranca],
  template: `
    <app-marca-da-lideranca aria-hidden="true" [altura]="altura()" [nome]="null" />
    <span>Original Alê Prates</span>
  `,
  styles: `
    :host {
      --marca-luz: currentColor;
      display: inline-flex;
      align-items: center;
      gap: 12px;
      color: #fff;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.14em;
      line-height: 1.3;
      text-transform: uppercase;
      filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.55));
    }
  `,
})
export class SeloOriginal {
  /** A altura do símbolo: 24 ou 32 px. */
  readonly altura = input(32);
}
