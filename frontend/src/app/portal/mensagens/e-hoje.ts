import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { primeiroNome } from '../catalogo';
import { MensagensDoPortal } from './mensagens-do-portal';
import { diasAte } from './regras-das-mensagens';
import { Subida } from './subida';
import type { Hoje } from './tipos-das-mensagens';

/**
 * O cartão "É hoje": o dia de um combinado chegou. No seu, leva ao "Como foi?"; no da outra pessoa, à conversa com o
 * combinado já citado, para você perguntar.
 */
@Component({
  selector: 'app-e-hoje',
  imports: [RouterLink, Subida],
  template: `
    <article class="cartao">
      <div class="cima">
        <div>
          <p class="sobre">{{ atrasado() ? 'Já passou do dia' : 'É hoje' }}</p>
          <h2>{{ titulo() }}</h2>
        </div>
        <app-subida [ate]="1" [largura]="96" [altura]="62" [ponto]="7" [animar]="true" />
      </div>
      <a
        class="m-botao m-claro"
        [routerLink]="['/portal-lider/mensagens', hoje().codigo]"
        [queryParams]="
          hoje().combinado.meu
            ? { combinado: hoje().combinado.id }
            : { perguntar: hoje().combinado.id }
        "
        (click)="abriu()"
        >{{ hoje().combinado.meu ? 'Contar como foi' : 'Perguntar como foi' }}</a
      >
    </article>
  `,
  styleUrls: ['./mensagens-base.css'],
  styles: `
    :host {
      display: block;
    }
    .cartao {
      margin-bottom: 8px;
      padding: 16px;
      border-radius: 18px;
      background: linear-gradient(135deg, #1d4a33 0%, #1a2420 62%, #1b1d1f 100%);
    }
    .cima {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .cima > div {
      flex: 1;
      min-width: 0;
    }
    .sobre {
      margin: 0 0 6px;
      color: #ff9d86;
      font: 700 12px/1.2 var(--pl-fonte);
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    h2 {
      margin: 0;
      overflow-wrap: anywhere;
      font: 700 17px/1.28 var(--pl-fonte-titulo);
      letter-spacing: -0.005em;
      text-wrap: pretty;
    }
    app-subida {
      flex: none;
      width: 92px;
    }
    .m-botao {
      width: 100%;
      margin-top: 14px;
    }
    @container lista (max-width: 340px) {
      .cima {
        gap: 8px;
      }
      app-subida {
        width: 60px;
      }
    }
  `,
})
export class EHoje {
  readonly hoje = input.required<Hoje>();
  private readonly mensagens = inject(MensagensDoPortal);

  protected abriu(): void {
    const { combinado } = this.hoje();
    if (!combinado.meu) this.mensagens.jaPerguntei(combinado.id);
  }

  protected readonly atrasado = computed(
    () => diasAte(this.hoje().combinado.dia, this.mensagens.agora()) < 0,
  );
  protected readonly titulo = computed(() => {
    const { combinado, nome, pessoa } = this.hoje();
    const texto = combinado.texto.trim().replace(/[.!]+$/, '');
    if (!combinado.meu) return `${primeiroNome(nome)} combinou com você: ${texto}`;
    // Sem a conta da outra pessoa, o combinado continua valendo para quem prometeu.
    return `Você combinou${pessoa ? ` com ${primeiroNome(nome)}` : ''}: ${texto}`;
  });
}
