import { Component, computed, input, linkedSignal } from '@angular/core';

import { Icone } from '../icone';

/**
 * Alguém da equipe: a foto ou a inicial do nome; sem ninguém ainda, o fone. Com o selo, o fone no canto diz que é a equipe
 * de verdade: um líder não consegue pôr esse selo no próprio perfil.
 */
@Component({
  selector: 'app-rosto-da-equipe',
  imports: [Icone],
  host: { 'aria-hidden': 'true', '[style.--t.px]': 'tamanho()' },
  template: `
    @if (daFoto(); as f) {
      <img [src]="f" alt="" decoding="async" draggable="false" (error)="daFoto.set(null)" />
    } @else if (inicial(); as letra) {
      <b>{{ letra }}</b>
    } @else {
      <b><app-icone nome="suporte" [tamanho]="tamanho() * 0.54" [espessura]="1.7" /></b>
    }
    @if (selo()) {
      <i><app-icone nome="suporte" [tamanho]="tamanho() * 0.28" [espessura]="2.3" /></i>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      flex: none;
      width: var(--t);
      height: var(--t);
    }
    img,
    b {
      display: grid;
      place-items: center;
      width: 100%;
      height: 100%;
      border-radius: 50%;
      background: #1d5c49;
      color: #fff;
      font: 700 calc(var(--t) * 0.42) / 1 var(--pl-fonte, var(--font-sans));
      object-fit: cover;
    }
    i {
      position: absolute;
      right: calc(var(--t) * -0.08);
      bottom: calc(var(--t) * -0.06);
      display: grid;
      place-items: center;
      width: calc(var(--t) * 0.42);
      height: calc(var(--t) * 0.42);
      border-radius: 50%;
      background: var(--pl-destaque, #2fcb6b);
      box-shadow: 0 0 0 2px var(--em-volta, #111214);
      color: var(--pl-sobre-destaque, #07101f);
    }
  `,
})
export class RostoDaEquipe {
  readonly nome = input<string | null>(null);
  readonly foto = input<string | null>(null);
  readonly tamanho = input(44);
  readonly selo = input(false);

  /** A foto que não abriu dá lugar à inicial. */
  protected readonly daFoto = linkedSignal(() => this.foto());
  protected readonly inicial = computed(() =>
    ([...(this.nome() ?? '').trim()][0] ?? '').toLocaleUpperCase('pt-BR'),
  );
}
