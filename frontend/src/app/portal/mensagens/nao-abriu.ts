import { afterNextRender, Component, inject } from '@angular/core';

import { MensagensDoPortal } from './mensagens-do-portal';
import { MesaDaConversa } from './mesa-da-conversa';

/**
 * As janelas da conversa (denunciar, combinado, aula) não chegaram: a internet caiu, ou o site foi atualizado com esta aba
 * aberta. Sem isto, o toque não faria nada.
 */
@Component({ selector: 'app-nao-abriu', template: '' })
export class NaoAbriu {
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly mesa = inject(MesaDaConversa);

  constructor() {
    afterNextRender(() => {
      this.mensagens.dizer('Não deu para abrir agora. Atualize a página e tente de novo.');
      this.mesa.janela.set(null);
    });
  }
}
