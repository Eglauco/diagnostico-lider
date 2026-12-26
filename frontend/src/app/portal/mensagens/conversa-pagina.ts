import { Component, input } from '@angular/core';

import { ConversaAberta } from './conversa-aberta';

/**
 * /portal-lider/mensagens/{codigo}: a conversa com um líder. Cada pessoa tem a sua tela, criada de novo ao trocar de
 * conversa. ?combinado= abre o "Como foi?", ?mensagem= vai até ela, ?perguntar= responde ao combinado de um colega, e
 * ?tema= e ?post= dizem de onde veio o pedido.
 */
@Component({
  selector: 'app-conversa-pagina',
  imports: [ConversaAberta],
  template: `
    @for (c of [codigo()]; track c) {
      <app-conversa-aberta
        [codigo]="c"
        [combinado]="combinado()"
        [mensagem]="mensagem()"
        [perguntar]="perguntar()"
        [tema]="tema()"
        [post]="post()"
      />
    }
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }
  `,
})
export class ConversaPagina {
  readonly codigo = input.required<string>();
  readonly combinado = input<string>();
  readonly mensagem = input<string>();
  readonly perguntar = input<string>();
  readonly tema = input<string>();
  readonly post = input<string>();
}
