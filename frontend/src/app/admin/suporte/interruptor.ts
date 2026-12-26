import { Component, input, output } from '@angular/core';

let proximo = 0;

/** Uma escolha de ligar e desligar da central: o nome, o que muda e a chave. A linha inteira recebe o toque. */
@Component({
  selector: 'app-interruptor',
  styles: `
    button {
      display: flex;
      width: 100%;
      min-height: 56px;
      align-items: center;
      gap: 16px;
      padding: 10px 0;
      text-align: left;
    }
    .texto {
      min-width: 0;
      flex: 1;
      font-size: 15.5px;
      font-weight: 600;
      line-height: 1.35;
    }
    small {
      display: block;
      margin-top: 2px;
      color: var(--color-abeto-2);
      font-size: 14px;
      font-weight: 450;
      line-height: 1.45;
    }
    .chave {
      position: relative;
      flex: none;
      width: 52px;
      height: 32px;
      border-radius: 999px;
      background: var(--color-linha);
      box-shadow: inset 0 0 0 1.5px var(--color-abeto-3);
      transition: background-color 200ms;
    }
    .chave::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 26px;
      height: 26px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 3px rgb(15 43 38 / 0.3);
      transition: transform 220ms var(--ease-mola);
    }
    [aria-checked='true'] .chave {
      background: var(--color-ascensao);
      box-shadow: none;
    }
    [aria-checked='true'] .chave::after {
      transform: translateX(20px);
    }
    button:focus-visible {
      outline: none;
    }
    button:focus-visible .chave {
      outline: 2px solid var(--color-abeto);
      outline-offset: 3px;
    }
    [aria-disabled='true'] .chave {
      opacity: 0.55;
    }
  `,
  template: `
    <button
      type="button"
      role="switch"
      [attr.aria-checked]="ligado()"
      [attr.aria-disabled]="ocupado()"
      [attr.aria-labelledby]="id"
      [attr.aria-describedby]="ajuda() ? id + '-ajuda' : null"
      (click)="!ocupado() && mudou.emit(!ligado())"
    >
      <span class="texto">
        <span [id]="id">{{ nome() }}</span>
        @if (ajuda(); as a) {
          <small [id]="id + '-ajuda'">{{ a }}</small>
        }
      </span>
      <span class="chave" aria-hidden="true"></span>
    </button>
  `,
})
export class Interruptor {
  readonly nome = input.required<string>();
  readonly ajuda = input<string | null>(null);
  readonly ligado = input.required<boolean>();
  readonly ocupado = input(false);
  readonly mudou = output<boolean>();

  protected readonly id = `interruptor-${proximo++}`;
}
