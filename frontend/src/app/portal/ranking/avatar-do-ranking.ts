import { Component, input } from '@angular/core';

import { Lider } from './dados-do-ranking';

/** A foto (ou a inicial num círculo colorido) de quem está no ranking. Decorativa: o nome vem ao lado. */
@Component({
  selector: 'app-avatar-do-ranking',
  template: `
    @if (lider().foto; as foto) {
      <img [src]="foto" alt="" width="128" height="128" />
    } @else {
      <span [style.background]="lider().cor">{{ lider().inicial }}</span>
    }
  `,
  host: { 'aria-hidden': 'true', '[style.--tamanho.px]': 'tamanho()' },
  styles: `
    :host {
      display: inline-grid;
      flex: none;
      width: var(--tamanho);
      height: var(--tamanho);
      border-radius: 50%;
      overflow: hidden;
    }
    img,
    span {
      grid-area: 1 / 1;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    span {
      display: grid;
      place-items: center;
      color: #fff;
      font-family: var(--pl-fonte-titulo);
      font-size: calc(var(--tamanho) * 0.42);
      font-weight: 700;
      line-height: 1;
    }
  `,
})
export class AvatarDoRanking {
  readonly lider = input.required<Lider>();
  readonly tamanho = input(40);
}
