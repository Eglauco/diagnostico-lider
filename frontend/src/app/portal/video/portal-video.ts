import type Player from '@vimeo/player';
import { Component, effect, ElementRef, input, output, signal, untracked, viewChild, ViewEncapsulation } from '@angular/core';

import { urlDoVideo, Video } from '../catalogo';
import { carregarSdkDoVimeo, iframeDoVimeo } from './vimeo';

const nada = () => undefined;

/**
 * O vídeo sem controles dos trailers (destaque, prévia e detalhes): cobre a área como uma foto e só
 * aparece quando começa a tocar, então a capa fica por baixo até lá. O de exemplo toca num <video>;
 * o do Vimeo, no player dele sem a barra. Começa sem som (o navegador só deixa assim) e é decorativo:
 * fica fora do leitor de tela e do Tab.
 */
@Component({
  selector: 'app-portal-video',
  template: `
    @if (video().exemplo; as caminho) {
      <video
        #tela
        class="pv-tela"
        [src]="urlDoVideo(caminho)"
        autoplay
        muted
        playsinline
        [muted]="!som()"
        [loop]="repetir()"
        (playing)="tocou()"
        (ended)="acabou.emit()"
      ></video>
    } @else {
      <div #vimeo class="pv-vimeo"></div>
    }
  `,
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
    .pv-tela {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    /* O iframe do Vimeo não tem object-fit: o 16:9 cresce até cobrir a área e o que sobra fica de fora. */
    .pv-vimeo {
      position: absolute;
      top: 50%;
      left: 50%;
      width: max(100cqw, 177.78cqh);
      height: max(100cqh, 56.25cqw);
      transform: translate(-50%, -50%);
    }
    .pv-vimeo iframe {
      display: block;
      width: 100%;
      height: 100%;
      border: 0;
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
  readonly acabou = output();

  private readonly tela = viewChild<ElementRef<HTMLVideoElement>>('tela');
  private readonly alvo = viewChild<ElementRef<HTMLDivElement>>('vimeo');
  private readonly player = signal<Player | null>(null);
  protected readonly tocando = signal(false);
  protected readonly urlDoVideo = urlDoVideo;

  constructor() {
    // O do Vimeo: monta o iframe e liga o SDK; trocar de vídeo desmonta o anterior.
    effect((aoLimpar) => {
      const video = this.video();
      const alvo = this.alvo()?.nativeElement;
      if (!alvo || !video.vimeo) return;
      const iframe = iframeDoVimeo(
        video,
        { autoplay: 1, muted: 1, controls: 0, keyboard: 0, loop: untracked(this.repetir) ? 1 : 0 },
        'Trailer',
      );
      if (!iframe) return;
      iframe.tabIndex = -1;
      alvo.replaceChildren(iframe);
      let ativo = true;
      let criado: Player | null = null;
      carregarSdkDoVimeo()
        .then((Sdk) => {
          if (!ativo) return;
          criado = new Sdk(iframe);
          criado.on('playing', () => this.tocou());
          criado.on('ended', () => this.acabou.emit());
          this.player.set(criado);
        })
        .catch(nada);
      aoLimpar(() => {
        ativo = false;
        this.player.set(null);
        this.tocando.set(false);
        void criado?.destroy().catch(nada);
        alvo.replaceChildren();
      });
    });
    // Som e pausa valem para os dois (o <video> recebe o som pelo [muted]).
    effect(() => {
      const player = this.player();
      const som = this.som();
      if (player) void player.setMuted(!som).then(() => (som ? player.setVolume(1) : 0)).catch(nada);
    });
    effect(() => {
      const pausado = this.pausado();
      const player = this.player();
      const tela = this.tela()?.nativeElement;
      if (pausado) {
        tela?.pause();
        void player?.pause().catch(nada);
      } else {
        void tela?.play().catch(nada);
        void player?.play().catch(nada);
      }
    });
  }

  protected tocou(): void {
    if (this.tocando()) return;
    this.tocando.set(true);
    this.comecou.emit();
  }
}
