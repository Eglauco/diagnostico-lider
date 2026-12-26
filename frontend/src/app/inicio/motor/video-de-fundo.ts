import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

import { daRaiz, lerAparelho } from './aparelho';

/** Um vídeo curto, sem som, nas duas formas (deitada e em pé) e nos dois formatos: o leve e o que todo navegador toca. */
export interface VideoDeFundo {
  deitado: { av1: string; h264: string };
  emPe: { av1: string; h264: string };
}

/**
 * Um vídeo sem som que toca sozinho por cima da foto dele: só é baixado quando a pessoa está chegando, só toca enquanto
 * aparece, e só cobre a foto depois que começou. Com pouco movimento ou economia de dados, fica a foto.
 */
@Directive({
  selector: 'video[appVideoDeFundo]',
  host: {
    '[muted]': 'true',
    loop: '',
    playsinline: '',
    preload: 'none',
    'aria-hidden': 'true',
    tabindex: '-1',
    disableRemotePlayback: '',
  },
})
export class VideoDeFundoDirective {
  readonly appVideoDeFundo = input.required<VideoDeFundo>();

  constructor() {
    const video = inject<ElementRef<HTMLVideoElement>>(ElementRef).nativeElement;
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const { semMovimento, economia } = lerAparelho();
      if (semMovimento || economia) return;
      const emPe = matchMedia('(orientation: portrait)');
      const leve = video.canPlayType('video/mp4; codecs="av01.0.08M.08"') === 'probably';
      const por = () => {
        const { av1, h264 } = this.appVideoDeFundo()[emPe.matches ? 'emPe' : 'deitado'];
        video.classList.remove('rodando');
        video.src = daRaiz(leve ? av1 : h264);
      };
      let vendo = false;
      const tocar = () => {
        if (!video.src) por();
        // O navegador pode recusar (modo de pouca bateria do iPhone): fica a foto.
        video.play().catch(() => undefined);
      };
      const girou = () => {
        if (!video.src) return;
        por();
        if (vendo) tocar();
      };
      const comecou = () => video.classList.add('rodando');
      video.addEventListener('playing', comecou);
      emPe.addEventListener('change', girou);
      const perto = new IntersectionObserver(
        ([e]) => {
          vendo = e.isIntersecting;
          if (vendo) tocar();
          else video.pause();
        },
        { rootMargin: '60% 0px' },
      );
      perto.observe(video);
      destruir.onDestroy(() => {
        perto.disconnect();
        emPe.removeEventListener('change', girou);
        video.removeEventListener('playing', comecou);
        video.pause();
        video.removeAttribute('src');
        video.load();
      });
    });
  }
}
