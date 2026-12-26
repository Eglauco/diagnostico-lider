import { Component, inject, input } from '@angular/core';

import { Icone } from '../icone';
import { MensagensDoPortal } from './mensagens-do-portal';

/**
 * Enquanto a primeira leitura não chega às telas de dentro (Nova mensagem, Pedidos, Ajustes): "Abrindo…" ou, se ela
 * falhou, o motivo e o botão de tentar de novo.
 */
@Component({
  selector: 'app-abrindo-ou-erro',
  imports: [Icone],
  template: `
    @if (mensagens.erro(); as e) {
      <div class="c-erro" role="alert">
        <p><app-icone nome="alerta" [tamanho]="20" /> {{ e }}</p>
        <button type="button" class="m-botao m-cinza" (click)="mensagens.carregar(true)">
          Tentar de novo
        </button>
      </div>
    } @else {
      <p class="m-nota" role="status">
        <span class="m-girando" aria-hidden="true"></span> {{ abrindo() }}
      </p>
    }
  `,
  styleUrls: ['./mensagens-base.css', '../comunidade/estados-da-comunidade.css'],
  styles: `
    .c-erro {
      margin-top: 0;
    }
  `,
})
export class AbrindoOuErro {
  readonly abrindo = input.required<string>();

  protected readonly mensagens = inject(MensagensDoPortal);
}
