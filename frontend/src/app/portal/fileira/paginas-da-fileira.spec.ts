import { signal } from '@angular/core';

import { PaginasDaFileira } from './paginas-da-fileira';

describe('As páginas de uma fileira', () => {
  /** As 21 aulas de um conteúdo, sete por página. */
  function fileira(quantos = 21, porPagina = 7, comeco = 0) {
    const cabem = signal(porPagina);
    return {
      cabem,
      paginas: new PaginasDaFileira(signal(quantos), cabem, signal(comeco)),
    };
  }

  it('avança de página em página, encosta no fim e volta ao começo', () => {
    const { paginas } = fileira(16);
    const por = [0, 1, 2, 3].map(() => {
      const inicio = paginas.inicio();
      paginas.proxima();
      return inicio;
    });
    expect(por).toEqual([0, 7, 9, 0]);
  });

  it('só mostra a seta de voltar depois do primeiro avanço', () => {
    const { paginas } = fileira();
    expect(paginas.temAntes()).toBe(false);
    paginas.proxima();
    expect(paginas.temAntes()).toBe(true);
    paginas.anterior();
    expect(paginas.inicio()).toBe(0);
    // Do começo, voltar leva ao fim.
    paginas.anterior();
    expect(paginas.inicio()).toBe(14);
  });

  it('abre no meio, com a seta de voltar à mostra', () => {
    const { paginas } = fileira(21, 7, 9);
    expect([paginas.inicio(), paginas.temAntes()]).toEqual([9, true]);
    expect([8, 9, 15, 16].map((i) => paginas.visivel(i))).toEqual([false, true, true, false]);
    paginas.anterior();
    expect(paginas.inicio()).toBe(2);
    // No fim, as últimas ocupam a página inteira.
    expect(fileira(21, 7, 19).paginas.inicio()).toBe(14);
  });

  it('não tem setas quando tudo cabe', () => {
    const { paginas } = fileira(4, 7, 2);
    expect([paginas.inicio(), paginas.temMais(), paginas.temAntes()]).toEqual([0, false, false]);
  });

  it('continua no mesmo cartão quando a janela muda de largura', () => {
    const { paginas, cabem } = fileira();
    paginas.proxima();
    cabem.set(4);
    expect(paginas.inicio()).toBe(7);
  });
});
