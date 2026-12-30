import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { diaDoPlano } from '../../compartilhado/planos';
import { Icone } from '../icone';
import { PlanosDoPortal } from './planos-do-portal';

const CHAVE = 'pl-faixa-do-plano';
const hoje = () => new Date().toDateString();

function adiadaHoje(): boolean {
  try {
    return localStorage.getItem(CHAVE) === hoje();
  } catch {
    return false;
  }
}

/**
 * O pagamento da assinatura não passou: um lembrete no canto, no máximo uma vez por dia, com até quando dá para acertar e o caminho. Em
 * Meu plano ele não aparece: a página já diz isso.
 */
@Component({
  selector: 'app-faixa-do-plano',
  imports: [Icone, RouterLink],
  template: `
    @if (aberta()) {
      <section class="faixa" role="status" animate.enter="faixa-entra">
        <app-icone nome="alerta" [tamanho]="22" />
        <div>
          <p class="titulo">O pagamento da sua assinatura não foi aprovado</p>
          <p>
            @if (atrasada()) {
              Atualize a forma de pagamento até {{ dia() }} para continuar assistindo a tudo.
            } @else {
              Os conteúdos do {{ planos.plano()?.pago }} estão fechados. Atualize a forma de
              pagamento e eles voltam a abrir.
            }
          </p>
          <div class="acoes">
            <a class="m-botao m-claro" routerLink="/portal-lider/meu-plano">Atualizar pagamento</a>
            <button type="button" class="m-botao m-cinza" (click)="adiar()">Agora não</button>
          </div>
        </div>
      </section>
    }
  `,
  styleUrl: '../mensagens/mensagens-base.css',
  styles: `
    .faixa {
      position: fixed;
      z-index: 40;
      left: max(16px, env(safe-area-inset-left));
      bottom: max(16px, env(safe-area-inset-bottom));
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 12px;
      box-sizing: border-box;
      width: min(460px, calc(100vw - 32px));
      padding: 16px 18px;
      border: 1px solid var(--pl-linha);
      border-radius: 16px;
      background: rgba(27, 28, 31, 0.98);
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
    }
    app-icone {
      margin-top: 1px;
      color: #e8a53d;
    }
    p {
      margin: 0;
      color: var(--pl-texto-2);
      font-size: 15px;
      line-height: 1.45;
    }
    .titulo {
      margin-bottom: 4px;
      color: #fff;
      font-size: 16px;
      font-weight: 600;
      line-height: 1.3;
    }
    .acoes {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }
    .acoes .m-botao {
      padding: 0 18px;
      font-size: 15px;
    }
    a:focus-visible,
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .faixa-entra {
      animation: faixa-sobe 260ms var(--pl-curva) both;
    }
    @keyframes faixa-sobe {
      from {
        opacity: 0;
        transform: translateY(12px);
      }
    }
    @media (max-width: 600px) {
      .faixa {
        right: 12px;
        left: 12px;
        bottom: max(12px, env(safe-area-inset-bottom));
        width: auto;
      }
      app-icone {
        align-self: start;
      }
      .acoes .m-botao {
        flex: 1 1 0;
        padding: 0 12px;
        white-space: nowrap;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .faixa-entra {
        animation: none;
      }
    }
  `,
})
export class FaixaDoPlano {
  protected readonly planos = inject(PlanosDoPortal);
  private readonly router = inject(Router);
  private readonly adiada = signal(adiadaHoje());

  private readonly emMeuPlano = computed(() =>
    (this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ?? '').startsWith(
      '/portal-lider/meu-plano',
    ),
  );
  protected readonly atrasada = computed(() => this.planos.plano()?.situacao === 'ATRASADA');
  protected readonly dia = computed(() => diaDoPlano(this.planos.plano()?.ate));
  protected readonly aberta = computed(
    () => this.planos.pagamentoPendente() && !this.adiada() && !this.emMeuPlano(),
  );

  protected adiar(): void {
    this.adiada.set(true);
    try {
      localStorage.setItem(CHAVE, hoje());
    } catch {
      // Sem o armazenamento do navegador, ela volta na próxima visita.
    }
  }
}
