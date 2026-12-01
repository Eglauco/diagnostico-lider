import { Service, signal } from '@angular/core';

import { Titulo } from './catalogo';

export type Variante = 'padrao' | 'top10' | 'continuar';

/** O cartão em que o mouse parou, em coordenadas da página (rola junto com ela). */
export interface PreviaAberta {
  titulo: Titulo;
  x: number;
  y: number;
  largura: number;
  altura: number;
  variante: Variante;
}

/** Quanto o mouse precisa ficar parado num cartão para a prévia abrir. */
const ESPERA_DA_PREVIA = 420;

/**
 * O que fica por cima das páginas: a prévia que cresce sobre o cartão e a janela de detalhes. As
 * duas se conversam por aqui (a prévia fecha quando a janela abre; o destaque pausa o vídeo).
 */
@Service()
export class Sobreposicoes {
  readonly previa = signal<PreviaAberta | null>(null);
  readonly janelaAberta = signal(false);
  private espera: ReturnType<typeof setTimeout> | undefined;

  agendarPrevia(titulo: Titulo, elemento: HTMLElement, variante: Variante): void {
    clearTimeout(this.espera);
    // No toque não há "passar o mouse": o cartão abre direto os detalhes.
    if (matchMedia('(hover: none)').matches) return;
    this.espera = setTimeout(() => {
      if (!elemento.isConnected || !elemento.matches(':hover') || this.janelaAberta()) return;
      const caixa = elemento.getBoundingClientRect();
      this.previa.set({
        titulo,
        x: caixa.left + window.scrollX,
        y: caixa.top + window.scrollY,
        largura: caixa.width,
        altura: caixa.height,
        variante,
      });
    }, ESPERA_DA_PREVIA);
  }

  cancelarPrevia(): void {
    clearTimeout(this.espera);
  }

  fecharPrevia(): void {
    clearTimeout(this.espera);
    this.previa.set(null);
  }
}
