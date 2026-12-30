import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Icone } from '../icone';
import { CartaoDoEncontro } from './cartao-do-encontro';
import { CartaoDoItem } from './cartao-do-item';
import { COR_DA_STORE, creditos, Edicao, fmt, Opcao, restamPoucos } from './dados-da-loja';
import { duracao, ehEncontro } from './encontros';
import { EscolherData } from './escolher-data';
import { arranjoDasFotos, GaleriaDoItem } from './galeria-do-item';
import { ICONE_DA_SITUACAO, LojaDoPortal } from './loja-do-portal';
import { MiniaturaDoItem } from './miniatura-do-item';
import { TrocaDialogo } from './troca-dialogo';

/**
 * Um item da Loja: o que você recebe, quando chega, quem entrega, o limite e o cancelamento,
 * tudo antes do clique. A ação (pedir, fixar como meta ou "Avise-me") fica numa barra presa embaixo no
 * celular e num cartão fixo ao lado no computador. Os itens abrem com as fotos (a galeria, que no computador tem a
 * coluna da largura exata do mosaico). Num encontro ao vivo, as datas ficam no cartão da ação, e a data escolhida já vai
 * marcada para a confirmação.
 */
@Component({
  selector: 'app-item-da-loja-pagina',
  imports: [RouterLink, Icone, CartaoDoEncontro, CartaoDoItem, EscolherData, GaleriaDoItem, MiniaturaDoItem, TrocaDialogo],
  templateUrl: './item-da-loja-pagina.html',
  styleUrls: ['../jornada/jornada-base.css', '../jornada/pagina-de-detalhe.css', './loja-base.css', './item-da-loja-pagina.css'],
  host: { '[class.com-barra]': 'temBarra()' },
})
export class ItemDaLojaPagina {
  /** O id do item, da rota (/portal-lider/loja/:item). */
  readonly id = input.required<string>({ alias: 'item' });
  protected readonly loja = inject(LojaDoPortal);
  protected readonly fmt = fmt;
  protected readonly restamPoucos = restamPoucos;
  protected readonly creditos = creditos;
  protected readonly duracao = duracao;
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
  protected readonly encontro = computed(() => {
    const it = this.item();
    return !!it && ehEncontro(it);
  });
  /** A data marcada. Com uma data só, ela já vem marcada; uma leitura nova da Loja não desfaz a escolha. */
  protected readonly data = linkedSignal<Opcao[], string>({
    source: () => this.item()?.opcoes ?? [],
    computation: (opcoes, antes) => {
      if (opcoes.some((o) => o.id === antes?.value)) return antes!.value;
      return opcoes.length === 1 ? opcoes[0].id : '';
    },
  });
  /** As datas aparecem para quem ainda não tem vaga; para escolher, só quando dá para pedir e há mais de uma. */
  protected readonly mostraDatas = computed(() => {
    const it = this.item();
    return !!it && !it.minhaVaga && it.opcoes.length + it.esgotadas.length > 0;
  });
  protected readonly escolheData = computed(
    () => this.estado()?.situacao === 'trocar' && (this.item()?.opcoes.length ?? 0) > 1,
  );
  protected readonly podeAvisar = computed(() => {
    const it = this.item();
    return !!it && this.loja.podePedirAviso(it);
  });
  protected readonly textoDoAviso = computed(() => {
    const it = this.item();
    if (!it) return '';
    if (this.loja.avisos().has(it.id)) return 'Vamos avisar você';
    if (this.estado()?.situacao !== 'esgotado') return 'Avise-me quando abrir';
    if (!this.encontro()) return 'Avise-me quando voltar';
    return it.esgotadas.length ? 'Avise-me se abrir uma vaga' : 'Avise-me quando abrir uma data';
  });
  /** A barra de baixo do celular só existe quando há uma ação. */
  protected readonly temBarra = computed(() => {
    const s = this.estado()?.situacao;
    return !!this.item()?.minhaVaga || this.podeAvisar() || (!!s && s !== 'limite' && s !== 'consulta');
  });
  /** Os outros encontros, pela data. */
  protected readonly outrosEncontros = computed(() =>
    this.encontro()
      ? this.loja
          .encontros()
          .filter((i) => i.id !== this.id())
          .slice(0, 4)
      : [],
  );
  /** A tiragem limitada no cartão da ação: só quando restam poucos e dá para pedir ou juntar créditos. */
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
      .outrosItens()
      .filter((i) => i.id !== this.id())
      .sort((a, b) => Math.abs(a.preco - saldo) - Math.abs(b.preco - saldo))
      .slice(0, 3)
      .sort((a, b) => a.preco - b.preco);
  });
}
