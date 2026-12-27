import { Component } from '@angular/core';

import { RESPONSAVEL } from './responsavel';

/**
 * Quem oferece o serviço e responde pelos dados, para o meio de uma frase ("Quem decide sobre os seus dados é a …"), com o que já se sabe:
 * a razão social e o endereço entram quando forem preenchidos em responsavel.ts. O CNPJ nunca quebra no fim da linha.
 */
@Component({
  selector: 'app-quem-responde',
  template: `{{ antes }}<strong>{{ nome }}</strong
    >, CNPJ <span class="whitespace-nowrap">{{ cnpj }}</span>{{ depois }}`,
})
export class QuemResponde {
  private readonly r = RESPONSAVEL;
  protected readonly antes = this.r.razaoSocial ? '' : 'empresa responsável pela ';
  protected readonly nome = this.r.razaoSocial || this.r.marca;
  protected readonly cnpj = this.r.cnpj;
  protected readonly depois =
    (this.r.endereco && `, ${this.r.endereco}`) +
    (this.r.razaoSocial && `, dona da marca ${this.r.marca}`);
}
