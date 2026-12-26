import { Component, inject, signal } from '@angular/core';

import { DadosDoPerfil } from './dados-do-perfil';
import { FotoDoPerfil } from './foto-do-perfil';
import { MensagensDoPerfil } from './mensagens-do-perfil';
import { Perfil, PerfilDoPortal } from './perfil-do-portal';
import { SenhaDoPerfil } from './senha-do-perfil';

/**
 * Meu perfil (/portal-lider/meu-perfil): a foto, o nome, o WhatsApp e a senha da conta, com o atalho para os ajustes das
 * mensagens. No celular, um cartão embaixo do outro; no computador, a foto à esquerda e os formulários à direita.
 */
@Component({
  selector: 'app-meu-perfil-pagina',
  imports: [DadosDoPerfil, FotoDoPerfil, MensagensDoPerfil, SenhaDoPerfil],
  template: `
    <header class="cabeca">
      <h1>Meu perfil</h1>
      <p>Sua foto, seu nome, seu WhatsApp e sua senha.</p>
    </header>

    @if (perfil(); as p) {
      <div class="perfil">
        <app-foto-do-perfil class="area-foto" [perfil]="p" (mudou)="perfil.set($event)" />
        <app-dados-do-perfil class="area-dados" [perfil]="p" (mudou)="perfil.set($event)" />
        <app-mensagens-do-perfil class="area-mensagens" />
        <app-senha-do-perfil class="area-senha" [email]="p.email" />
      </div>
    } @else if (erro()) {
      <div class="falha" role="alert">
        <p>Não deu para carregar o seu perfil agora. Confira a conexão e tente de novo.</p>
        <button type="button" class="j-botao j-botao-verde" (click)="ler()">Tentar de novo</button>
      </div>
    } @else {
      <div class="perfil" aria-busy="true">
        <p class="sr-only" role="status">Carregando o seu perfil</p>
        <div class="esqueleto area-foto" aria-hidden="true"></div>
        <div class="esqueleto area-dados" aria-hidden="true"></div>
      </div>
    }
  `,
  styleUrls: ['../jornada/jornada-base.css', '../jornada/pagina-de-detalhe.css'],
  styles: `
    .perfil {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      padding: 0 var(--pl-margem);
    }
    @media (min-width: 64rem) {
      .perfil {
        grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
        grid-template-areas:
          'foto dados'
          'mensagens senha';
        grid-template-rows: auto 1fr;
        align-items: start;
        gap: 20px;
      }
      .area-foto {
        grid-area: foto;
      }
      .area-dados {
        grid-area: dados;
      }
      .area-mensagens {
        grid-area: mensagens;
      }
      .area-senha {
        grid-area: senha;
      }
    }
  `,
})
export class MeuPerfilPagina {
  private readonly perfis = inject(PerfilDoPortal);

  protected readonly perfil = signal<Perfil | null>(null);
  protected readonly erro = signal(false);

  constructor() {
    this.ler();
  }

  protected ler(): void {
    this.erro.set(false);
    this.perfis.ler().then(
      (p) => this.perfil.set(p),
      () => this.erro.set(true),
    );
  }
}
