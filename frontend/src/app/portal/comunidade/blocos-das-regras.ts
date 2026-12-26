import { Component } from '@angular/core';

import { EmailDeContato } from '../../compartilhado/email-de-contato';
import { EMAIL_DE_CONTATO } from '../../compartilhado/nomes';
import { REGRAS_DA_COMUNIDADE, TITULOS_DAS_REGRAS } from '../../compartilhado/regras-da-comunidade';

/**
 * As regras da comunidade, em três blocos, com o contato embaixo: nas boas-vindas da comunidade e na janela "Regras da comunidade"
 * (janela-das-regras.ts). O texto é o mesmo dos Termos de uso (compartilhado/regras-da-comunidade.ts).
 */
@Component({
  selector: 'app-blocos-das-regras',
  imports: [EmailDeContato],
  template: `
    <h3>{{ titulos.conversa }}</h3>
    <ol>
      @for (r of regras.conversa; track r) {
        <li>{{ r }}</li>
      }
    </ol>
    <h3>{{ titulos.proibido }}</h3>
    <ol>
      @for (r of regras.proibido; track r) {
        <li>{{ r }}</li>
      }
    </ol>
    <h3>{{ titulos.consequencias }}</h3>
    <p class="texto">{{ regras.consequencias }}</p>
    <p class="contato">
      Fale com a gente:
      <a [href]="'mailto:' + email"><app-email-de-contato /></a>
    </p>
  `,
  styles: `
    :host {
      display: block;
      color: var(--pl-texto-2);
      font-size: 15px;
      line-height: 1.5;
    }
    h3 {
      margin: 0;
      color: #fff;
      font-size: 16px;
      font-weight: 700;
      line-height: 1.3;
    }
    ol {
      margin: 12px 0 28px;
      padding-left: 26px;
      list-style: decimal;
    }
    li {
      padding-left: 4px;
      text-wrap: pretty;
    }
    li + li {
      margin-top: 8px;
    }
    li::marker {
      color: var(--pl-destaque);
      font-weight: 700;
    }
    .texto {
      margin: 12px 0 0;
      text-wrap: pretty;
    }
    .contato {
      margin: 16px 0 0;
    }
    a {
      display: inline-block;
      padding: 12px 0;
      color: #fff;
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    a:focus-visible {
      border-radius: 4px;
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  `,
})
export class BlocosDasRegras {
  protected readonly regras = REGRAS_DA_COMUNIDADE;
  protected readonly titulos = TITULOS_DAS_REGRAS;
  protected readonly email = EMAIL_DE_CONTATO;
}
