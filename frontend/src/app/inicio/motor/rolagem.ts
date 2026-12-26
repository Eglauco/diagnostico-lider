import { Injectable } from '@angular/core';

import { entre } from './aparelho';

/**
 * De onde até onde a rolagem conta. preso: enquanto a tela presa dentro da parte está parada (0: encostou no alto; 1: vai
 * soltar). chegada: enquanto a parte sobe (0: a ponta dela apareceu embaixo; 1: encostou no alto). passagem: do instante em
 * que aparece ao instante em que some.
 */
export type Trecho = 'preso' | 'chegada' | 'passagem';

interface Cena {
  el: HTMLElement;
  trecho: Trecho;
  topo: number;
  altura: number;
  alvo: number;
  atual: number;
  vendo: boolean;
  aoMudar: (andamento: number, vendo: boolean) => void;
}

/** Quanto a cena demora para alcançar o dedo (ms): sem isto, a roda do mouse anda aos trancos. */
const INERCIA = 95;

/**
 * A rolagem da página, para as cenas que andam com ela. A pessoa rola do jeito de sempre (nada prende nem muda a velocidade);
 * só o que as cenas mostram é que chega um instante depois, macio. Uma conta por quadro da tela, para todas.
 */
@Injectable({ providedIn: 'root' })
export class Rolagem {
  private readonly cenas = new Set<Cena>();
  private pedido = 0;
  private antes = 0;
  private medidor?: ResizeObserver;
  /** Algo mudou de lugar: o próximo quadro mede de novo, uma vez só para todas. */
  private porMedir = false;

  /** Devolve a função que para de acompanhar. */
  acompanhar(el: HTMLElement, trecho: Trecho, aoMudar: Cena['aoMudar']): () => void {
    const cena: Cena = {
      el,
      trecho,
      topo: 0,
      altura: 0,
      alvo: 0,
      atual: -1,
      vendo: false,
      aoMudar,
    };
    this.cenas.add(cena);
    if (this.cenas.size === 1) this.ligar();
    this.medidor?.observe(el);
    this.medir();
    return () => {
      this.cenas.delete(cena);
      this.medidor?.unobserve(el);
      if (!this.cenas.size) this.desligar();
    };
  }

  private readonly acordar = () => {
    if (this.pedido) return;
    this.antes = performance.now();
    this.pedido = requestAnimationFrame(this.andar);
  };

  private readonly medir = () => {
    this.porMedir = true;
    this.acordar();
  };

  private readonly andar = (agora: number) => {
    this.pedido = 0;
    const passo = 1 - Math.exp(-entre(agora - this.antes, 8, 64) / INERCIA);
    this.antes = agora;
    const tela = window.innerHeight;
    const y = window.scrollY;
    if (this.porMedir) {
      this.porMedir = false;
      for (const c of this.cenas) {
        // A parte dela ainda não foi calculada (aos-poucos.ts): medir agora faria a conta toda de uma vez. O medidor avisa.
        if (c.el.checkVisibility?.({ contentVisibilityAuto: true }) === false) continue;
        const r = c.el.getBoundingClientRect();
        c.topo = r.top + y;
        c.altura = r.height;
      }
    }
    let falta = false;
    for (const c of this.cenas) {
      if (!c.altura) continue;
      const vendo = y + tela > c.topo - tela * 0.25 && y < c.topo + c.altura + tela * 0.25;
      const anda =
        c.trecho === 'preso'
          ? (y - c.topo) / Math.max(1, c.altura - tela)
          : (y + tela - c.topo) / (c.trecho === 'chegada' ? tela : c.altura + tela);
      c.alvo = entre(anda, 0, 1);
      // Fora da vista ou na primeira conta, vai direto: ninguém vê, e um salto por link não passa o filme inteiro.
      const antes = c.atual;
      if (c.atual < 0 || !vendo) c.atual = c.alvo;
      else c.atual += (c.alvo - c.atual) * passo;
      if (Math.abs(c.alvo - c.atual) < 0.0002) c.atual = c.alvo;
      else falta = true;
      if (c.atual !== antes || vendo !== c.vendo) {
        c.vendo = vendo;
        c.aoMudar(c.atual, vendo);
      }
    }
    if (falta) this.acordar();
  };

  private ligar(): void {
    window.addEventListener('scroll', this.acordar, { passive: true });
    window.addEventListener('resize', this.medir);
    // Uma imagem ou uma parte que chegou muda a altura da página: as cenas de baixo descem.
    this.medidor = new ResizeObserver(this.medir);
    this.medidor.observe(document.body);
  }

  private desligar(): void {
    window.removeEventListener('scroll', this.acordar);
    window.removeEventListener('resize', this.medir);
    this.medidor?.disconnect();
    cancelAnimationFrame(this.pedido);
    this.pedido = 0;
  }
}
