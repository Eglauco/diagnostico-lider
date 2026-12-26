import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';

import filmeEmPe from '../imagens/amanhecer-em-pe.filme' with { loader: 'file' };
import filmeLargo from '../imagens/amanhecer-largo.filme' with { loader: 'file' };
import manhaEmPe from '../imagens/manha-em-pe.avif' with { loader: 'file' };
import manhaLarga from '../imagens/manha-larga.avif' with { loader: 'file' };
import noiteEmPe from '../imagens/limpa-em-pe.avif' with { loader: 'file' };
import noiteLarga from '../imagens/limpa-larga.avif' with { loader: 'file' };
import { daRaiz, lerAparelho, mistura, reto, suave } from '../motor/aparelho';
import { CenaDeFilme } from '../motor/cena-de-filme';
import { Rolagem } from '../motor/rolagem';

/** O relógio da cena, em minutos: a noite passa depressa, e o tempo anda devagar quando clareia (no filme, perto das 6h). */
const RELOGIO = [
  [0, 22 * 60 + 47],
  [0.3, 29 * 60 + 10],
  [0.6, 30 * 60 + 24],
  [1, 33 * 60],
];
const aHora = (luz: number): number => {
  const i = Math.max(
    1,
    RELOGIO.findIndex(([ate]) => luz <= ate),
  );
  const [[a, de], [b, ate]] = [RELOGIO[i - 1], RELOGIO[i]];
  return Math.round(mistura(de, ate, reto(luz, a, b)));
};

/**
 * A noite acaba: a mesma sala, já sem as crianças, passa das 22:47 à manhã de segunda enquanto a pessoa desce a página. A luz,
 * o céu e a cidade são de um filme; o relógio corre junto.
 */
@Component({
  selector: 'app-amanhecer',
  styleUrls: ['../pagina.css', './amanhecer.css'],
  template: `
    <section class="cena" #cena data-escuro aria-labelledby="titulo-da-mesa">
      <div class="preso">
        <picture>
          <source media="(orientation: portrait)" [srcset]="noite.emPe" />
          <img
            [src]="noite.larga"
            width="1920"
            height="1078"
            alt=""
            loading="lazy"
            decoding="async"
          />
        </picture>
        <picture class="manha">
          <source media="(orientation: portrait)" [srcset]="manha.emPe" />
          <img
            [src]="manha.larga"
            width="1920"
            height="1078"
            alt=""
            loading="lazy"
            decoding="async"
          />
        </picture>
        <canvas #tela aria-hidden="true"></canvas>
        <h2 class="titulo" id="titulo-da-mesa">A mesma mesa, sem as crianças.</h2>
        <p class="relogio" aria-hidden="true"><span #dia>Segunda</span> <b #hora>9:00</b></p>
        <p class="texto">
          Adulto não é duro: é honesto e confia na própria capacidade e na do outro. Grosseria,
          aqui, é um erro do mesmo tamanho que passar a mão na cabeça.
        </p>
      </div>
    </section>
  `,
})
export class Amanhecer {
  private readonly cena = viewChild.required<ElementRef<HTMLElement>>('cena');
  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>('tela');
  private readonly dia = viewChild.required<ElementRef<HTMLElement>>('dia');
  private readonly hora = viewChild.required<ElementRef<HTMLElement>>('hora');

  protected readonly noite = { larga: daRaiz(noiteLarga), emPe: daRaiz(noiteEmPe) };
  protected readonly manha = { larga: daRaiz(manhaLarga), emPe: daRaiz(manhaEmPe) };

  constructor() {
    const rolagem = inject(Rolagem);
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const { semMovimento, economia } = lerAparelho();
      if (semMovimento) return;
      const el = this.cena().nativeElement;
      el.classList.add('anda');
      const filme = new CenaDeFilme(this.tela().nativeElement, {
        deitado: filmeLargo,
        emPe: filmeEmPe,
      });
      const hora = this.hora().nativeElement;
      const dia = this.dia().nativeElement;
      const solta = rolagem.acompanhar(el, 'preso', (p) => {
        const luz = reto(p, 0.1, 0.78);
        filme.ir(luz);
        el.style.setProperty('--titulo', suave(p, 0.02, 0.12).toFixed(3));
        el.style.setProperty('--texto', suave(p, 0.7, 0.84).toFixed(3));
        // Sem o filme (rede lenta), a foto da noite dá lugar à da manhã.
        if (economia) el.style.setProperty('--luz', luz.toFixed(3));
        const m = aHora(luz);
        const h = Math.floor(m / 60) % 24;
        hora.textContent = h + ':' + String(m % 60).padStart(2, '0');
        dia.textContent = m < 24 * 60 ? 'Domingo' : 'Segunda';
      });
      destruir.onDestroy(() => {
        solta();
        filme.fechar();
      });
    });
  }
}
