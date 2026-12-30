import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { diaDoPlano } from '../../compartilhado/planos';
import { PlanosDoPortal } from '../planos/planos-do-portal';

/** O plano no Meu perfil: qual é, como está e o caminho para cuidar dele. A equipe e os mentores não têm um, e não veem o cartão. */
@Component({
  selector: 'app-plano-do-perfil',
  imports: [RouterLink],
  template: `
    @if (planos.temMeuPlano()) {
      <section class="j-cartao" aria-labelledby="plano-do-perfil">
        <h2 id="plano-do-perfil" class="j-sobre">Plano</h2>
        <p class="j-texto">{{ frase() }}</p>
        <div class="j-acoes">
          <a class="j-botao j-botao-cinza" routerLink="/portal-lider/meu-plano">Ver Meu plano</a>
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
export class PlanoDoPerfil {
  protected readonly planos = inject(PlanosDoPortal);

  protected readonly frase = computed(() => {
    const p = this.planos.plano();
    if (!p) return '';
    const ate = p.ate ? diaDoPlano(p.ate) : null;
    switch (p.situacao) {
      case 'ATRASADA':
        return `${p.pago}: o último pagamento não foi aprovado. Atualize a forma de pagamento${ate ? ` até ${ate}` : ''}.`;
      case 'SUSPENSA':
        return `${p.pago}, em pausa: o pagamento não foi aprovado. Atualize a forma de pagamento para voltar a assistir a tudo.`;
      case 'CANCELADA':
        return `${p.pago}${ate ? `, até ${ate}` : ''}. Depois, sua conta continua no plano gratuito.`;
      case 'ATIVA':
        return `${p.pago}: todos os conteúdos abertos. A assinatura renova sozinha, e você cancela quando quiser.`;
      default:
        return p.completo
          ? `${p.nome}: a equipe abriu todos os conteúdos para você${ate ? `, até ${ate}` : ''}.`
          : `${p.nome}: você assiste aos conteúdos abertos e usa tudo do portal.`;
    }
  });
}
