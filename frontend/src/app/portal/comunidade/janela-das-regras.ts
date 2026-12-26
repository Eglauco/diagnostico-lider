import { Component, output } from '@angular/core';

import { Janela } from '../mensagens/janela';
import { BlocosDasRegras } from './blocos-das-regras';

/** As regras da comunidade a qualquer hora, sem sair da página: abre ao entrar na tela, e o foco volta para quem a abriu. */
@Component({
  selector: 'app-janela-das-regras',
  imports: [BlocosDasRegras, Janela],
  template: `<app-janela titulo="Regras da comunidade" (fechou)="fechou.emit()">
    <app-blocos-das-regras />
  </app-janela>`,
})
export class JanelaDasRegras {
  readonly fechou = output<void>();
}
