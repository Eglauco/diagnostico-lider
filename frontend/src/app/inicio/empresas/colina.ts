import { afterNextRender, Component, DestroyRef, ElementRef, inject, signal } from '@angular/core';

import { alturaNaCurva, posicaoNaCurva } from '../../compartilhado/curva-carreira';

type Faixa = 'ascensao' | 'plato' | 'travada';

/** O índice de cada líder do exemplo, como sairia no diagnóstico. */
const GRUPO: Record<Faixa, number[]> = {
  ascensao: [97, 91, 86, 81, 77, 72],
  plato: [68, 66, 63, 61, 58, 56, 54, 51, 49, 47, 45, 43, 41],
  travada: [35, 28, 21, 13, 5],
};
const PEDACOS = 56;
const CHAO = 372;
/** Quanto a parte de trás da colina fica para o lado e para cima da parte da frente. */
const FUNDO = { x: 50, y: -36 };
const RAIO = 14;

const x = (t: number) => 20 + t * 470;
const y = (t: number) => CHAO - alturaNaCurva(t) * 236;
const n = (v: number) => v.toFixed(1);

/** O alto da colina, em fatias: a que olha para a janela (à esquerda) é mais clara. */
const topo = Array.from({ length: PEDACOS }, (_, i) => {
  const [a, b] = [i / PEDACOS, (i + 1) / PEDACOS];
  const sobe = (y(a) - y(b)) / (x(b) - x(a));
  const claro = 46 + Math.max(-1, Math.min(1, sobe)) * 13;
  return {
    d: `M${n(x(a))} ${n(y(a))}L${n(x(b) + 0.6)} ${n(y(b))}l${FUNDO.x} ${FUNDO.y}L${n(x(a) + FUNDO.x)} ${n(y(a) + FUNDO.y)}Z`,
    cor: `hsl(164 26% ${claro.toFixed(1)}%)`,
  };
});

const frente = `M${n(x(0))} ${CHAO}${topo.map((_, i) => `L${n(x(i / PEDACOS))} ${n(y(i / PEDACOS))}`).join('')}L${n(x(1))} ${n(y(1))}V${CHAO}Z`;
const lado = `M${n(x(1))} ${n(y(1))}l${FUNDO.x} ${FUNDO.y}V${CHAO + FUNDO.y}L${n(x(1))} ${CHAO}Z`;

/** Cada líder é uma esfera em cima da colina, uma mais à frente, outra mais atrás. */
const lideres = (Object.keys(GRUPO) as Faixa[])
  .flatMap((faixa) => GRUPO[faixa].map((indice) => ({ faixa, indice })))
  .map(({ faixa, indice }, i) => {
    const t = posicaoNaCurva(indice);
    const z = [0.2, 0.74, 0.44, 0.92, 0.08, 0.6][i % 6];
    const inclina = (y(t - 0.01) - y(t + 0.01)) / (x(t + 0.01) - x(t - 0.01));
    const comprimento = Math.hypot(1, inclina);
    const raio = RAIO * (1 - z * 0.14);
    const [px, py] = [x(t) + z * FUNDO.x, y(t) + z * FUNDO.y];
    return {
      faixa,
      z,
      raio,
      cx: px - (inclina / comprimento) * raio,
      cy: py - raio / comprimento,
      sombra: `translate(${n(px + 3)} ${n(py)}) rotate(${n((-Math.atan(inclina) * 180) / Math.PI)})`,
      ordem: (i * 7) % 24,
    };
  })
  .sort((a, b) => b.z - a.z);

/**
 * "O retrato do grupo": a curva da carreira virou uma colina, e cada líder cai onde o diagnóstico dele o coloca. As contas
 * são as de compartilhado/curva-carreira.ts. É um exemplo, e a legenda diz isso.
 */
@Component({
  selector: 'app-colina',
  host: { '[class.espera]': 'espera()' },
  template: `
    <svg
      viewBox="0 0 560 384"
      role="img"
      aria-label="Exemplo com 24 líderes na curva da carreira: 6 em ascensão, 13 no platô e 5 com a carreira travada."
    >
      <defs>
        <linearGradient id="colina-frente" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#1d4a40" />
          <stop offset="1" stop-color="#0f2b26" />
        </linearGradient>
        @for (c of cores; track c.faixa) {
          <radialGradient [attr.id]="'esfera-' + c.faixa" cx="0.34" cy="0.28" r="0.8">
            <stop offset="0" [attr.stop-color]="c.luz" />
            <stop offset="0.45" [attr.stop-color]="c.cor" />
            <stop offset="1" [attr.stop-color]="c.sombra" />
          </radialGradient>
        }
      </defs>
      @for (f of topo; track $index) {
        <path
          [attr.d]="f.d"
          [attr.fill]="f.cor"
          [attr.stroke]="f.cor"
          stroke-width="1.4"
          stroke-linejoin="round"
        />
      }
      <path [attr.d]="lado" fill="#0a1f1b" />
      <path [attr.d]="frente" fill="url(#colina-frente)" />
      @for (l of lideres; track $index) {
        <ellipse
          class="sombra"
          [attr.transform]="l.sombra"
          [attr.rx]="l.raio * 0.95"
          [attr.ry]="l.raio * 0.36"
          [style.--i]="l.ordem"
        />
      }
      @for (l of lideres; track $index) {
        <circle
          class="lider"
          [attr.cx]="l.cx"
          [attr.cy]="l.cy"
          [attr.r]="l.raio"
          [attr.fill]="'url(#esfera-' + l.faixa + ')'"
          [style.--i]="l.ordem"
        />
      }
      @for (r of rotulos; track r.nome) {
        <text class="quantos" [attr.x]="r.x" y="326">{{ r.quantos }}</text>
        <text class="onde" [attr.x]="r.x" y="354">{{ r.nome }}</text>
      }
    </svg>
    <p>Exemplo com 24 líderes.</p>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
    }
    .sombra {
      fill: #04110e;
      opacity: 0.42;
    }
    text {
      font-family: var(--font-display);
      font-stretch: 92%;
      text-anchor: middle;
      fill: #fff;
    }
    .quantos {
      font-size: 54px;
      font-weight: 620;
      letter-spacing: -0.03em;
    }
    .onde {
      font-size: 22px;
      font-weight: 500;
    }
    p {
      margin-top: 10px;
      padding-inline: 20px;
      font-size: 15px;
      color: var(--color-abeto-2);
    }
    /* Cada um cai no seu lugar, bate e assenta. */
    .lider {
      transition:
        translate 900ms calc(var(--i) * 45ms)
          linear(
            0,
            0.06 14%,
            0.25 28%,
            0.56 42%,
            1 57%,
            0.9 66%,
            0.88 70%,
            0.9 74%,
            1 83%,
            0.98 91%,
            1
          ),
        opacity 200ms calc(var(--i) * 45ms) linear;
    }
    .sombra {
      transition: opacity 420ms calc(var(--i) * 45ms + 260ms) ease-out;
    }
    :host(.espera) .lider {
      translate: 0 -300px;
      opacity: 0;
    }
    :host(.espera) .sombra {
      opacity: 0;
    }
    @media (min-width: 1024px) {
      .quantos {
        font-size: 46px;
      }
      .onde {
        font-size: 17px;
      }
      p {
        padding: 0;
      }
    }
  `,
})
export class Colina {
  protected readonly topo = topo;
  protected readonly frente = frente;
  protected readonly lado = lado;
  protected readonly lideres = lideres;
  protected readonly cores = [
    { faixa: 'ascensao', luz: '#8fe3bd', cor: '#1f8a5b', sombra: '#0b4a30' },
    { faixa: 'plato', luz: '#ffdf9e', cor: '#cf8a14', sombra: '#6f4500' },
    { faixa: 'travada', luz: '#ff9fae', cor: '#c2364b', sombra: '#6d1423' },
  ];
  protected readonly rotulos = [
    { nome: 'Em ascensão', quantos: GRUPO.ascensao.length, x: x(0.335) },
    { nome: 'No platô', quantos: GRUPO.plato.length, x: x(0.615) },
    { nome: 'Travadas', quantos: GRUPO.travada.length, x: x(0.87) },
  ];
  /** Já montada, mas ainda não chegou à tela: as esferas esperam no alto. */
  protected readonly espera = signal(false);

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const olho = new IntersectionObserver(
        ([e]) => {
          this.espera.set(!e.isIntersecting);
          if (e.isIntersecting) olho.disconnect();
        },
        { threshold: 0.55 },
      );
      olho.observe(el);
      destruir.onDestroy(() => olho.disconnect());
    });
  }
}
