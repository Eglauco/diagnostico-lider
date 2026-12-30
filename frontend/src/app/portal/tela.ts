import { computed, Service, signal } from '@angular/core';

import { telaQueCombina } from '../compartilhado/util';

/** A largura da janela e o que depende dela (a margem lateral e quantos cartões cabem por fileira), e se a pessoa usa o dedo ou o mouse. */
@Service()
export class TelaDoPortal {
  readonly largura = signal(window.innerWidth);

  /** Quantos cartões cabem numa página de fileira (os outros ficam à espera da seta). */
  readonly porPagina = computed(() => {
    const l = this.largura();
    return l >= 1800 ? 7 : l >= 1400 ? 6 : l >= 1100 ? 5 : l >= 800 ? 4 : l >= 500 ? 3 : 2;
  });

  /** A margem dos lados: 60 px no computador, menos nas telas menores. */
  readonly margem = computed(() => {
    const l = this.largura();
    return l >= 1400 ? 60 : l >= 800 ? 40 : 16;
  });

  /** A janela é estreita, como a de um celular em pé: o que ficaria ao lado vai para a linha de baixo. */
  readonly estreita = computed(() => this.largura() < 600);

  /** Uma tela sem mouse, a do celular e a do tablet: as fileiras rolam com o dedo, e as setas saem. */
  readonly comDedo = telaQueCombina('(hover: none)');

  constructor() {
    let quadro = 0;
    window.addEventListener(
      'resize',
      () => {
        cancelAnimationFrame(quadro);
        quadro = requestAnimationFrame(() => this.largura.set(window.innerWidth));
      },
      { passive: true },
    );
  }
}
