import { Component, input, model } from '@angular/core';

import { SITE } from '../../compartilhado/enderecos';
import { Icone } from '../icone';

/**
 * O aceite dos Termos de uso, no cadastro e na tela de quem já tem conta. Nasce sempre desmarcado: quem marca é a pessoa. A
 * política de privacidade vem embaixo, fora da frase, porque é um aviso, e não algo que se aceita. Os dois abrem em outra aba, para
 * ninguém perder o que já escreveu.
 */
@Component({
  selector: 'app-caixa-dos-termos',
  imports: [Icone],
  template: `
    <label class="linha" [class.com-erro]="!!erro()">
      <span class="alvo">
        <input
          #caixa
          type="checkbox"
          [id]="nome()"
          [checked]="marcada()"
          (change)="marcada.set(caixa.checked)"
          [attr.aria-invalid]="!!erro()"
          [attr.aria-describedby]="erro() ? nome() + '-erro' : null"
        />
        <span class="quadro" aria-hidden="true"
          ><app-icone nome="ok" [tamanho]="18" [espessura]="3"
        /></span>
      </span>
      <span class="frase"
        >Tenho 18 anos ou mais e li e aceito os
        <a [href]="termos" target="_blank" rel="noopener"
          >Termos de uso<span class="sr-only"> (abre em outra aba)</span></a
        >, com as regras da comunidade.</span
      >
    </label>
    @if (erro(); as e) {
      <p [id]="nome() + '-erro'" class="erro"><app-icone nome="alerta" [tamanho]="16" />{{ e }}</p>
    }
    <p class="privacidade">
      Veja na
      <a [href]="privacidade" target="_blank" rel="noopener"
        >Política de privacidade<span class="sr-only"> (abre em outra aba)</span></a
      >
      o que fazemos com os seus dados.
    </p>
  `,
  styles: `
    :host {
      display: block;
      color: #fff;
      font-size: 15px;
      line-height: 1.5;
    }
    .linha {
      display: flex;
      align-items: flex-start;
      min-height: 48px;
      cursor: pointer;
    }
    /* O quadrado encosta na margem do formulário; o dedo acerta em 48 px. */
    .alvo {
      position: relative;
      display: grid;
      flex: none;
      place-items: center;
      width: 48px;
      height: 48px;
      margin-left: -11px;
    }
    input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }
    .quadro {
      display: grid;
      place-items: center;
      width: 26px;
      height: 26px;
      border: 2px solid rgba(255, 255, 255, 0.62);
      border-radius: 7px;
      color: transparent;
      transition: background-color 120ms;
    }
    .linha:hover .quadro {
      border-color: #fff;
    }
    input:checked + .quadro {
      border-color: #2fcb6b;
      background: #2fcb6b;
      color: #07101f;
    }
    input:focus-visible + .quadro {
      outline: 2px solid #fff;
      outline-offset: 3px;
    }
    .com-erro input:not(:checked) + .quadro {
      border-color: #ff8f85;
    }
    .frase {
      padding: 12px 0 0 2px;
      text-wrap: pretty;
    }
    a {
      color: #fff;
      font-weight: 600;
      text-decoration: underline;
      text-decoration-color: rgba(255, 255, 255, 0.5);
      text-underline-offset: 4px;
      /* No meio da frase, o alvo cresce sem mexer nas linhas. */
      padding-block: 12px;
    }
    a:hover {
      text-decoration-color: #fff;
    }
    a:focus-visible {
      border-radius: 4px;
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
    .erro {
      display: flex;
      gap: 6px;
      align-items: flex-start;
      margin: 6px 0 0;
      color: #ff8f85;
      font-size: 14px;
      line-height: 1.4;
    }
    .erro app-icone {
      margin-top: 2px;
    }
    .privacidade {
      margin: 12px 0 0;
      color: rgba(255, 255, 255, 0.7);
      font-size: 14px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  `,
})
export class CaixaDosTermos {
  readonly marcada = model(false);
  readonly erro = input<string | null>(null);
  /** O id da caixa na página: quem confere o formulário leva o foco até ela. */
  readonly nome = input.required<string>();

  protected readonly termos = SITE + '/termos';
  protected readonly privacidade = SITE + '/privacidade';
}
