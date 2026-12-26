import { computed, DestroyRef, effect, inject, Signal, signal, untracked } from '@angular/core';

import { semMovimento, telaQueCombina } from '../../compartilhado/util';
import { disponivel, Titulo, Video } from '../catalogo';
import { NomeDoIcone } from '../icone';
import { Sobreposicoes } from '../sobreposicoes';

/** Quanto tempo o rosto fica sozinho antes do primeiro trailer (o mesmo do destaque da Início). */
const ESPERA_DO_PRIMEIRO = 2500;
/** O trailer que acabou some devagar (o tempo da transição do CSS)… */
const SAIDA = 700;
/** …e o rosto aparece um pouco antes do próximo. */
const INTERVALO = 1200;

type Fase = 'espera' | 'trailer' | 'saindo' | 'intervalo' | 'fim';

export interface DadosDosTrailers {
  /** Os conteúdos do mentor, os mais vistos antes. */
  conteudos: Signal<Titulo[]>;
  /** O conteúdo do botão grande (continuar ou assistir): o trailer dele passa primeiro. */
  principal: Signal<{ titulo: Titulo } | null>;
  /** O id do mentor: trocar de mentor recomeça do rosto. */
  mentor: Signal<string | null>;
  /** A capa: fora da tela, o trailer pausa. */
  capa: Signal<HTMLElement | undefined>;
}

/**
 * Os trailers dos conteúdos do mentor passando na capa da página dele. O rosto abre a página; depois os
 * trailers entram sem som, um por vez (o do conteúdo principal primeiro), com o rosto de volta entre um e
 * outro e no fim. Enquanto um trailer aparece, o botão de assistir da capa é o do conteúdo dele
 * (conteudoNaCapa); com o rosto, a capa fica sem esse botão. No celular passa só o do conteúdo principal,
 * para poupar o plano de dados; com "menos movimento" no aparelho, nenhum. Pausa no botão, com a
 * janela de detalhes ou a prévia de um conteúdo aberta, com a capa fora da tela e com a aba escondida.
 * Crie num campo do componente (usa inject e effect).
 */
export class TrailersDoMentor {
  private readonly sobreposicoes = inject(Sobreposicoes);
  private readonly celular = telaQueCombina('(max-width: 799px)');

  /** A lista da vez, guardada quando os trailers começam (não muda no meio se o principal mudar). */
  private readonly fila = signal<Titulo[]>([]);
  private readonly indice = signal(0);
  readonly fase = signal<Fase>('espera');
  /** O trailer da vez já começou a tocar (só então ele cobre o rosto). */
  readonly rodando = signal(false);
  readonly comSom = signal(false);
  readonly pausadoPelaPessoa = signal(false);
  private readonly capaNaTela = signal(true);
  private readonly abaVisivel = signal(!document.hidden);

  /** Os conteúdos com trailer, o principal primeiro. Vazio: a capa fica só com o rosto (e sem os botões). */
  readonly conteudos: Signal<Titulo[]>;

  /** O vídeo montado na capa (nulo antes do primeiro, entre um e outro e no fim). */
  readonly video = computed<Video | null>(() => {
    const fase = this.fase();
    return fase === 'trailer' || fase === 'saindo'
      ? (this.fila()[this.indice()]?.video ?? null)
      : null;
  });

  /**
   * O conteúdo do trailer que aparece na capa (tocando ou pausado). Nulo com o rosto: antes do primeiro,
   * enquanto um trailer some, entre um e outro e no fim.
   */
  readonly conteudoNaCapa = computed<Titulo | null>(() =>
    this.fase() === 'trailer' && this.rodando() ? (this.fila()[this.indice()] ?? null) : null,
  );

  /** O botão da esquerda: pausa, volta a passar ou, no fim, passa tudo de novo. */
  readonly botao = computed<{ rotulo: string; icone: NomeDoIcone }>(() => {
    if (this.fase() === 'fim') return { rotulo: 'Ver os trailers de novo', icone: 'de-novo' };
    return this.pausadoPelaPessoa()
      ? { rotulo: 'Passar os trailers', icone: 'play' }
      : { rotulo: 'Pausar os trailers', icone: 'pausa' };
  });

  readonly pausado = computed(
    () =>
      this.pausadoPelaPessoa() ||
      this.sobreposicoes.janelaAberta() ||
      this.sobreposicoes.previa() !== null ||
      !this.capaNaTela() ||
      !this.abaVisivel(),
  );

  constructor(dados: DadosDosTrailers) {
    this.conteudos = computed(() => {
      if (semMovimento()) return [];
      const comTrailer = dados.conteudos().filter((t) => disponivel(t) && t.video);
      const id = dados.principal()?.titulo.id;
      const principal = comTrailer.find((t) => t.id === id);
      const ordem = principal
        ? [principal, ...comTrailer.filter((t) => t !== principal)]
        : comTrailer;
      return this.celular() ? ordem.slice(0, 1) : ordem;
    });

    // Outro mentor (a mesma página reaproveitada): recomeça do rosto.
    effect(() => {
      dados.mentor();
      untracked(() => this.recomecar());
    });

    // Os tempos: a espera do rosto e o intervalo só contam sem pausa; a saída do trailer, sempre.
    effect((aoLimpar) => {
      const fase = this.fase();
      if (fase === 'saindo') {
        const saida = setTimeout(() => this.depoisDaSaida(), SAIDA);
        aoLimpar(() => clearTimeout(saida));
        return;
      }
      if ((fase !== 'espera' && fase !== 'intervalo') || this.pausado() || !this.conteudos().length)
        return;
      const espera = setTimeout(
        () => this.montar(),
        fase === 'espera' ? ESPERA_DO_PRIMEIRO : INTERVALO,
      );
      aoLimpar(() => clearTimeout(espera));
    });

    // A capa saiu da tela (a pessoa rolou até os conteúdos ou o "Sobre"): pausa até ela voltar.
    effect((aoLimpar) => {
      const capa = dados.capa();
      if (!capa || typeof IntersectionObserver === 'undefined') return;
      const observador = new IntersectionObserver(
        ([e]) => this.capaNaTela.set(e.intersectionRatio >= 0.3),
        { threshold: [0, 0.3] },
      );
      observador.observe(capa);
      aoLimpar(() => observador.disconnect());
    });

    const mudouAba = () => this.abaVisivel.set(!document.hidden);
    document.addEventListener('visibilitychange', mudouAba);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', mudouAba));
  }

  /** O trailer começou a tocar: cobre o rosto, e o botão do conteúdo dele aparece. */
  comecou(): void {
    this.rodando.set(true);
  }

  /** O trailer acabou: some devagar, e o próximo vem depois do intervalo. */
  acabou(): void {
    this.rodando.set(false);
    this.fase.set('saindo');
  }

  alternarPausa(): void {
    if (this.fase() === 'fim') {
      this.passarDeNovo();
      return;
    }
    this.pausadoPelaPessoa.update((pausado) => !pausado);
  }

  alternarSom(): void {
    this.comSom.update((ligado) => !ligado);
  }

  private passarDeNovo(): void {
    this.fila.set(this.conteudos());
    this.indice.set(0);
    this.rodando.set(false);
    this.pausadoPelaPessoa.set(false);
    this.fase.set(this.fila().length ? 'trailer' : 'fim');
  }

  private montar(): void {
    if (this.fase() === 'espera') {
      this.fila.set(this.conteudos());
      this.indice.set(0);
    }
    if (!this.fila().length) return;
    this.rodando.set(false);
    this.fase.set('trailer');
  }

  private depoisDaSaida(): void {
    const proximo = this.indice() + 1;
    if (proximo < this.fila().length) {
      this.indice.set(proximo);
      this.fase.set('intervalo');
    } else {
      this.fase.set('fim');
    }
  }

  private recomecar(): void {
    this.fila.set([]);
    this.indice.set(0);
    this.rodando.set(false);
    this.pausadoPelaPessoa.set(false);
    this.fase.set('espera');
  }
}
