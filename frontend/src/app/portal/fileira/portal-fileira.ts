import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { PortalCapa } from '../capa/portal-capa';
import { PortalCartao } from '../cartao/portal-cartao';
import { duracao, iniciais, Mentor, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { Sobreposicoes, Variante } from '../sobreposicoes';
import { TelaDoPortal } from '../tela';
import { NUMEROS_DO_TOP } from './numeros-top10';
import { PaginasDaFileira } from './paginas-da-fileira';

let contador = 0;

/** Até quantos por página os cartões de uma fileira numerada curta crescem para ocupar a linha. */
const NUMERADOS_POR_PAGINA = 4;

/**
 * Uma fileira de títulos. Com o mouse, anda de página em página pelas setas (uma página = os cartões que cabem na tela), e os cartões fora da
 * página ficam inertes, para o Tab não sair da tela. Com o dedo, rola solta, com um pedaço do próximo cartão à mostra.
 */
@Component({
  selector: 'app-portal-fileira',
  imports: [NgOptimizedImage, NgTemplateOutlet, RouterLink, PortalCapa, PortalCartao, Icone, FocoDaFoto],
  templateUrl: './portal-fileira.html',
  styleUrls: ['./fileira-base.css', './portal-fileira.css'],
})
export class PortalFileira {
  readonly nome = input.required<string>();
  /** A linha embaixo do nome (as fileiras montadas no painel podem ter). */
  readonly frase = input('');
  readonly itens = input.required<Titulo[]>();
  readonly variante = input<Variante>('padrao');
  /** Numerada pela ordem que o painel escolheu, não por um ranking: o rótulo diz "1º", não "1º lugar". */
  readonly ordem = input(false);
  /** Vagas de cartão reservadas à esquerda (a faixa de coleção põe o painel ali). */
  readonly reservados = input(0);
  /** Sem o título à mostra (a faixa de coleção tem o seu); continua lá para leitores de tela. */
  readonly nomeVisivel = input(true);
  /** A fileira de um mentor: a foto dele (ou as iniciais) vai antes do nome. */
  readonly mentor = input<Mentor | null>(null);
  /** Para onde o nome leva (a página do mentor); sem ele, o nome é só o título. */
  readonly link = input<string[] | null>(null);

  protected readonly iniciais = iniciais;

  protected readonly tela = inject(TelaDoPortal);
  protected readonly sobreposicoes = inject(Sobreposicoes);
  private readonly catalogo = inject(CatalogoDoPortal);
  private readonly planos = inject(PlanosDoPortal);
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly idDoNome = `pl-fileira-${++contador}`;
  /** As duas camadas do número do Top 10: o contorno e, por cima, o miolo da cor do fundo. */
  protected readonly camadas = ['pl-contorno', 'pl-miolo'];
  protected readonly numeros = NUMEROS_DO_TOP;

  protected readonly numerada = computed(() => this.variante() === 'top10');
  /** Quantos cartões aparecem por página: os de uma numerada curta crescem até ocupar a linha, e os outros têm sempre o mesmo tamanho. */
  protected readonly porPagina = computed(() => {
    const cabem = this.tela.porPagina();
    return this.numerada() ? Math.min(cabem, Math.max(NUMERADOS_POR_PAGINA, this.itens().length)) : cabem;
  });
  protected readonly paginas = new PaginasDaFileira(
    computed(() => this.itens().length),
    computed(() => Math.max(1, this.porPagina() - this.reservados())),
  );
  /** Na faixa de coleção com o painel ao lado, os cartões entram por baixo dele: ela anda sempre pelas setas. */
  protected readonly comDedo = computed(() => this.tela.comDedo() && !this.reservados());
  /** A numerada curta que cabe inteira numa tela larga ocupa a linha também no tablet deitado, sem o pedaço do próximo. */
  private readonly cabeInteira = computed(() => this.numerada() && this.tela.porPagina() > 4 && this.itens().length <= this.porPagina());
  protected readonly mostraOProximo = computed(() => this.comDedo() && !this.cabeInteira());
  /** Com o dedo, quantos cartões cabem na tela, com o pedaço do próximo. Os numerados são mais largos (o número e o cartaz): cabem menos. */
  protected readonly cabem = computed(() => {
    const n = this.porPagina();
    if (!this.numerada()) return n + 0.2;
    return n > 2 ? n - 0.7 : 1.6;
  });

  protected proxima(): void {
    this.sobreposicoes.fecharPrevia();
    this.paginas.proxima();
  }

  protected anterior(): void {
    this.sobreposicoes.fecharPrevia();
    this.paginas.anterior();
  }

  protected rotuloTop(t: Titulo, posicao: number): string {
    const plano = this.planos.sinalDe(t);
    return `${posicao}º${this.ordem() ? '' : ' lugar'}: ${[t.nome, plano?.falado, this.catalogo.nomeDaCategoria(t), duracao(t)].filter(Boolean).join(', ')}`;
  }
}
