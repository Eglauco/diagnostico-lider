import { Component, computed, input } from '@angular/core';

import { geometriaCurva, posicaoNaCurva } from '../../compartilhado/curva-carreira';
import { estiloFaixa, FAIXAS } from '../../compartilhado/faixas';
import { FaixaTela } from './roteiro';

let sequencia = 0;

/**
 * A curva da carreira em tamanho de sala de reunião: o traço se desenha, o trecho de cada faixa
 * ganha a cor dela e os líderes caem um a um no lugar (em ordem de índice, nunca na ordem em que
 * responderam). Usa a mesma geometria da curva do resto do app (curva-carreira.ts).
 */
@Component({
  selector: 'app-curva-apresentacao',
  host: { class: 'ap-curva-caixa', '[style.--razao]': 'g().largura / g().altura' },
  template: `
    <div class="ap-curva" [style.aspect-ratio]="g().largura + ' / ' + g().altura" [style.--passo]="passo()">
      <svg class="ap-curva-svg" [attr.viewBox]="'0 0 ' + g().largura + ' ' + g().altura" aria-hidden="true" focusable="false">
        <defs>
          @for (b of bandas(); track b.codigo) {
            <clipPath [attr.id]="id + '-' + b.codigo">
              <rect [attr.x]="b.x1" y="-200" [attr.width]="b.x2 - b.x1" [attr.height]="g().altura + 400" />
            </clipPath>
          }
          <linearGradient [attr.id]="id + '-brilho'" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style="stop-color: var(--ap-acento)" stop-opacity="0.28" />
            <stop offset="1" style="stop-color: var(--ap-acento)" stop-opacity="0" />
          </linearGradient>
        </defs>

        <line class="ap-curva-base" [attr.x1]="g().margemX" [attr.x2]="g().largura - g().margemX" [attr.y1]="g().base" [attr.y2]="g().base" />

        <!-- O trecho de cada faixa, pintado embaixo da curva. -->
        <path class="ap-curva-brilho" [attr.d]="g().area" [attr.fill]="'url(#' + id + '-brilho)'" />
        @for (b of bandas(); track b.codigo) {
          <path class="ap-curva-banda" [style.--i]="$index" [attr.d]="g().area" [attr.fill]="b.cor" [attr.clip-path]="'url(#' + id + '-' + b.codigo + ')'" />
          <line class="ap-curva-divisa" [attr.x1]="b.x1" [attr.x2]="b.x1" [attr.y1]="g().base" [attr.y2]="b.yTopo" />
        }

        <path class="ap-curva-traco" [attr.d]="g().curva" pathLength="1" />

        @for (c of contas(); track $index) {
          <circle class="ap-curva-ponto" [style.--i]="$index" [attr.cx]="c.x" [attr.cy]="c.y" [attr.r]="raio()" [attr.fill]="c.cor" />
        }
      </svg>

      <!-- Embaixo de cada trecho: a faixa e quantos líderes estão nela. -->
      @for (b of bandas(); track b.codigo) {
        <p class="ap-curva-legenda" [style.--i]="$index" [style.left.%]="b.centro" [style.top.%]="(g().base / g().altura) * 100">
          <span class="ap-curva-legenda-nome"><i [style.background]="b.cor"></i>{{ b.rotulo }}</span>
          <strong>{{ b.quantidade }}</strong>
        </p>
      }
    </div>
  `,
})
export class CurvaApresentacao {
  readonly pontos = input.required<{ indice: number; faixa: string }[]>();
  readonly faixas = input.required<FaixaTela[]>();
  /** No celular em pé, um desenho mais estreito deixa os pontos e o traço maiores. */
  readonly retrato = input(false);

  protected readonly id = `ap-curva-${++sequencia}`;
  protected readonly g = computed(() => (this.retrato() ? geometriaCurva(560, 400) : geometriaCurva(1000, 400)));
  protected readonly raio = computed(() => {
    const n = this.pontos().length;
    const base = this.retrato() ? 12 : 13;
    return n > 120 ? base * 0.55 : n > 60 ? base * 0.72 : base;
  });

  /** Os líderes caem um a um, mas o grupo todo entra em menos de 2 segundos. */
  protected readonly passo = computed(() => `${Math.round(Math.min(110, 1700 / Math.max(1, this.pontos().length)))}ms`);

  /** Quem tem o mesmo índice fica empilhado acima da curva. */
  protected readonly contas = computed(() => {
    const g = this.g();
    const r = this.raio();
    const repeticoes = new Map<number, number>();
    return this.pontos().map((p) => {
      const ordem = repeticoes.get(p.indice) ?? 0;
      repeticoes.set(p.indice, ordem + 1);
      const posicao = g.ponto(posicaoNaCurva(p.indice));
      return { x: posicao.x, y: posicao.y - ordem * (r * 2 + 2), cor: estiloFaixa(p.faixa)?.cor ?? FAIXAS['PLATO'].cor };
    });
  });

  /** O trecho de cada faixa no eixo da curva (índice alto à esquerda, na subida). */
  protected readonly bandas = computed(() => {
    const g = this.g();
    return this.faixas().map((f) => {
      const x1 = g.x(posicaoNaCurva(Math.min(100, f.maximo + 0.5)));
      const x2 = g.x(posicaoNaCurva(Math.max(0, f.minimo - 0.5)));
      return {
        codigo: f.codigo,
        rotulo: f.rotulo,
        quantidade: f.quantidade,
        cor: estiloFaixa(f.codigo)?.cor ?? FAIXAS['PLATO'].cor,
        x1,
        x2,
        centro: (((x1 + x2) / 2) / g.largura) * 100,
        yTopo: g.ponto(posicaoNaCurva(Math.min(100, f.maximo + 0.5))).y,
      };
    });
  });
}
