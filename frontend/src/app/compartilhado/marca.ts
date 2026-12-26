import { Component, input } from '@angular/core';

import { IconeDaMarca } from './marca-da-lideranca';

/** O Diagnóstico do Líder, com o ícone da Liderança Adulta. */
@Component({
  selector: 'app-marca',
  imports: [IconeDaMarca],
  host: { class: 'inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-[0.005em] text-abeto' },
  template: `
    <app-icone-da-marca />
    <span [class]="compacta() ? 'sr-only md:not-sr-only' : ''">Diagnóstico do Líder</span>
  `,
})
export class Marca {
  /** Até 768 px mostra só o símbolo (o nome continua disponível para leitores de tela). */
  readonly compacta = input(false);
}
