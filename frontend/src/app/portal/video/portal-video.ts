import {
  Component,
  effect,
  ElementRef,
  input,
  output,
  signal,
  untracked,
  viewChild,
  ViewEncapsulation,
} from '@angular/core';

import { Video } from '../catalogo';
import { montarTocador } from './montar-tocador';
import type { Tocador } from './tocador';

/**
 * O vídeo sem controles dos trailers (destaque, prévia e detalhes): cobre a área como uma foto e só
 * aparece quando começa a tocar, então a capa fica por baixo até lá. Começa sem som (o navegador só
 * deixa assim) e é decorativo: fica fora do leitor de tela e do Tab.
 */
@Component({
  selector: 'app-portal-video',
  template: `<div #tela class="pv-tela"></div>`,
  styles: `
    app-portal-video {
      position: absolute;
      inset: 0;
      overflow: hidden;
      container-type: size;
      opacity: 0;
      pointer-events: none;
      transition: opacity 700ms ease;
    }
    app-portal-video.tocando {
      opacity: 1;
    }
    /* O iframe de um player não tem object-fit: o 16:9 cresce até cobrir a área e o que sobra fica de fora. */
    .pv-tela {
      position: absolute;
      top: 50%;
      left: 50%;
      width: max(100cqw, 177.78cqh);
      height: max(100cqh, 56.25cqw);
      transform: translate(-50%, -50%);
    }
  `,
  encapsulation: ViewEncapsulation.None,
  host: { '[class.tocando]': 'tocando()', 'aria-hidden': 'true', inert: '' },
})
export class PortalVideo {
  readonly video = input.required<Video>();
  readonly som = input(false);
  readonly repetir = input(false);
  readonly pausado = input(false);
  /** Começou a tocar (a capa por baixo já pode sumir). */
  readonly comecou = output();
  /** O som foi pedido e o navegador não deixou: o vídeo segue sem ele, e o botão precisa contar isso. */
  readonly emudeceu = output();
  readonly acabou = output();

  private readonly alvo = viewChild.required<ElementRef<HTMLDivElement>>('tela');
  private readonly tocador = signal<Tocador | null>(null);
  protected readonly tocando = signal(false);

  constructor() {
    // Trocar de vídeo desmonta o anterior.
    effect((aoLimpar) => {
      const video = this.video();
      const alvo = this.alvo().nativeElement;
      const tocador = untracked(() =>
        montarTocador(
          video,
          alvo,
          {
            titulo: 'Trailer',
            tocar: !this.pausado(),
            mudo: !this.som(),
            repetir: this.repetir(),
          },
          (aviso) => {
            if (aviso.tipo === 'andou') this.tocou();
            else if (aviso.tipo === 'mudo') this.emudeceu.emit();
            else if (aviso.tipo === 'acabou') this.acabou.emit();
          },
        ),
      );
      this.tocador.set(tocador);
      aoLimpar(() => {
        this.tocador.set(null);
        this.tocando.set(false);
        tocador?.desmontar();
      });
    });
    effect(() => this.tocador()?.som(!this.som()));
    effect(() => {
      const tocador = this.tocador();
      if (this.pausado()) tocador?.pausar();
      else tocador?.tocar();
    });
  }

  private tocou(): void {
    if (this.tocando()) return;
    this.tocando.set(true);
    this.comecou.emit();
  }
}
