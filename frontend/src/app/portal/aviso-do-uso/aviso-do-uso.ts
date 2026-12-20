import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';

/** A chave do aviso no estado da conta: a do portal único (19/12/2026). O aviso antigo, "uso", já não aparece. */
const CHAVE = 'portal-unico';

/**
 * O aviso, uma vez, da mudança de 19/12/2026: a comunidade, o ranking e a Loja passaram a juntar os líderes de
 * todas as empresas e os que vieram sem empresa; a empresa de onde a pessoa veio aparece ao lado do nome (dá para
 * esconder no Meu perfil); o nome no Top 10 voltou a ficar escondido (o público mudou, a escolha é pedida de novo);
 * e nenhuma empresa vê o uso do portal. Só para líderes. Some com o "Entendi" e não volta (fica guardado na conta,
 * vale no celular e no computador).
 */
@Component({
  selector: 'app-aviso-do-uso',
  imports: [Icone, RouterLink],
  template: `
    @if (aberto()) {
      @let empresa = conta.pessoa()?.empresaDoLider;
      <section class="aviso" aria-labelledby="aviso-uso-titulo" animate.enter="aviso-entra">
        <app-icone nome="pessoas" [tamanho]="22" class="aviso-icone" />
        <div class="aviso-texto">
          <h2 id="aviso-uso-titulo">Agora o portal junta os líderes de todas as empresas</h2>
          <p>
            A comunidade, o ranking e a Loja são um só para todos, com e sem empresa.
            @if (empresa) {
              Ao lado do seu nome aparece de onde você veio ({{ empresa }}); dá para esconder no
              <a routerLink="/portal-lider/meu-perfil" (click)="fechar()">Meu perfil</a>.
            }
            Seu nome no Top 10 fica escondido até você escolher mostrar, no Ranking. E nenhuma empresa
            vê o seu uso do portal.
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
      !this.estado.avisoVisto(CHAVE),
  );

  protected fechar(): void {
    this.estado.fecharAviso(CHAVE);
  }
}
