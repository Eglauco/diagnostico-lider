import { Component, computed, effect, inject, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';

/**
 * A chave do aviso no estado da conta: a do nome no ranking (20/12/2026). Os avisos antigos, "uso" e "portal-unico", já
 * não aparecem (este diz o que eles diziam e o que mudou depois).
 */
const CHAVE = 'ranking-com-nome';

/**
 * O aviso, uma vez, das mudanças de 19 e 20/12/2026: a comunidade, o ranking e a Loja são uma só para todos os
 * líderes do portal, sem empresa; o nome no ranking vem ligado (primeiro nome e inicial do sobrenome, com o
 * link para o perfil na comunidade) e quem preferir mostra só as iniciais, em Ranking › Sua participação; o ranking
 * tem o do mês e o do ano; e nenhuma empresa vê o uso do portal. A LGPD pede o aviso destacado da mudança. Só para
 * líderes. Some com o "Entendi" e não volta (fica guardado na conta, vale no celular e no computador). Quem acabou de criar
 * a conta não vê: para essa pessoa nada mudou, e o cadastro já disse onde o nome aparece.
 */
@Component({
  selector: 'app-aviso-do-uso',
  imports: [Icone, RouterLink],
  template: `
    @if (aberto()) {
      <section class="aviso" aria-labelledby="aviso-uso-titulo" animate.enter="aviso-entra">
        <app-icone nome="pessoas" [tamanho]="22" class="aviso-icone" />
        <div class="aviso-texto">
          <h2 id="aviso-uso-titulo">Seu nome agora aparece no ranking</h2>
          <p>
            O ranking é um só, de todos os líderes do portal, com o do mês e o do ano. No Top 10
            aparecem o primeiro nome e a inicial do sobrenome. Se preferir só as iniciais, troque em
            <a routerLink="/portal-lider/ranking" fragment="participa-titulo" (click)="fechar()">Ranking</a>.
            Nenhuma empresa vê o ranking nem o seu uso do portal.
          </p>
        </div>
        <button type="button" class="pl-botao pl-botao-claro aviso-ok" (click)="fechar()">Entendi</button>
      </section>
    }
  `,
  styleUrls: ['../portal-base.css'],
  styles: `
    .aviso {
      position: fixed;
      z-index: 40;
      left: max(16px, env(safe-area-inset-left));
      bottom: max(16px, env(safe-area-inset-bottom));
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 6px 12px;
      width: min(440px, calc(100vw - 32px));
      padding: 16px 18px;
      border: 1px solid var(--pl-linha);
      border-radius: 14px;
      background: rgba(27, 28, 31, 0.97);
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      color: var(--pl-texto-2);
    }
    .aviso-icone {
      margin-top: 2px;
      color: var(--pl-destaque);
    }
    h2 {
      margin: 0 0 4px;
      color: #fff;
      font: 600 16px/1.3 var(--pl-fonte);
    }
    p {
      margin: 0;
      font-size: 14px;
      line-height: 1.45;
    }
    p a {
      color: #fff;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .aviso-ok {
      grid-column: 2;
      justify-self: start;
      height: 48px;
      margin-top: 8px;
      padding: 0 22px;
      font-size: 16px;
    }
    .aviso-entra {
      animation: aviso-sobe 260ms var(--pl-curva) both;
    }
    @keyframes aviso-sobe {
      from {
        opacity: 0;
        transform: translateY(12px);
      }
    }
    @media (max-width: 600px) {
      .aviso {
        right: max(12px, env(safe-area-inset-right));
        left: max(12px, env(safe-area-inset-left));
        bottom: max(12px, env(safe-area-inset-bottom));
        width: auto;
      }
      .aviso-ok {
        grid-column: 1 / -1;
        justify-self: stretch;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .aviso-entra {
        animation: none;
      }
    }
  `,
})
export class AvisoDoUso {
  private readonly estado = inject(PortalEstado);
  protected readonly conta = inject(ContaPortal);

  /** Só para líderes, enquanto o aviso não foi fechado (e só depois de ler a conta, para não piscar). */
  protected readonly aberto = computed(
    () =>
      (this.conta.pessoa()?.papeis.includes('LIDER') ?? false) &&
      this.estado.carregado() &&
      !this.conta.criouAgora() &&
      !this.estado.avisoVisto(CHAVE),
  );

  constructor() {
    effect(() => {
      if (this.conta.criouAgora() && this.estado.carregado()) untracked(() => this.fechar());
    });
  }

  protected fechar(): void {
    this.estado.fecharAviso(CHAVE);
  }
}
