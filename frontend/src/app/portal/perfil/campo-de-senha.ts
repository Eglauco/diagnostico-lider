import { Component, input, model, signal } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';

import { Icone } from '../icone';

/**
 * Campo de senha do portal (o fundo escuro): mostrar ou esconder o que foi digitado e o aviso de Caps
 * Lock. Compatível com Signal Forms via [formField].
 */
@Component({
  selector: 'app-campo-de-senha',
  imports: [Icone],
  host: { class: 'block' },
  template: `
    <div class="caixa" [class.invalida]="mostrarErro()">
      <input
        #campo
        [type]="visivel() ? 'text' : 'password'"
        [id]="idCampo()"
        [value]="value()"
        [attr.autocomplete]="autocomplete()"
        [attr.enterkeyhint]="enterkeyhint()"
        [attr.aria-invalid]="mostrarErro()"
        [attr.aria-describedby]="descricao()"
        autocapitalize="none"
        autocorrect="off"
        spellcheck="false"
        (input)="value.set(campo.value)"
        (keydown)="conferirCaps($event)"
        (keyup)="conferirCaps($event)"
        (blur)="caps.set(false)"
      />
      <button
        type="button"
        class="olho"
        aria-label="Mostrar a senha"
        [attr.aria-pressed]="visivel()"
        [attr.aria-controls]="idCampo()"
        (click)="visivel.update((v) => !v)"
      >
        <app-icone [nome]="visivel() ? 'olho-fechado' : 'olho'" [tamanho]="22" />
      </button>
    </div>
    @if (caps()) {
      <p class="caps">Caps Lock está ativado.</p>
    }
  `,
  styles: `
    .caixa {
      display: flex;
      align-items: center;
      width: 100%;
      max-width: 34rem;
      min-height: 52px;
      margin-top: 8px;
      padding-left: 16px;
      border: 1px solid rgba(255, 255, 255, 0.34);
      border-radius: 14px;
      background: #111214;
      transition: border-color 150ms;
    }
    .caixa:hover {
      border-color: rgba(255, 255, 255, 0.5);
    }
    .caixa:focus-within {
      border-color: var(--pl-destaque);
      outline: 2px solid var(--pl-destaque);
    }
    .caixa.invalida {
      border-color: #ff8f85;
    }
    input {
      flex: 1;
      min-width: 0;
      height: 50px;
      padding: 0;
      border: 0;
      background: none;
      color: #fff;
      font: 500 17px/1.2 var(--pl-fonte);
      letter-spacing: 0.01em;
    }
    input:focus {
      outline: none;
    }
    .olho {
      display: grid;
      place-items: center;
      flex: none;
      width: 48px;
      height: 48px;
      margin-right: 2px;
      padding: 0;
      border: 0;
      border-radius: 12px;
      background: none;
      color: var(--pl-texto-2);
      cursor: pointer;
    }
    .olho:hover {
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
    }
    .olho:focus-visible {
      outline: 2px solid #fff;
      outline-offset: -2px;
    }
    .caps {
      margin: 6px 0 0;
      color: #ffc46b;
      font-size: 13px;
      font-weight: 600;
    }
  `,
})
export class CampoDeSenha implements FormValueControl<string> {
  readonly value = model('');
  /** Preenchido pelo [formField]. O destaque usa mostrarErro, que só liga depois de tentar enviar. */
  readonly invalid = input(false);
  readonly mostrarErro = input(false);
  readonly idCampo = input<string>();
  readonly descricao = input<string>();
  readonly autocomplete = input<'current-password' | 'new-password'>('current-password');
  readonly enterkeyhint = input('next');

  protected readonly visivel = signal(false);
  protected readonly caps = signal(false);

  protected conferirCaps(evento: KeyboardEvent): void {
    if (typeof evento.getModifierState === 'function') this.caps.set(evento.getModifierState('CapsLock'));
  }
}
