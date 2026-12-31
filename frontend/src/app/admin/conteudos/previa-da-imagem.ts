import { Component, computed, input } from '@angular/core';

import { Area, MedidaDaImagem } from './imagens-do-conteudo';

/** O que a prévia põe por cima da imagem: o nome e os botões, como na tela; as áreas que o designer precisa respeitar; ou nada. */
export type ModoDaPrevia = 'tela' | 'area' | 'limpa';

/**
 * A prévia de uma imagem do conteúdo no lugar dela, na proporção exata: com o que o portal e o app escrevem por cima, com a área segura
 * marcada, ou sozinha. É um desenho: quem usa escreve ao lado o que ela é.
 */
@Component({
  selector: 'app-previa-da-imagem',
  host: { 'aria-hidden': 'true' },
  template: `
    @let m = medida();
    <div class="quadro" [style.aspect-ratio]="m.largura + ' / ' + m.altura">
      @if (url(); as u) {
        <img [src]="u" alt="" decoding="async" [style.object-position]="posicao()" />
      }
      @if (modo() === 'area') {
        <!-- O contorno do que some em alguma tela, o que fica atrás do texto e onde o rosto fica à vista. -->
        <span class="zona atras" [style]="caixa(m.texto)"><b>Texto</b></span>
        @for (s of m.selos; track $index) {
          <span class="zona atras" [style]="caixa(s)"></span>
        }
        @if (corta()) {
          <span
            class="corte"
            [style.inset]="
              m.corte.cima +
              '% ' +
              m.corte.direita +
              '% ' +
              m.corte.baixo +
              '% ' +
              m.corte.esquerda +
              '%'
            "
          ></span>
        }
        <span class="zona rosto" [style]="caixa(m.rosto)"><b>Rosto</b></span>
      } @else if (modo() === 'tela') {
        @switch (m.lugar) {
          @case ('cartao') {
            <span class="veu veu-baixo"></span>
            <span class="selo">Grátis</span>
            <span class="nome no-cartao">{{ nome() }}</span>
          }
          @case ('poster') {
            <span class="veu veu-poster"></span>
            <span class="top">TOP<b>10</b></span>
            <span class="selo no-poster">Grátis</span>
            <span class="nome nome-do-poster">{{ nome() }}</span>
          }
          @case ('destaque-largo') {
            <span class="veu veu-do-lado"></span>
            <span class="texto do-lado">
              <span class="nome">{{ nome() }}</span>
              <span class="linha">{{ tema() }}</span>
              <span class="botoes"><i class="claro">Assistir</i><i>Mais informações</i></span>
            </span>
          }
          @case ('destaque-em-pe') {
            <span class="veu veu-em-pe"></span>
            <span class="texto embaixo">
              <span class="nome">{{ nome() }}</span>
              <span class="linha">{{ tema() }}</span>
              <span class="botoes"><i class="claro">Assistir</i><i>Minha lista</i></span>
            </span>
          }
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    /* Tudo por cima da imagem é medido na largura dela: a prévia pequena mostra o mesmo desenho da tela. */
    .quadro {
      container-type: inline-size;
      position: relative;
      overflow: hidden;
      border-radius: 12px;
      background: #17181b;
      color: #fff;
      line-height: 1;
      user-select: none;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .veu {
      position: absolute;
      inset: 0;
    }
    .veu-baixo {
      background: linear-gradient(
        to top,
        rgb(0 0 0 / 0.66) 0%,
        rgb(0 0 0 / 0.12) 52%,
        rgb(0 0 0 / 0) 70%
      );
    }
    .veu-poster {
      top: 40%;
      background: linear-gradient(to bottom, rgb(5 14 11 / 0), rgb(5 14 11 / 0.9));
    }
    .veu-do-lado {
      background:
        linear-gradient(77deg, rgb(0 0 0 / 0.74) 0%, rgb(0 0 0 / 0.36) 36%, rgb(0 0 0 / 0) 62%),
        linear-gradient(to top, rgb(0 0 0 / 0.62) 0%, rgb(0 0 0 / 0) 36%);
    }
    .veu-em-pe {
      background: linear-gradient(
        to bottom,
        rgb(5 14 11 / 0) 34%,
        rgb(5 14 11 / 0.7) 62%,
        rgb(5 14 11 / 0.95) 100%
      );
    }
    .nome {
      font-family: var(--font-display);
      font-weight: 800;
      text-wrap: balance;
    }
    .no-cartao {
      position: absolute;
      right: 4cqw;
      bottom: 4.5cqw;
      left: 4cqw;
      font-size: 8cqw;
      font-stretch: 75%;
      line-height: 0.92;
      text-transform: uppercase;
    }
    .nome-do-poster {
      position: absolute;
      right: 4cqw;
      bottom: 7cqw;
      left: 4cqw;
      font-size: 13.5cqw;
      font-weight: 700;
      letter-spacing: -0.01em;
      line-height: 1.04;
      text-align: center;
    }
    .selo {
      position: absolute;
      top: 2.4cqw;
      right: 2.4cqw;
      padding: 1.2cqw 2.4cqw;
      border-radius: 1.4cqw;
      background: rgb(11 12 14 / 0.86);
      font-size: 4cqw;
      font-weight: 700;
    }
    .selo.no-poster {
      top: 4cqw;
      right: 4cqw;
      padding: 2cqw 4cqw;
      border-radius: 3cqw;
      font-size: 8cqw;
    }
    .top {
      position: absolute;
      top: 0;
      left: 0;
      display: grid;
      padding: 2.6cqw 3.4cqw;
      border-radius: 0 0 4cqw;
      background: #3fd0c9;
      color: #050e0b;
      font-size: 5.6cqw;
      font-weight: 800;
      text-align: center;
    }
    .top b {
      font-size: 9.4cqw;
    }
    .texto {
      position: absolute;
      display: grid;
    }
    .do-lado {
      bottom: 5cqw;
      left: 2.4cqw;
      width: 40cqw;
      gap: 1.5cqw;
    }
    .do-lado .nome {
      max-width: 9em;
      font-size: 6.6cqw;
      font-stretch: 75%;
      line-height: 0.88;
      text-transform: uppercase;
    }
    .do-lado .linha {
      font-size: 1.7cqw;
      font-weight: 600;
    }
    .embaixo {
      right: 4.5cqw;
      bottom: 4.5cqw;
      left: 4.5cqw;
      gap: 2.6cqw;
      text-align: center;
    }
    .embaixo .nome {
      font-size: 9.8cqw;
      letter-spacing: -0.02em;
      line-height: 1.04;
    }
    .embaixo .linha {
      color: rgb(255 255 255 / 0.8);
      font-size: 3.8cqw;
    }
    .botoes {
      display: flex;
      gap: 1cqw;
    }
    .botoes i {
      padding: 1cqw 1.9cqw;
      border-radius: 99px;
      background: rgb(128 130 138 / 0.5);
      font-size: 1.6cqw;
      font-style: normal;
      font-weight: 600;
      white-space: nowrap;
    }
    .embaixo .botoes {
      gap: 3cqw;
      margin-top: 1cqw;
    }
    .embaixo .botoes i {
      flex: 1;
      padding: 4.4cqw 2cqw;
      font-size: 4.4cqw;
    }
    .botoes .claro {
      background: #fff;
      color: #0b0b0c;
    }

    .zona {
      position: absolute;
    }
    .zona b {
      position: absolute;
      top: 5px;
      left: 5px;
      z-index: 1;
      padding: 3px 9px;
      border-radius: 99px;
      background: rgb(255 255 255 / 0.94);
      color: var(--color-abeto);
      font-size: 11.5px;
      font-weight: 700;
    }
    .atras {
      background: rgb(194 54 75 / 0.46);
    }
    .rosto {
      border: 2px dashed #fff;
      border-radius: 6px;
      background: rgb(31 138 91 / 0.22);
    }
    .corte {
      position: absolute;
      outline: 200cqw solid rgb(0 0 0 / 0.55);
      box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.9);
    }
  `,
})
export class PreviaDaImagem {
  readonly medida = input.required<MedidaDaImagem>();
  /** A imagem (nula: só o fundo). */
  readonly url = input<string | null>(null);
  /** O ponto à vista de uma imagem em outra proporção (o corte do cartão, no lugar que ainda não tem a sua). */
  readonly posicao = input('50% 50%');
  readonly nome = input.required<string>();
  readonly tema = input('');
  readonly modo = input<ModoDaPrevia>('tela');

  protected readonly corta = computed(() =>
    Object.values(this.medida().corte).some((borda) => borda > 0),
  );

  protected caixa(a: Area): Record<string, string> {
    return {
      left: `${a.x}%`,
      top: `${a.y}%`,
      width: `${a.largura}%`,
      height: `${a.altura}%`,
    };
  }
}
