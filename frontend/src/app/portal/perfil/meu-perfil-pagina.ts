import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { EmailDeContato } from '../../compartilhado/email-de-contato';
import { SITE } from '../../compartilhado/enderecos';
import { EMAIL_DE_CONTATO } from '../../compartilhado/nomes';
import { EtiquetaDeDemonstracao } from '../conta/demonstracao';
import { DadosDoPerfil } from './dados-do-perfil';
import { FotoDoPerfil } from './foto-do-perfil';
import { MensagensDoPerfil } from './mensagens-do-perfil';
import { Perfil, PerfilDoPortal } from './perfil-do-portal';
import { PlanoDoPerfil } from './plano-do-perfil';
import { SenhaDoPerfil } from './senha-do-perfil';

/**
 * Meu perfil (/portal-lider/meu-perfil): a foto, o nome, o WhatsApp e a senha da conta, com os atalhos para o plano e para os ajustes das
 * mensagens. No celular, um cartão embaixo do outro; no computador, a foto à esquerda e os formulários à direita. No fim, o
 * contato, os Termos de uso, a política e o caminho para excluir a conta.
 */
@Component({
  selector: 'app-meu-perfil-pagina',
  imports: [
    RouterLink,
    DadosDoPerfil,
    EmailDeContato,
    EtiquetaDeDemonstracao,
    FotoDoPerfil,
    MensagensDoPerfil,
    PlanoDoPerfil,
    SenhaDoPerfil,
  ],
  template: `
    <header class="cabeca">
      <h1>Meu perfil</h1>
      <p>Sua foto, seu nome, seu WhatsApp e sua senha.</p>
      <app-etiqueta-de-demonstracao />
    </header>

    @if (perfil(); as p) {
      <div class="perfil">
        <app-foto-do-perfil class="area-foto" [perfil]="p" (mudou)="perfil.set($event)" />
        <app-dados-do-perfil class="area-dados" [perfil]="p" (mudou)="perfil.set($event)" />
        <div class="area-lado">
          <app-plano-do-perfil />
          <app-mensagens-do-perfil />
        </div>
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

    <footer class="pe">
      <p>
        Fale com a gente:
        <a [href]="'mailto:' + email"><app-email-de-contato /></a>
      </p>
      <ul>
        <li><a [href]="site + '/termos'">Termos de uso</a></li>
        <li><a [href]="site + '/privacidade'">Política de privacidade</a></li>
        <li><a routerLink="/excluir-conta">Excluir a conta</a></li>
      </ul>
    </footer>
  `,
  styleUrls: ['../jornada/jornada-base.css', '../jornada/pagina-de-detalhe.css'],
  styles: `
    .perfil {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      padding: 0 var(--pl-margem);
    }
    .area-lado {
      display: grid;
      gap: 16px;
    }
    /* Quem não tem um dos dois não vê um vão no lugar dele. */
    .area-lado > :empty {
      display: none;
    }
    @media (min-width: 64rem) {
      .perfil {
        grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
        grid-template-areas:
          'foto dados'
          'lado senha';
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
      .area-lado {
        grid-area: lado;
        gap: 20px;
      }
      .area-senha {
        grid-area: senha;
      }
    }
    .pe {
      margin: 32px var(--pl-margem) 0;
      padding-top: 16px;
      border-top: 1px solid var(--pl-linha);
      color: var(--pl-texto-2);
      font-size: 15px;
      line-height: 1.5;
    }
    .pe p {
      margin: 0;
    }
    .pe ul {
      display: flex;
      flex-wrap: wrap;
      gap: 0 24px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .pe a {
      display: inline-flex;
      align-items: center;
      min-height: 48px;
      color: #fff;
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 4px;
    }
  `,
})
export class MeuPerfilPagina {
  private readonly perfis = inject(PerfilDoPortal);
  protected readonly email = EMAIL_DE_CONTATO;
  protected readonly site = SITE;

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
