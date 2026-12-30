import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { PortalEstado } from '../portal-estado';
import { PlanosDoPortal } from './planos-do-portal';

/** A chave dela no estado da conta: fechada no celular, não volta no computador. */
const CHAVE = 'cadeado-do-plano';

/** O que o cadeado dourado dos cartões quer dizer, uma vez, embaixo da primeira fileira. Só quando ele aparece sozinho, sem a palavra. */
@Component({
  selector: 'app-legenda-do-plano',
  imports: [Icone, RouterLink],
  template: `
    @if (aberta()) {
      <div class="legenda">
        <span class="cadeado"
          ><app-icone nome="cadeado-cheio" [tamanho]="14" [espessura]="2.6"
        /></span>
        <p>
          O cadeado dourado se abre com o {{ planos.plano()?.pago }}.
          <a routerLink="/portal-lider/planos">Ver o que tem lá</a>
        </p>
        <button type="button" aria-label="Fechar o recado sobre o cadeado" (click)="fechar()">
          <app-icone nome="fechar" [tamanho]="18" />
        </button>
      </div>
    }
  `,
  styles: `
    .legenda {
      display: flex;
      align-items: center;
      gap: 10px;
      width: fit-content;
      max-width: calc(100vw - 2 * var(--pl-margem));
      box-sizing: border-box;
      margin: 8px var(--pl-margem) 18px;
      padding: 2px 2px 2px 12px;
      border-radius: 14px;
      background: var(--pl-superficie);
    }
    .cadeado {
      display: grid;
      flex: none;
      place-items: center;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: linear-gradient(
        120deg,
        var(--pl-ouro-claro),
        var(--pl-ouro) 60%,
        var(--pl-ouro-2)
      );
      color: var(--pl-sobre-ouro);
    }
    p {
      margin: 0;
      padding: 6px 0;
      font-size: 15px;
      line-height: 1.35;
    }
    a {
      display: inline-block;
      color: #fff;
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    button {
      display: grid;
      flex: none;
      place-items: center;
      width: 48px;
      height: 48px;
      border: 0;
      border-radius: 12px;
      background: none;
      color: var(--pl-texto-2);
      cursor: pointer;
    }
    button:hover {
      color: #fff;
    }
    a:focus-visible,
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class LegendaDoPlano {
  protected readonly planos = inject(PlanosDoPortal);
  private readonly estado = inject(PortalEstado);

  protected readonly aberta = computed(
    () =>
      this.planos.gratuito() &&
      this.planos.quaseTudoFechado() &&
      this.estado.carregado() &&
      !this.estado.avisoVisto(CHAVE),
  );

  protected fechar(): void {
    this.estado.fecharAviso(CHAVE);
  }
}
