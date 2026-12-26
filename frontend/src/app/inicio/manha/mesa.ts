import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
  viewChildren,
} from '@angular/core';

import mesaEmPe from '../imagens/mesa-em-pe.avif' with { loader: 'file' };
import mesaLarga from '../imagens/mesa-larga.avif' with { loader: 'file' };
import sombraEmPe from '../imagens/sombra-em-pe.webp' with { loader: 'file' };
import sombraLarga from '../imagens/sombra-larga.webp' with { loader: 'file' };
import { daRaiz, lerAparelho, reto } from '../motor/aparelho';
import { Rolagem } from '../motor/rolagem';
import { Telefone } from '../telefone/telefone';

/** De quando a quando cada objeto voa até a mesa. */
const POUSOS = [
  [0, 0.2],
  [0.3, 0.52],
  [0.62, 0.84],
] as const;

/**
 * A mesa vista de cima, de manhã, e três objetos que pousam nela, um para cada atitude: a conversa escrita, a reunião de toda
 * semana e o telefone sem a capa. A sombra da janela, tirada da foto da mesa, passa também por cima deles. No celular os três
 * se empilham no mesmo lugar; no computador ficam lado a lado.
 */
@Component({
  selector: 'app-mesa-da-manha',
  imports: [Telefone],
  styleUrls: ['../pagina.css', './mesa.css'],
  templateUrl: './mesa.html',
})
export class MesaDaManha {
  private readonly cena = viewChild.required<ElementRef<HTMLElement>>('cena');
  private readonly preso = viewChild.required<ElementRef<HTMLElement>>('preso');
  private readonly objetos = viewChildren<ElementRef<HTMLElement>>('objeto');

  protected readonly mesa = { larga: daRaiz(mesaLarga), emPe: daRaiz(mesaEmPe) };
  protected readonly sombra = {
    larga: `url(${daRaiz(sombraLarga)})`,
    emPe: `url(${daRaiz(sombraEmPe)})`,
  };

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const medidor = new ResizeObserver(() => this.porNaLuz());
      medidor.observe(this.preso().nativeElement);
      destruir.onDestroy(() => medidor.disconnect());
      if (lerAparelho().semMovimento) return;
      const el = this.cena().nativeElement;
      el.classList.add('anda');
      destruir.onDestroy(
        rolagem.acompanhar(el, 'preso', (p) =>
          POUSOS.forEach(([a, b], i) => {
            // Rápido no ar, manso ao encostar.
            const falta = 1 - reto(p, a, b);
            el.style.setProperty(`--p${i}`, (1 - falta * falta * falta).toFixed(4));
          }),
        ),
      );
    });
  }

  /** Onde cada objeto está na mesa: é assim que a sombra de cima dele continua a da madeira. */
  private porNaLuz(): void {
    const preso = this.preso().nativeElement;
    for (const { nativeElement: el } of this.objetos()) {
      let [x, y] = [0, 0];
      for (let e: HTMLElement | null = el; e && e !== preso; e = e.offsetParent as HTMLElement) {
        x += e.offsetLeft;
        y += e.offsetTop;
      }
      el.style.setProperty('--x', `${x}px`);
      el.style.setProperty('--y', `${y}px`);
    }
  }
}
