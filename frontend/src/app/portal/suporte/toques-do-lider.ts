import { DOCUMENT, inject, Service } from '@angular/core';

import { Toques } from '../../compartilhado/toques';

/** Para quem espera: o som quando chega a vez e o aviso do navegador para quem está em outra janela. */
@Service()
export class ToquesDoLider extends Toques {
  constructor() {
    super(inject(DOCUMENT).defaultView!, 'pl.suporte', {
      titulo: 'É assim que vamos avisar',
      corpo: 'Pode deixar esta aba aberta e fazer outra coisa.',
    });
  }
}
