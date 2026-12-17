import { Component, computed, input } from '@angular/core';

import { COR_DA_STORE } from './dados-da-loja';

/**
 * A prévia da página da dedicatória do livro autografado, na confirmação da troca: o nome que o líder escreve
 * aparece na hora, à mão. É o único desenho da Store que fica na tela, porque muda com o que a pessoa digita;
 * as fotos dos itens são JPEG na S3 (scripts/fotos-da-loja gera as iniciais com o mesmo traço). Decorativa:
 * o texto ao lado explica o que ela mostra.
 */
@Component({
  selector: 'app-previa-da-dedicatoria',
  template: `
    <svg viewBox="198 60 146 184" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      <rect x="54" y="44" width="292" height="214" rx="6" fill="#1f3f5f" />
      <path d="M62 50 Q130 42 200 54 L200 252 Q130 240 62 248 Z" fill="#ece5d6" />
      <path d="M184 52 Q193 53 200 54 L200 252 Q193 251 184 250 Z" fill="#000" opacity=".1" />
      <path d="M338 50 Q270 42 200 54 L200 252 Q270 240 338 248 Z" fill="#f6f1e6" />
      <path d="M200 54 Q207 53 216 52 L216 250 Q207 251 200 252 Z" fill="#000" opacity=".05" />
      <rect x="236" y="76" width="72" height="5" rx="2.5" fill="#a39d90" />
      <rect x="250" y="86" width="44" height="4" rx="2" fill="#c4bdaf" />
      <g transform="rotate(-5 268 160)">
        @for (l of linhas(); track $index) {
          <text
            class="mao"
            [attr.x]="218 + $index * 2"
            [attr.y]="inicio() + $index * 24"
            [attr.font-size]="$index === linhaDoNome() ? tamanhoDoNome() : 12.5"
          >{{ l }}</text>
        }
        <g [attr.transform]="'translate(0 ' + (linhas().length > 3 ? 10 : 0) + ')'">
          <path class="assinatura" d="M234 210 c6 -16 12 -17 11 -2 s8 -13 13 -3 s6 -9 11 1 s8 -8 14 -3 c4 3 12 2 20 -4" />
          <path class="assinatura fina" d="M230 221 q42 -6 90 -10" />
        </g>
      </g>
    </svg>
  `,
  host: { '[style.--cor]': 'cor' },
  styles: `
    :host {
      display: block;
      overflow: hidden;
      background: radial-gradient(80% 85% at 50% 28%, color-mix(in srgb, var(--cor) 24%, #26272c), #141518 80%);
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .mao {
      fill: #1f2f6b;
      font-family: 'Segoe Script', 'Snell Roundhand', 'Apple Chancery', 'Brush Script MT', cursive;
    }
    .assinatura {
      fill: none;
      stroke: #1f2f6b;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .assinatura.fina {
      stroke-width: 1.2;
      opacity: 0.75;
    }
  `,
})
export class PreviaDaDedicatoria {
  /** O tom do fundo: o da Store. */
  protected readonly cor = COR_DA_STORE;
  /** O nome que o líder escreveu. */
  readonly nome = input('');

  /** A dedicatória, em linhas: o nome curto cabe com o "Para"; o longo desce para a linha de baixo. */
  protected readonly linhas = computed(() => {
    const n = this.nome().trim() || 'você';
    const nome = n.length <= 8 ? [`Para ${n},`] : ['Para', `${n},`];
    return [...nome, 'que a sua curva', 'siga subindo.'];
  });
  protected readonly linhaDoNome = computed(() => (this.linhas().length > 3 ? 1 : 0));
  protected readonly inicio = computed(() => (this.linhas().length > 3 ? 116 : 128));
  /** O nome diminui para caber na página (a letra cursiva ocupa cerca de 0,58 do tamanho por letra). */
  protected readonly tamanhoDoNome = computed(() => {
    const l = this.linhas()[this.linhaDoNome()].length;
    return Math.max(9, Math.min(18, Math.floor(108 / (l * 0.58))));
  });
}
