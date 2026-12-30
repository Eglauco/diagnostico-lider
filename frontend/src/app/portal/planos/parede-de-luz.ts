import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
} from '@angular/core';

import { semMovimento } from '../../compartilhado/util';
import { Titulo } from '../catalogo';
import { FocoDaFoto } from '../imagens';
import { TelaDoPortal } from '../tela';

/** Entre uma diagonal e a próxima, na onda de luz (ms). */
const PASSO = 95;

/**
 * O catálogo inteiro numa parede em perspectiva, atrás da chamada da tela do Premium. Ela começa como está hoje, escura, com só os
 * gratuitos acesos; a câmera chega, a luz corre a parede em diagonal e tudo se acende. No computador, a parede acompanha o ponteiro de
 * leve. É cenário: os nomes, os números e o que o plano abre ficam no texto. Quem pediu menos movimento a vê parada e acesa.
 */
@Component({
  selector: 'app-parede-de-luz',
  imports: [FocoDaFoto, NgOptimizedImage],
  template: `
    <div class="camera">
      <div class="plano" [style.--colunas]="colunas()">
        @for (c of capas(); track $index) {
          <span class="capa" [class.livre]="!c.titulo.bloqueado" [style.--vez.ms]="c.vez"
            ><img
              [ngSrc]="c.titulo.foto + '?ar=16:9'"
              [focoDe]="c.titulo.foto"
              fill
              [priority]="$index >= colunas() && $index < colunas() * 2"
              sizes="(min-width: 700px) 22vw, 46vw"
              alt=""
          /></span>
        }
      </div>
    </div>
    <span class="feixe"></span>
  `,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: block;
      overflow: hidden;
      perspective: 1100px;
      perspective-origin: 50% 24%;
    }
    .camera {
      position: absolute;
      inset: 0;
      transform: rotateX(calc(var(--cima, 0) * -2.4deg)) rotateY(calc(var(--lado, 0) * 3.4deg));
      transform-style: preserve-3d;
      transition: transform 700ms cubic-bezier(0.2, 0.7, 0.2, 1);
    }
    .plano {
      position: absolute;
      top: 50%;
      left: 50%;
      display: grid;
      grid-template-columns: repeat(var(--colunas), minmax(0, 1fr));
      gap: 10px;
      width: 190%;
      transform: translate(-50%, -50%) rotateX(32deg) rotateZ(-13deg);
    }
    .capa {
      position: relative;
      display: block;
      overflow: hidden;
      border-radius: 10px;
      background: #26282c;
      opacity: 0.95;
      aspect-ratio: 16 / 9;
    }
    img {
      object-fit: cover;
    }
    /* O contorno dourado de cada capa quando a luz chega nela. */
    .capa::after {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      box-shadow:
        inset 0 0 0 2px var(--pl-ouro-claro),
        inset 0 0 60px rgba(255, 190, 110, 0.55);
      content: '';
      opacity: 0;
    }
    .feixe {
      position: absolute;
      inset: -30% -10%;
      background: radial-gradient(
        34% 44% at 50% 50%,
        rgba(255, 190, 110, 0.4),
        rgba(242, 166, 90, 0) 72%
      );
      opacity: 0.8;
      transform: translate(27%, -14%);
    }
    @media (min-width: 700px) {
      .plano {
        gap: 16px;
        width: 138%;
      }
    }
    @media (prefers-reduced-motion: no-preference) {
      .plano {
        animation: chegar 2600ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }
      .capa {
        animation: acender-a-capa 900ms ease-out calc(420ms + var(--vez)) both;
      }
      .capa::after {
        animation: brilhar 1100ms ease-out calc(420ms + var(--vez)) both;
      }
      .capa.livre {
        animation: none;
      }
      .feixe {
        animation: passar 2100ms cubic-bezier(0.45, 0, 0.3, 1) 260ms both;
      }
    }
    @keyframes chegar {
      from {
        transform: translate(-50%, -40%) rotateX(50deg) rotateZ(-21deg) scale(1.16);
      }
    }
    /* Só a opacidade e a posição se mexem: com tantas capas, o celular não engasga. */
    @keyframes acender-a-capa {
      from {
        opacity: 0.12;
      }
    }
    @keyframes brilhar {
      from,
      to {
        opacity: 0;
      }
      38% {
        opacity: 1;
      }
    }
    @keyframes passar {
      0% {
        opacity: 0;
        transform: translateX(-52%);
      }
      35% {
        opacity: 1;
      }
    }
  `,
})
export class ParedeDeLuz {
  readonly titulos = input.required<Titulo[]>();
  private readonly tela = inject(TelaDoPortal);

  protected readonly colunas = computed(() => (this.tela.largura() < 700 ? 4 : 6));
  /** As capas que enchem a parede (repetidas, se o catálogo for pequeno), com a vez de cada uma: a luz sai de baixo, à esquerda. */
  protected readonly capas = computed(() => {
    const titulos = this.titulos();
    const colunas = this.colunas();
    const linhas = colunas === 4 ? 6 : 5;
    if (!titulos.length) return [];
    return Array.from({ length: colunas * linhas }, (_, i) => ({
      titulo: titulos[i % titulos.length],
      vez: (linhas - 1 - Math.floor(i / colunas) + (i % colunas)) * PASSO,
    }));
  });

  constructor() {
    const { nativeElement: aqui } = inject<ElementRef<HTMLElement>>(ElementRef);
    const destruir = inject(DestroyRef);
    // Fora dos sinais: mexer o ponteiro não redesenha a página.
    afterNextRender(() => {
      if (semMovimento() || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
      const seguir = (e: PointerEvent) => {
        aqui.style.setProperty('--lado', ((e.clientX / innerWidth) * 2 - 1).toFixed(3));
        aqui.style.setProperty('--cima', ((e.clientY / innerHeight) * 2 - 1).toFixed(3));
      };
      addEventListener('pointermove', seguir, { passive: true });
      destruir.onDestroy(() => removeEventListener('pointermove', seguir));
    });
  }
}
