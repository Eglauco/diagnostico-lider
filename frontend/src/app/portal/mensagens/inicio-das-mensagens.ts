import { Location } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import { Icone } from '../icone';
import { TelaDoPortal } from '../tela';
import { ComQuemFalar } from './com-quem-falar';
import { MensagensDoPortal } from './mensagens-do-portal';
import { DUAS_COLUNAS } from './mensagens-pagina';
import { PrimeiraVez } from './primeira-vez';

/**
 * O lado direito com nenhuma conversa aberta: a primeira vez (ligar as mensagens) ou os assuntos, para começar uma
 * conversa. No celular, os assuntos aparecem na própria lista. Quem não pode começar (desligou as mensagens, está em
 * pausa) não vê o convite: o aviso no alto da lista diz o que fazer.
 */
@Component({
  selector: 'app-inicio-das-mensagens',
  imports: [Icone, PrimeiraVez, ComQuemFalar],
  template: `
    @if (mensagens.ajustes(); as a) {
      @if (a.ligadas === null) {
        <app-primeira-vez (deixou)="voltar()" />
      } @else if (!uma()) {
        @if (mensagens.podeComecar()) {
          <div class="convite">
            <app-com-quem-falar />
          </div>
        } @else if (mensagens.carregada()) {
          <div class="parado">
            <app-icone nome="mensagem" [tamanho]="36" [espessura]="1.5" />
            <p>
              @if (mensagens.conversas().length) {
                Escolha uma conversa ao lado.
              } @else if (a.ligadas) {
                As suas conversas aparecem aqui.
              } @else {
                Quando você ligar as mensagens, os líderes que topam ajudar aparecem aqui.
              }
            </p>
          </div>
        }
      }
    }
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }
    .convite {
      height: 100%;
      padding: clamp(28px, 6vh, 48px) clamp(28px, 4vw, 56px) 32px;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
    }
    .parado {
      display: grid;
      place-content: center;
      justify-items: center;
      gap: 16px;
      height: 100%;
      padding: 32px;
      color: rgba(255, 255, 255, 0.4);
      text-align: center;
    }
    .parado p {
      max-width: 22em;
      margin: 0;
      color: rgba(255, 255, 255, 0.7);
      font-size: 16px;
      line-height: 1.5;
      text-wrap: balance;
    }
  `,
})
export class InicioDasMensagens {
  protected readonly mensagens = inject(MensagensDoPortal);
  private readonly tela = inject(TelaDoPortal);
  private readonly router = inject(Router);
  private readonly lugar = inject(Location);
  protected readonly uma = computed(() => this.tela.largura() < DUAS_COLUNAS);

  /** "Agora não": volta para onde a pessoa estava (ou para o início, se ela abriu o endereço direto). */
  protected voltar(): void {
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) this.lugar.back();
    else void this.router.navigateByUrl('/portal-lider');
  }
}
