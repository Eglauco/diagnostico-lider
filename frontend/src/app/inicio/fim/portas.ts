import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';

import { SISTEMA } from '../../compartilhado/enderecos';
import abertasEmPe from '../imagens/portas-abertas-em-pe.avif' with { loader: 'file' };
import abertasLargo from '../imagens/portas-abertas-largo.avif' with { loader: 'file' };
import fechadasEmPe from '../imagens/portas-em-pe.avif' with { loader: 'file' };
import filmeEmPe from '../imagens/portas-em-pe.filme' with { loader: 'file' };
import fechadasLargo from '../imagens/portas-largo.avif' with { loader: 'file' };
import filmeLargo from '../imagens/portas-largo.filme' with { loader: 'file' };
import { daRaiz, lerAparelho, reto, suave } from '../motor/aparelho';
import { ApareceEm } from '../motor/aparece-em';
import { CenaDeFilme } from '../motor/cena-de-filme';
import { Rolagem } from '../motor/rolagem';

/**
 * O fim da página: a mesma sala, agora vista da cadeira do presidente. Quem está sentado ali é quem lê. As portas se abrem,
 * a luz atravessa a mesa, e fica uma frase só, com o convite.
 */
@Component({
  selector: 'app-portas',
  imports: [ApareceEm],
  styleUrls: ['../pagina.css', './portas.css'],
  template: `
    <section class="cena escura" #cena data-escuro aria-labelledby="titulo-do-fim">
      <div class="preso">
        <picture>
          <source media="(orientation: portrait)" [srcset]="fechadas.emPe" />
          <img
            [src]="fechadas.largo"
            width="1600"
            height="906"
            alt=""
            loading="lazy"
            decoding="async"
          />
        </picture>
        <picture class="abertas">
          <source media="(orientation: portrait)" [srcset]="abertas.emPe" />
          <img
            [src]="abertas.largo"
            width="1600"
            height="897"
            alt=""
            loading="lazy"
            decoding="async"
          />
        </picture>
        <canvas #tela aria-hidden="true"></canvas>
        <span class="luz"></span>
        <h2 class="titulo" id="titulo-do-fim">
          @for (palavra of frase; track $index) {
            <span [style.--i]="$index">{{ palavra }}</span>&ngsp;
          }
        </h2>
        <div class="convite" [appApareceEm]="0.92">
          <a class="botao-primario claro" [href]="diagnostico">
            Fazer meu diagnóstico <span class="seta" aria-hidden="true">→</span>
          </a>
          <p>3 perguntas sobre a sua carreira. É&nbsp;grátis.</p>
        </div>
      </div>
    </section>
  `,
})
export class Portas {
  private readonly cena = viewChild.required<ElementRef<HTMLElement>>('cena');
  private readonly tela = viewChild.required<ElementRef<HTMLCanvasElement>>('tela');

  protected readonly diagnostico = SISTEMA + '/diagnostico';
  protected readonly frase = 'Alguém precisa ser o adulto da sala.'.split(' ');
  protected readonly fechadas = { largo: daRaiz(fechadasLargo), emPe: daRaiz(fechadasEmPe) };
  protected readonly abertas = { largo: daRaiz(abertasLargo), emPe: daRaiz(abertasEmPe) };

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
      const solta = rolagem.acompanhar(el, 'preso', (p) => {
        const abre = reto(p, 0.06, 0.74);
        filme.ir(abre);
        el.style.setProperty('--luz', suave(p, 0.2, 0.8).toFixed(4));
        el.style.setProperty('--dentro', (reto(p, 0.22, 0.6) * (this.frase.length + 1)).toFixed(3));
        const convite = suave(p, 0.62, 0.76);
        el.style.setProperty('--convite', convite.toFixed(3));
        el.classList.toggle('no-fim', convite > 0.4);
        // Sem o filme (rede lenta), a foto das portas abertas entra por cima da outra.
        if (economia) el.style.setProperty('--abertas', abre.toFixed(3));
      });
      destruir.onDestroy(() => {
        solta();
        filme.fechar();
      });
    });
  }
}
