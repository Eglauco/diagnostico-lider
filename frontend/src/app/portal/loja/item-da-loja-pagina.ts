import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { CartaoDoItem } from './cartao-do-item';
import { COR_DA_STORE, creditos, Edicao, fmt, restamPoucos } from './dados-da-loja';
import { arranjoDasFotos, GaleriaDoItem } from './galeria-do-item';
import { ICONE_DA_SITUACAO, LojaDoPortal } from './loja-do-portal';
import { MiniaturaDoItem } from './miniatura-do-item';
import { TrocaDialogo } from './troca-dialogo';

/**
 * Um item da Store: o que você recebe, quando chega, quem entrega, o limite e o cancelamento,
 * tudo antes do clique. A ação (trocar, fixar como meta ou "Avise-me") fica numa barra presa embaixo no
 * celular e num cartão fixo ao lado no computador. Os itens abrem com as fotos (a galeria, que no computador tem a
 * coluna da largura exata do mosaico).
 */
@Component({
  selector: 'app-item-da-loja-pagina',
  imports: [RouterLink, Icone, CartaoDoItem, GaleriaDoItem, MiniaturaDoItem, TrocaDialogo],
  templateUrl: './item-da-loja-pagina.html',
  styleUrls: ['../jornada/jornada-base.css', '../jornada/pagina-de-detalhe.css', './loja-base.css', './item-da-loja-pagina.css'],
  host: { '[class.com-barra]': 'temBarra()' },
})
export class ItemDaLojaPagina {
  /** O id do item, da rota (/portal-lider/store/:item). */
  readonly id = input.required<string>({ alias: 'item' });
  protected readonly loja = inject(LojaDoPortal);
  protected readonly fmt = fmt;
  protected readonly restamPoucos = restamPoucos;
  protected readonly creditos = creditos;
  /** A coluna das fotos tem a largura do mosaico, para nenhuma foto ficar com sobra em volta. */
  protected readonly arranjo = computed(() => arranjoDasFotos(this.item()?.fotos.length ?? 0));
  protected readonly item = computed(() => this.loja.item(this.id()));
  /** O tom da vitrine dos itens sem foto (o mesmo da miniatura). */
  protected readonly cor = COR_DA_STORE;
  protected readonly estado = computed(() => {
    const it = this.item();
    return it ? this.loja.estado(it) : null;
  });
  protected readonly icone = computed(() => ICONE_DA_SITUACAO[this.estado()?.situacao ?? 'consulta']);
  protected readonly eMeta = computed(() => this.loja.meta() === this.id());
  /** A barra de baixo do celular só existe quando há uma ação. */
  protected readonly temBarra = computed(() => {
    const s = this.estado()?.situacao;
    return !!s && s !== 'limite' && s !== 'consulta';
  });
  /** A tiragem limitada no cartão da ação: só quando restam poucos e dá para trocar ou juntar créditos. */
  protected readonly restam = computed<Edicao | null>(() => {
    const ed = this.item()?.edicao;
    const s = this.estado()?.situacao;
    return ed && restamPoucos(ed) && (s === 'trocar' || s === 'quase' || s === 'adiante') ? ed : null;
  });

  constructor() {
    void this.loja.carregar(false);
  }

  /** Os itens com o preço mais perto do seu saldo (menos este). */
  protected readonly perto = computed(() => {
    const saldo = this.loja.saldo();
    return this.loja
      .itens()
      .filter((i) => i.id !== this.id())
      .sort((a, b) => Math.abs(a.preco - saldo) - Math.abs(b.preco - saldo))
      .slice(0, 3)
      .sort((a, b) => a.preco - b.preco);
  });
}
