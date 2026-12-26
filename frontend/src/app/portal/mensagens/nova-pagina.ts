import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { AbrindoOuErro } from './abrindo-ou-erro';
import { AvisosDoEstado } from './avisos-do-estado';
import { ComQuemFalar } from './com-quem-falar';
import { MensagensDoPortal } from './mensagens-do-portal';

/** Nova mensagem: procurar um líder pelo nome ou pelo assunto em que ele topa ajudar. */
@Component({
  selector: 'app-nova-pagina',
  imports: [RouterLink, Icone, AvisosDoEstado, ComQuemFalar, AbrindoOuErro],
  template: `
    <header class="m-topo">
      <a
        class="m-icone m-volta"
        routerLink="/portal-lider/mensagens"
        aria-label="Voltar para as mensagens"
      >
        <app-icone nome="voltar" [tamanho]="24" [espessura]="1.8" />
      </a>
      <h2>Nova mensagem</h2>
    </header>
    <div class="rolagem">
      <div class="miolo">
        @if (mensagens.ajustes(); as a) {
          @if (mensagens.podeComecar() || a.ligadas === null) {
            <app-com-quem-falar [comBusca]="true" />
          } @else {
            <app-avisos-do-estado />
          }
        } @else {
          <app-abrindo-ou-erro abrindo="Abrindo…" />
        }
      </div>
    </div>
  `,
  styleUrls: ['./mensagens-base.css', './tela-de-dentro.css'],
  styles: `
    .miolo {
      max-width: 860px;
    }
  `,
})
export class NovaPagina {
  protected readonly mensagens = inject(MensagensDoPortal);
}
