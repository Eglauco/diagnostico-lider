import { NgOptimizedImage } from '@angular/common';
import { booleanAttribute, Component, computed, input } from '@angular/core';

import { imagemDe, Titulo } from '../catalogo';
import { FocoDaFoto } from '../imagens';

/**
 * A foto da capa de um conteúdo (a mesma das fileiras do catálogo, em 16:9), para quem lê reconhecer de que conteúdo a
 * conversa fala: miniatura no Escrever e, larga, faixa no topo do post. Sem o nome desenhado: quem usa escreve o nome.
 */
@Component({
  selector: 'app-capa-do-conteudo',
  imports: [NgOptimizedImage, FocoDaFoto],
  host: { 'aria-hidden': 'true' },
  template: `<img [ngSrc]="foto()" [focoDe]="foto()" fill [sizes]="tamanhos()" [priority]="comPrioridade()" alt="" />`,
  styles: `
    :host {
      position: relative;
      display: block;
      flex: none;
      /* Quem usa a capa escolhe a largura (no celular, menor). */
      width: var(--capa-largura, 112px);
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: 8px;
      background: #26282c;
    }
    img {
      object-fit: cover;
    }
  `,
})
export class CapaDoConteudo {
  readonly titulo = input.required<Titulo>();
  readonly tamanhos = input('(min-width: 1024px) 10vw, 30vw');
  /** Numa faixa bem mais larga que alta, a foto do destaque largo: a do cartão perderia a cabeça de quem está nela. */
  readonly larga = input(false, { transform: booleanAttribute });
  /** A maior imagem da página (o topo da roda): carrega antes das outras. */
  readonly prioridade = input(false);

  /**
   * O NgOptimizedImage não deixa mudar o priority depois que a foto carregou (NG02953), e o mural reordena os posts ao
   * trocar de filtro ou de cenário: vale o primeiro valor que a capa recebeu.
   */
  private prioridadeInicial: boolean | undefined;
  protected comPrioridade(): boolean {
    return (this.prioridadeInicial ??= this.prioridade());
  }

  protected readonly foto = computed(() => (this.larga() ? imagemDe(this.titulo(), 'destaqueLargo') : this.titulo().foto));
}
