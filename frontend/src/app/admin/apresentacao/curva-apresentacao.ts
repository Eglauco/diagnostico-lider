import { DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';

import {
  bolinhasNaCurva,
  geometriaCurva,
  medidasDasBolinhas,
  posicaoNaCurva,
  rotularBolinhas,
  tamanhoDoNumero,
  textoDaQuantidade,
  trechoDoIndice,
  TRECHOS,
} from '../../compartilhado/curva-carreira';
import { estiloFaixa, FAIXAS } from '../../compartilhado/faixas';
import { FaixaTela } from './roteiro';

let sequencia = 0;

/** O número ao lado de cada bolinha, em unidades do desenho (ele cresce junto com o palco). */
const FONTE_DO_NUMERO = 20;

/**
 * A curva da carreira em tamanho de sala de reunião: o traço se desenha, o trecho de cada faixa
 * ganha a cor dela e as bolinhas caem uma a uma no lugar, cada uma com quantos líderes estão naquele
 * trecho do índice (a mesma conta do resto do app, em curva-carreira.ts). Ninguém é identificado.
 */
@Component({
  selector: 'app-curva-apresentacao',
  imports: [DecimalPipe],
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

        @for (b of grupo(); track b.trecho) {
          <circle class="ap-curva-ponto" [style.--i]="$index" [attr.cx]="b.x" [attr.cy]="b.y" [attr.r]="b.r" [attr.fill]="b.cor" />
          <text class="ap-curva-numero" [style.--i]="$index" [attr.x]="b.numero.x" [attr.y]="b.numero.y" [attr.font-size]="fonte">{{ b.texto }}</text>
        }
      </svg>

      <!-- Embaixo de cada trecho: a faixa e quantos líderes estão nela. -->
      @for (b of bandas(); track b.codigo) {
        <p class="ap-curva-legenda" [style.--i]="$index" [style.left.%]="b.centro" [style.top.%]="(g().base / g().altura) * 100">
          <span class="ap-curva-legenda-nome"><i [style.background]="b.cor"></i>{{ b.rotulo }}</span>
          <strong>{{ b.quantidade | number }}</strong>
        </p>
      }
    </div>
  `,
})
export class CurvaApresentacao {
  /** Os líderes por índice e faixa (quantidade); sem quantidade, cada ponto é um líder. */
  readonly pontos = input.required<{ indice: number; faixa: string; quantidade?: number }[]>();
  readonly faixas = input.required<FaixaTela[]>();
  /** No celular em pé, um desenho mais estreito deixa as bolinhas e o traço maiores. */
  readonly retrato = input(false);

  protected readonly id = `ap-curva-${++sequencia}`;
  protected readonly fonte = FONTE_DO_NUMERO;
  protected readonly g = computed(() => (this.retrato() ? geometriaCurva(560, 400) : geometriaCurva(1000, 400)));

  /**
   * Uma bolinha por trecho do índice, com a área proporcional à quantidade e o número ao lado; a cor
   * é a da faixa de quem é maioria no trecho. O traço brilha: o número fica um pouco mais longe dele.
   */
  protected readonly grupo = computed(() => {
    const g = this.g();
    const quantidades = new Array<number>(TRECHOS).fill(0);
    const faixas = Array.from({ length: TRECHOS }, () => new Map<string, number>());
    for (const p of this.pontos()) {
      const trecho = trechoDoIndice(p.indice);
      const quantidade = p.quantidade ?? 1;
      quantidades[trecho] += quantidade;
      faixas[trecho].set(p.faixa, (faixas[trecho].get(p.faixa) ?? 0) + quantidade);
    }
    const bolinhas = bolinhasNaCurva(quantidades, g, medidasDasBolinhas(g));
    const textos = bolinhas.map((b) => textoDaQuantidade(b.quantidade));
    const numeros = rotularBolinhas(
      bolinhas,
      textos.map((t) => tamanhoDoNumero(t, FONTE_DO_NUMERO)),
      g,
      { vao: 5, traco: 10 },
    );
    return bolinhas
      .map((b, i) => {
        const faixa = [...faixas[b.trecho]].reduce((a, c) => (c[1] > a[1] ? c : a))[0];
        return { ...b, cor: estiloFaixa(faixa)?.cor ?? FAIXAS['PLATO'].cor, texto: textos[i], numero: numeros[i] };
      })
      .sort((a, b) => a.x - b.x);
  });

  /** As bolinhas caem uma a uma, da subida para a queda, em menos de 2 segundos. */
  protected readonly passo = computed(() => `${Math.round(Math.min(110, 1700 / Math.max(1, this.grupo().length)))}ms`);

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
