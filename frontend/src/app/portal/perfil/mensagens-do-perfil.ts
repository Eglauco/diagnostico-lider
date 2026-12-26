import { Component, computed, effect, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MensagensDoPortal } from '../mensagens/mensagens-do-portal';

/**
 * As mensagens no Meu perfil: como estão (ligadas ou desligadas) e o caminho para os ajustes. Quem não tem mensagens não
 * vê o cartão.
 */
@Component({
  selector: 'app-mensagens-do-perfil',
  imports: [RouterLink],
  template: `
    @if (mensagens.disponivel()) {
      <section class="j-cartao" aria-labelledby="mensagens-titulo">
        <h2 id="mensagens-titulo" class="j-sobre">Mensagens</h2>
        <p class="j-texto">{{ frase() }}</p>
        <div class="j-acoes">
          <a class="j-botao j-botao-cinza" routerLink="/portal-lider/mensagens/ajustes"
            >Ajustes das mensagens</a
          >
        </div>
      </section>
    }
  `,
  styleUrls: ['../jornada/jornada-base.css', './perfil.css'],
  styles: `
    :host {
      display: block;
    }
  `,
})
export class MensagensDoPerfil {
  protected readonly mensagens = inject(MensagensDoPortal);

  protected readonly frase = computed(() => {
    switch (this.mensagens.ajustes()?.ligadas) {
      case true:
        return 'Ligadas: os outros líderes podem falar com você. Nos ajustes, você desliga, escolhe os avisos e vê quem bloqueou.';
      case false:
        return 'Desligadas: ninguém manda mensagem para você, e você também não manda. O que já foi conversado continua guardado.';
      default:
        return 'Converse em particular com outros líderes. Você decide se liga, quem entra na conversa e como quer ser avisado.';
    }
  });

  constructor() {
    effect(() => {
      if (this.mensagens.disponivel()) untracked(() => void this.mensagens.carregar());
    });
  }
}
