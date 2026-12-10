import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Colecao } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { PortalFileira } from '../fileira/portal-fileira';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { TelaDoPortal } from '../tela';

let contador = 0;

/**
 * A faixa de coleção em destaque: um fundo próprio (a imagem enviada no painel ou, sem ela, as ondas
 * de luz da marca e a curva verde que sobe até o ponto), à esquerda o nome desenhado, o selo, a
 * descrição e o "Ver tudo", e à direita os cartões. O painel ocupa duas vagas de cartão; os cartões
 * têm o tamanho das outras fileiras. Em telas estreitas, o painel vai para cima dos cartões.
 */
@Component({
  selector: 'app-portal-colecao',
  imports: [RouterLink, PortalFileira, Icone, NgOptimizedImage, FocoDaFoto],
  templateUrl: './portal-colecao.html',
  styleUrls: ['./portal-colecao.css', './portal-colecao-fundo.css'],
})
export class PortalColecao {
  readonly colecao = input.required<Colecao>();

  private readonly tela = inject(TelaDoPortal);
  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly idDoNome = `pl-colecao-${++contador}`;
  protected readonly itens = computed(() => this.catalogo.titulosDaColecao(this.colecao()));
  /** Painel ao lado dos cartões quando cabem pelo menos 5 por fileira; senão, em cima deles. */
  protected readonly aoLado = computed(() => this.tela.porPagina() >= 5);

  /**
   * A imagem de fundo (nula: o fundo desenhado). Com o painel ao lado, a faixa é larga; empilhada,
   * fica em pé e o recorte usa a altura da foto, então pede um tamanho maior.
   */
  protected readonly fundo = computed(() => {
    const chave = this.colecao().fundo;
    return chave ? `${chave}?ar=${this.aoLado() ? '3:1' : '2:3'}` : null;
  });
  /** A imagem aparece devagar quando termina de chegar; até lá (ou se falhar), fica o degradê da marca. */
  protected readonly fundoPronto = linkedSignal({ source: () => this.colecao().fundo, computation: () => false });
}
