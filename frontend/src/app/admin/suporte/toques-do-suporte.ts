import { DOCUMENT, inject, Service } from '@angular/core';

import { Toques } from '../../compartilhado/toques';

export type { Toque } from '../../compartilhado/toques';

/** Para quem atende: "Começar a atender" solta o som e pede a permissão dos avisos. */
@Service()
export class ToquesDoSuporte extends Toques {
  constructor() {
    super(inject(DOCUMENT).defaultView!, 'dl.suporte', {
      titulo: 'É assim que o painel avisa',
      corpo: 'Mesmo com outra janela na frente.',
    });
  }
}
