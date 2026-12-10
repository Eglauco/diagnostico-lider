import { NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { PortalCapa } from '../capa/portal-capa';
import { PortalCartao } from '../cartao/portal-cartao';
import { duracao, iniciais, Mentor, Titulo } from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { Icone } from '../icone';
import { FocoDaFoto } from '../imagens';
import { NUMEROS_DO_TOP } from './numeros-top10';
import { Sobreposicoes, Variante } from '../sobreposicoes';
import { TelaDoPortal } from '../tela';

let contador = 0;

/**
 * Uma fileira de títulos que anda de página em página pelas setas (uma página = os cartões que
 * cabem na tela). A seta de voltar só aparece depois do primeiro avanço; no fim, a fileira volta
 * ao começo. Os cartões fora da página ficam inertes, para o Tab não sair da tela.
 */
@Component({
  selector: 'app-portal-fileira',
  imports: [NgOptimizedImage, NgTemplateOutlet, RouterLink, PortalCapa, PortalCartao, Icone, FocoDaFoto],
  templateUrl: './portal-fileira.html',
  styleUrl: './portal-fileira.css',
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
  protected readonly manter = MANTER_ROLAGEM;
  protected readonly idDoNome = `pl-fileira-${++contador}`;
  /** As duas camadas do número do Top 10: o contorno e, por cima, o miolo da cor do fundo. */
  protected readonly camadas = ['pl-contorno', 'pl-miolo'];
  protected readonly numeros = NUMEROS_DO_TOP;

  protected readonly pagina = signal(0);
  protected readonly moveu = signal(false);
  /** Quantos cartões aparecem por página (o tamanho deles é o mesmo das outras fileiras). */
  protected readonly porPagina = computed(() => Math.max(1, this.tela.porPagina() - this.reservados()));
  protected readonly paginas = computed(() => Math.max(1, Math.ceil(this.itens().length / this.porPagina())));
  /** O primeiro cartão à mostra. Na última página, a fileira encosta no fim em vez de sobrar espaço. */
  protected readonly inicio = computed(() => {
    const n = this.porPagina();
    return Math.max(0, Math.min(this.pagina() * n, this.itens().length - n));
  });

  constructor() {
    // Mudou a largura da janela (outro número de cartões por página): fica numa página que existe.
    effect(() => {
      const ultima = this.paginas() - 1;
      untracked(() => this.pagina.update((p) => Math.min(p, ultima)));
    });
  }

  protected visivel(indice: number): boolean {
    const inicio = this.inicio();
    return indice >= inicio && indice < inicio + this.porPagina();
  }

  protected proxima(): void {
    this.sobreposicoes.fecharPrevia();
    this.moveu.set(true);
    this.pagina.update((p) => (p >= this.paginas() - 1 ? 0 : p + 1));
  }

  protected anterior(): void {
    this.sobreposicoes.fecharPrevia();
    this.pagina.update((p) => (p <= 0 ? this.paginas() - 1 : p - 1));
  }

  protected rotuloTop(t: Titulo, posicao: number): string {
    return `${posicao}º${this.ordem() ? '' : ' lugar'}: ${t.nome}, ${this.catalogo.nomeDaCategoria(t)}, ${duracao(t)}`;
  }
}
