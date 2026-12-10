import { NgOptimizedImage } from '@angular/common';
import { booleanAttribute, Component, computed, input } from '@angular/core';

import { iniciais, Mentor } from '../catalogo';
import { FocoDaFoto } from '../imagens';

/**
 * A imagem grande de um mentor, no topo da página dele e no carrossel da tela Mentores:
 * - a capa enviada no painel, no ponto de foco escolhido;
 * - sem capa, uma montada com a foto: a própria foto desfocada enche o fundo (as cores dela) e a
 *   nítida fica à direita, sumindo para o lado do texto (em cima, no celular);
 * - sem foto, o fundo desenhado da marca com as iniciais grandes.
 * O véu fica com quem usa, porque cada tela escurece um canto diferente.
 */
@Component({
  selector: 'app-mentor-midia',
  imports: [NgOptimizedImage, FocoDaFoto],
  template: `
    @if (mentor().capa; as capa) {
      <img [ngSrc]="capa" [focoDe]="capa" fill [priority]="prioridade()" sizes="100vw" alt="" class="pl-capa-imagem" />
    } @else if (mentor().foto; as foto) {
      <img [ngSrc]="foto" fill [priority]="prioridade()" ngSrcset="240w, 640w" sizes="240px" alt="" class="pl-ambiente" />
      <span class="pl-brilho"></span>
      <span class="pl-retrato">
        <img
          [ngSrc]="foto"
          [focoDe]="foto"
          fill
          [priority]="prioridade()"
          ngSrcset="240w, 640w"
          sizes="(min-width: 800px) 760px, 100vw"
          alt=""
        />
      </span>
    } @else {
      <span class="pl-desenho"></span>
      <span class="pl-iniciais-capa">{{ letras() }}</span>
    }
  `,
  styleUrl: './mentor-midia.css',
  host: { 'aria-hidden': 'true' },
})
export class MentorMidia {
  readonly mentor = input.required<Mentor>();
  /** A imagem da primeira tela (o LCP): carrega antes das outras. */
  readonly prioridade = input(false, { transform: booleanAttribute });

  protected readonly letras = computed(() => iniciais(this.mentor().nome));
}
