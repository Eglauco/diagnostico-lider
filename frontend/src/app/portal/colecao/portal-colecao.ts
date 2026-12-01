import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Colecao, titulosDaColecao } from '../catalogo';
import { PortalFileira } from '../fileira/portal-fileira';
import { Icone } from '../icone';
import { TelaDoPortal } from '../tela';

let contador = 0;

/**
 * A faixa de coleção em destaque: um fundo próprio (as ondas de luz da marca e a curva verde que
 * sobe até o ponto), à esquerda o nome desenhado, o selo, a descrição e o "Ver tudo", e à direita os
 * cartões. O painel ocupa duas vagas de cartão; os cartões têm o tamanho das outras fileiras. Em
 * telas estreitas, o painel vai para cima dos cartões.
 */
@Component({
  selector: 'app-portal-colecao',
  imports: [RouterLink, PortalFileira, Icone],
  templateUrl: './portal-colecao.html',
  styleUrls: ['./portal-colecao.css', './portal-colecao-fundo.css'],
})
export class PortalColecao {
  readonly colecao = input.required<Colecao>();

  private readonly tela = inject(TelaDoPortal);
  protected readonly idDoNome = `pl-colecao-${++contador}`;
  protected readonly itens = computed(() => titulosDaColecao(this.colecao()));
  /** Painel ao lado dos cartões quando cabem pelo menos 5 por fileira; senão, em cima deles. */
  protected readonly aoLado = computed(() => this.tela.porPagina() >= 5);
}
