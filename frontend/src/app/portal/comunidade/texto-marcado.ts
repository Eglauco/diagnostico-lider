import { Component, input } from '@angular/core';

import { Pedaco } from './busca-na-comunidade';

/** Um texto da busca com o que a pessoa digitou em destaque (verde e negrito, sem fundo). */
@Component({
  selector: 'app-texto-marcado',
  template: `@for (p of pedacos(); track $index) {@if (p.marcado) {<mark>{{ p.texto }}</mark>} @else {{{ p.texto }}}}`,
  styles: `
    :host {
      display: inline;
    }
    mark {
      background: none;
      color: #8ee8b0;
      font-weight: 800;
    }
  `,
})
export class TextoMarcado {
  readonly pedacos = input.required<Pedaco[]>();
}
