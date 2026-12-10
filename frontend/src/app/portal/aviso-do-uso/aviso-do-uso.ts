import { Component, computed, inject } from '@angular/core';

import { ContaPortal } from '../conta/conta-portal';
import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';

/**
 * O aviso de privacidade da primeira visita: a empresa do diagnóstico acompanha o uso do portal (o que
 * a pessoa assiste, por quanto tempo e as notas das avaliações dos módulos), não o resultado individual
 * do diagnóstico. Some com o "Entendi" e não volta
 * (fica guardado na conta, vale no celular e no computador); a mesma frase fica no menu do perfil.
 */
@Component({
  selector: 'app-aviso-do-uso',
  imports: [Icone],
  template: `
    @if (empresa(); as empresa) {
      <section class="aviso" aria-labelledby="aviso-uso-titulo" animate.enter="aviso-entra">
        <app-icone nome="olho" [tamanho]="22" class="aviso-icone" />
        <div class="aviso-texto">
          <h2 id="aviso-uso-titulo">{{ empresa }} acompanha o seu uso do portal</h2>
          <p>
            Ela vê o que você assiste, por quanto tempo e as notas das avaliações, para apoiar o seu desenvolvimento. O
            resultado individual do seu diagnóstico ela não vê.
          </p>
        </div>
        <button type="button" class="pl-botao pl-botao-claro aviso-ok" (click)="estado.fecharAviso('uso')">Entendi</button>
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
  protected readonly estado = inject(PortalEstado);
  private readonly conta = inject(ContaPortal);

  /** A empresa que acompanha, enquanto o aviso não foi fechado (e só depois de ler a conta, para não piscar). */
  protected readonly empresa = computed(() => {
    const empresa = this.conta.pessoa()?.empresaDoLider;
    return empresa && this.estado.carregado() && !this.estado.avisoVisto('uso') ? empresa : null;
  });
}
