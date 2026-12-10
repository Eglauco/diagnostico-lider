import { Component, input } from '@angular/core';

/**
 * Enquanto não há o que assistir (o portal recém-aberto, ou a página de uma categoria sem conteúdos
 * publicados): a curva da marca se desenha e o texto diz o que vem aí.
 */
@Component({
  selector: 'app-portal-a-caminho',
  template: `
    <section class="pl-caminho" aria-labelledby="pl-caminho-titulo">
      <svg class="pl-caminho-curva" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path class="pl-caminho-traco" d="M3.5 16.5c2.6 0 3.7-2.4 5.7-4s4.3-1.5 6.3-2.5 2.7-2.5 3.7-3.5" pathLength="1" />
        <circle class="pl-caminho-ponto" cx="19.6" cy="6.4" r="2.1" />
      </svg>
      <p class="pl-caminho-selo">Portal do Líder</p>
      <h1 id="pl-caminho-titulo">{{ titulo() }}</h1>
      <p class="pl-caminho-texto">{{ texto() }}</p>
    </section>
  `,
  styles: `
    .pl-caminho {
      display: grid;
      justify-items: center;
      margin: 12px var(--pl-margem) 0;
      padding: clamp(48px, 9vh, 96px) 24px clamp(44px, 8vh, 80px);
      border-radius: 22px;
      background:
        radial-gradient(120% 90% at 50% 0%, rgba(47, 203, 107, 0.18), rgba(47, 203, 107, 0) 60%),
        var(--pl-superficie);
      text-align: center;
    }
    .pl-caminho-curva {
      width: clamp(96px, 14vw, 140px);
      height: auto;
      margin-bottom: 18px;
      overflow: visible;
    }
    .pl-caminho-traco {
      fill: none;
      stroke: var(--pl-destaque);
      stroke-width: 1.6;
      stroke-linecap: round;
      stroke-dasharray: 1;
      stroke-dashoffset: 1;
      animation: pl-desenha 1600ms cubic-bezier(0.65, 0, 0.35, 1) 200ms forwards;
    }
    .pl-caminho-ponto {
      fill: var(--pl-destaque);
      opacity: 0;
      transform-origin: 19.6px 6.4px;
      animation: pl-ponto 500ms cubic-bezier(0.34, 1.56, 0.64, 1) 1700ms forwards;
    }
    @keyframes pl-desenha {
      to {
        stroke-dashoffset: 0;
      }
    }
    @keyframes pl-ponto {
      from {
        opacity: 0;
        transform: scale(0.2);
      }
      to {
        opacity: 1;
        transform: scale(1);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .pl-caminho-traco {
        animation: none;
        stroke-dashoffset: 0;
      }
      .pl-caminho-ponto {
        animation: none;
        opacity: 1;
      }
    }
    .pl-caminho-selo {
      margin: 0 0 10px;
      color: var(--pl-destaque);
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 2.4px;
      text-transform: uppercase;
    }
    h1 {
      max-width: 18ch;
      margin: 0;
      font-family: var(--pl-fonte-titulo);
      font-size: clamp(30px, 4.4vw, 54px);
      font-weight: 800;
      line-height: 1.02;
      letter-spacing: -0.015em;
      text-wrap: balance;
    }
    .pl-caminho-texto {
      max-width: 36em;
      margin: 16px 0 0;
      color: var(--pl-texto-2);
      font-size: clamp(16px, 1.3vw, 18px);
      line-height: 1.5;
      text-wrap: pretty;
    }
  `,
})
export class PortalACaminho {
  readonly titulo = input.required<string>();
  readonly texto = input.required<string>();
}
