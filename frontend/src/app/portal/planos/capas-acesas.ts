import { NgOptimizedImage } from '@angular/common';
import { booleanAttribute, Component, input } from '@angular/core';

import { Titulo } from '../catalogo';
import { FocoDaFoto } from '../imagens';

/** Entre uma capa e a próxima, na onda de luz (ms). */
const PASSO = 55;

/**
 * As capas do catálogo se acendendo, uma depois da outra, na parede inclinada atrás de um título: o que o plano abre, em imagem. É cenário:
 * os nomes e os números ficam no texto de quem usa.
 */
@Component({
  selector: 'app-capas-acesas',
  imports: [FocoDaFoto, NgOptimizedImage],
  template: `
    @for (t of titulos(); track t.id + $index) {
      <span class="capa" [style.animation-delay.ms]="espera($index)"
        ><img
          [ngSrc]="t.foto + '?ar=16:9'"
          [focoDe]="t.foto"
          fill
          [priority]="primeiro() && $index < 9"
          sizes="(min-width: 1024px) 18vw, 40vw"
          alt=""
      /></span>
    }
  `,
  host: { 'aria-hidden': 'true', '[class.apagadas]': 'apagadas()' },
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(var(--colunas, 3), minmax(0, 1fr));
      align-content: start;
      gap: 8px;
      transform: rotate(-7deg);
    }
    .capa {
      position: relative;
      display: block;
      overflow: hidden;
      border-radius: 8px;
      background: #26282c;
      aspect-ratio: 16 / 9;
    }
    img {
      object-fit: cover;
    }
    :host(.apagadas) .capa {
      opacity: 0.2;
    }
    @media (min-width: 860px) {
      :host {
        --colunas: 6;
        gap: 12px;
      }
    }
    @media (prefers-reduced-motion: no-preference) {
      :host(:not(.apagadas)) .capa {
        animation: acender 700ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
      }
    }
    /* Só a opacidade e a sombra: numa parede de capas, o celular não engasga. */
    @keyframes acender {
      0% {
        opacity: 0.2;
      }
      45% {
        opacity: 1;
        box-shadow: 0 0 0 1.5px var(--pl-ouro-claro);
      }
      100% {
        opacity: 1;
        box-shadow: 0 0 0 1.5px rgba(255, 215, 166, 0);
      }
    }
  `,
})
export class CapasAcesas {
  readonly titulos = input.required<Titulo[]>();
  /** Ainda não é a hora: ficam no escuro, no mesmo lugar. */
  readonly apagadas = input(false, { transform: booleanAttribute });
  /** Quanto a onda espera para começar (ms). */
  readonly atraso = input(0);
  /** A parede é o que se vê primeiro na página: as de cima carregam antes. */
  readonly primeiro = input(false, { transform: booleanAttribute });

  protected espera(i: number): number {
    return this.atraso() + i * PASSO;
  }
}
