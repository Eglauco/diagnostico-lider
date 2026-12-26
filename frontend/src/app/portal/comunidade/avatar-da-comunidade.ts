import { Component, computed, input, linkedSignal } from '@angular/core';

/**
 * A foto de quem escreveu ou, sem foto (ou se ela não abrir), a inicial num círculo colorido. Decorativo: o nome vem
 * ao lado.
 */
@Component({
  selector: 'app-avatar-da-comunidade',
  template: `
    @if (!falhou() && foto(); as f) {
      <img
        [src]="f"
        alt=""
        width="128"
        height="128"
        loading="lazy"
        [style.object-position]="foco()"
        (error)="falhou.set(true)"
      />
    } @else {
      <span [style.background]="cor()">{{ inicial() }}</span>
    }
  `,
  host: { 'aria-hidden': 'true', '[style.--tamanho.px]': 'tamanho()' },
  styles: `
    :host {
      display: inline-grid;
      flex: none;
      width: var(--tamanho);
      height: var(--tamanho);
      border-radius: 50%;
      overflow: hidden;
    }
    img,
    span {
      grid-area: 1 / 1;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    span {
      display: grid;
      place-items: center;
      color: #fff;
      font-family: var(--pl-fonte-titulo);
      font-size: calc(var(--tamanho) * 0.42);
      font-weight: 700;
      line-height: 1;
    }
  `,
})
export class AvatarDaComunidade {
  readonly nome = input.required<string>();
  readonly cor = input('#4a4d55');
  readonly foto = input<string | null>(null);
  /** Onde está o rosto numa foto que não é quadrada ("50% 20%", a do cadastro do mentor). */
  readonly foco = input<string | null>(null);
  readonly tamanho = input(40);
  /** A foto não abriu: fica a inicial (volta a tentar quando a foto muda). */
  protected readonly falhou = linkedSignal({ source: this.foto, computation: () => false });
  protected readonly inicial = computed(
    () => [...this.nome().trim()][0]?.toLocaleUpperCase('pt-BR') ?? '?',
  );
}
