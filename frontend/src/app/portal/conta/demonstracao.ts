import { Component, inject } from '@angular/core';

import { Icone } from '../icone';
import { ContaPortal } from './conta-portal';

/**
 * Uma conta de demonstração tem as mesmas telas de qualquer outra e diz o que é: a etiqueta, no menu da conta e no Meu perfil, e o
 * aviso, na comunidade, no ranking e nas mensagens. Nas outras contas, os dois não ocupam lugar nenhum. As frases são as do app
 * (app/src/ui/demonstracao.tsx).
 */
@Component({
  selector: 'app-etiqueta-de-demonstracao',
  template: `@if (conta.demonstracao()) {
    <span>Conta de demonstração</span>
  }`,
  styles: `
    :host {
      display: block;
    }
    span {
      display: inline-block;
      margin-top: 8px;
      padding: 5px 10px;
      border: 1px solid rgba(255, 255, 255, 0.45);
      border-radius: 999px;
      color: #fff;
      font: 600 12.5px/1.2 var(--pl-fonte);
    }
  `,
})
export class EtiquetaDeDemonstracao {
  protected readonly conta = inject(ContaPortal);
}

@Component({
  selector: 'app-aviso-de-demonstracao',
  imports: [Icone],
  template: `@if (conta.demonstracao()) {
    <p>
      <app-icone nome="info" [tamanho]="20" [espessura]="1.8" />
      <span
        >Esta é uma conta de demonstração: as pessoas e as conversas que aparecem aqui são
        fictícias.</span
      >
    </p>
  }`,
  styles: `
    :host {
      display: block;
    }
    p {
      display: flex;
      gap: 10px;
      max-width: 46rem;
      margin: 0 0 16px;
      padding: 12px 14px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
      font: 400 14.5px/1.45 var(--pl-fonte);
      text-wrap: pretty;
    }
    app-icone {
      flex: none;
      color: rgba(255, 255, 255, 0.75);
    }
  `,
})
export class AvisoDeDemonstracao {
  protected readonly conta = inject(ContaPortal);
}
