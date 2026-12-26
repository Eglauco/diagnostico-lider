import { Component, inject } from '@angular/core';

import { Icone } from '../../portal/icone';
import { CentralDoSuporte } from './central-do-suporte';

/** Quem atende e está em outra página do painel: alguém escreveu ou entrou na fila. Some sozinho em 12 segundos. */
@Component({
  selector: 'app-recado-do-suporte',
  imports: [Icone],
  styles: `
    div {
      position: fixed;
      z-index: 60;
      right: max(16px, env(safe-area-inset-right));
      bottom: max(16px, env(safe-area-inset-bottom));
      left: max(16px, env(safe-area-inset-left));
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 6px 10px 16px;
      border-radius: 18px;
      background: var(--color-abeto);
      box-shadow: 0 24px 60px -20px rgb(15 43 38 / 0.7);
      color: #fff;
      animation: subir 260ms var(--ease-mola);
    }
    @keyframes subir {
      from {
        opacity: 0;
        transform: translateY(18px);
      }
    }
    p {
      min-width: 0;
      flex: 1;
      font-size: 15.5px;
      font-weight: 650;
      line-height: 1.3;
    }
    small {
      display: block;
      overflow: hidden;
      color: rgb(255 255 255 / 0.8);
      font-size: 13.5px;
      font-weight: 450;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    button {
      display: grid;
      min-width: 48px;
      min-height: 48px;
      flex: none;
      place-items: center;
      border-radius: 999px;
      font-size: 15px;
      font-weight: 650;
    }
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -3px;
    }
    .abrir {
      padding: 0 18px;
      background: #fff;
      color: var(--color-abeto);
    }
    .abrir:focus-visible {
      outline-offset: 2px;
    }
    @media (width >= 40rem) {
      div {
        left: auto;
        width: 25rem;
      }
    }
  `,
  template: `
    @if (central.recado(); as r) {
      <div role="status">
        <p>
          {{ r.titulo }}
          <small>{{ r.detalhe }}</small>
        </p>
        <button type="button" class="abrir" (click)="central.irPara(r.atendimento)">Abrir</button>
        <button type="button" aria-label="Fechar o aviso" (click)="central.recado.set(null)">
          <app-icone nome="fechar" [tamanho]="18" />
        </button>
      </div>
    }
  `,
})
export class RecadoDoSuporte {
  protected readonly central = inject(CentralDoSuporte);
}
