import { Component, computed, input } from '@angular/core';

import {
  NOME_EM_DUAS_LINHAS,
  SIMBOLO,
  SIMBOLO_EM_24,
  SIMBOLO_MINIMO,
  SIMBOLO_PEQUENO,
} from './desenho-da-marca';

/**
 * A marca Liderança Adulta: o L sobre o A, a cadeira de quem lidera, e o nome em duas linhas ("Liderança" pisa no pé do L e
 * "Adulta", nos pés do A). O L e o nome têm a cor do texto em volta; o A leva a luz, na cor de --marca-luz (styles.css): cobre no
 * claro, âmbar no escuro. Sobre uma foto, a marca é de uma cor só: --marca-luz: currentColor. O desenho é um só para tudo:
 * scripts/marca/desenho.mjs.
 */
@Component({
  selector: 'app-marca-da-lideranca',
  host: { class: 'inline-flex shrink-0', role: 'img', 'aria-label': 'Liderança Adulta' },
  template: `
    <svg
      class="shrink-0"
      [style.width]="largura(50)"
      [style.height]="medida()"
      viewBox="0 0 50 100"
      aria-hidden="true"
      focusable="false"
    >
      <path fill="currentColor" [attr.d]="corte().L" />
      <path style="fill: var(--marca-luz); transition: fill 260ms linear" [attr.d]="corte().A" />
    </svg>
    @if (nome() !== null) {
      <svg
        class="shrink-0"
        [class]="nome()"
        [style.width]="largura(letras.largura - 50)"
        [style.height]="medida()"
        [attr.viewBox]="caixaDoNome"
        overflow="visible"
        aria-hidden="true"
        focusable="false"
      >
        <path fill="currentColor" [attr.d]="letras.d" />
      </svg>
    }
  `,
})
export class MarcaDaLideranca {
  /**
   * A altura do símbolo, em px ou numa medida do CSS ("clamp(44px, 7cqi, 68px)"). Com o nome, 40 px ou mais; sozinho, 16, 24, 32
   * ou de 40 para cima (nas outras medidas, o traço cai em meio pixel).
   */
  readonly altura = input<number | string>(40);
  /** Classes do nome, para tirá-lo quando falta espaço; null desenha só o símbolo. */
  readonly nome = input<string | null>('');

  protected readonly letras = NOME_EM_DUAS_LINHAS;
  /** O nome começa onde o símbolo termina: os dois desenhos se encostam sem sobra. */
  protected readonly caixaDoNome = `50 0 ${+(NOME_EM_DUAS_LINHAS.largura - 50).toFixed(2)} 100`;
  protected readonly corte = computed(() => {
    const altura = this.altura();
    if (typeof altura === 'string' || altura >= 40) return SIMBOLO;
    return altura === 24 ? SIMBOLO_EM_24 : SIMBOLO_PEQUENO;
  });
  protected readonly medida = computed(() => {
    const altura = this.altura();
    return typeof altura === 'number' ? `${altura}px` : altura;
  });

  /** A largura de um pedaço do desenho, que tem 100 de altura. */
  protected largura(pedaco: number): string {
    return `calc(${this.medida()} * ${+(pedaco / 100).toFixed(4)})`;
  }
}

/**
 * O símbolo dentro de um quadrado de cantos redondos, como o ícone do app: é como a marca acompanha o nome de um produto dela (o
 * Diagnóstico do Líder). Numa página com as cores de uma empresa, fica de uma cor só, para não brigar com as dela.
 */
@Component({
  selector: 'app-icone-da-marca',
  host: { class: 'inline-flex shrink-0' },
  template: `
    <svg
      [attr.width]="lado()"
      [attr.height]="lado()"
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="100" height="100" rx="27" [style.fill]="fundo()" />
      <g transform="translate(31.25 12.5) scale(.75)">
        <path style="fill: var(--color-nevoa)" [attr.d]="corte.L" />
        <path
          [style.fill]="umaCor() ? 'var(--color-nevoa)' : 'var(--color-luz)'"
          [attr.d]="corte.A"
        />
      </g>
    </svg>
  `,
})
export class IconeDaMarca {
  /** Em múltiplos de 16 px, o símbolo cai inteiro na grade de pixels e sai nítido em qualquer tela. */
  readonly lado = input(32);
  readonly fundo = input('var(--color-abeto)');
  readonly umaCor = input(false);

  protected readonly corte = SIMBOLO_MINIMO;
}
