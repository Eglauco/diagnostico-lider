import { Component } from '@angular/core';

import { EMAIL_DE_CONTATO } from './nomes';

/** O e-mail de contato escrito na tela: quando não cabe na linha, quebra depois do @, e não no meio de uma palavra. */
@Component({
  selector: 'app-email-de-contato',
  template: `{{ caixa }}&#64;<wbr />{{ dominio }}`,
})
export class EmailDeContato {
  private readonly partes = EMAIL_DE_CONTATO.split('@');
  protected readonly caixa = this.partes[0];
  protected readonly dominio = this.partes[1];
}
