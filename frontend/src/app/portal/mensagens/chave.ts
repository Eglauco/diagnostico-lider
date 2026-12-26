import { Component, input, output } from '@angular/core';

/** A chave de ligar e desligar das Mensagens (um botão role="switch", com 48 px de toque). O nome vem de fora. */
@Component({
  selector: 'app-chave',
  template: `
    <button
      type="button"
      role="switch"
      [attr.aria-checked]="ligada()"
      [attr.aria-labelledby]="nome()"
      [attr.aria-describedby]="descricao()"
      [attr.aria-disabled]="ocupada() || null"
      (click)="ocupada() || mudou.emit(!ligada())"
    >
      <span class="trilho" aria-hidden="true"><span class="bola"></span></span>
    </button>
  `,
  styles: `
    :host {
      display: block;
      flex: none;
    }
    button {
      display: grid;
      place-items: center;
      width: 60px;
      height: 48px;
      margin-right: -4px;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: none;
      cursor: pointer;
    }
    button:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 0;
    }
    .trilho {
      position: relative;
      width: 52px;
      height: 32px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.18);
      box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.46);
      transition: background-color 180ms;
    }
    .bola {
      position: absolute;
      top: 4px;
      left: 4px;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: #fff;
      transition: transform 180ms var(--pl-curva);
    }
    [aria-checked='true'] .trilho {
      background: var(--pl-destaque);
      box-shadow: none;
    }
    [aria-checked='true'] .bola {
      transform: translateX(20px);
      background: var(--pl-sobre-destaque);
    }
  `,
})
export class Chave {
  readonly ligada = input.required<boolean>();
  /** Os ids do nome e da explicação, escritos ao lado. */
  readonly nome = input.required<string>();
  readonly descricao = input<string | null>(null);
  readonly ocupada = input(false);
  readonly mudou = output<boolean>();
}
