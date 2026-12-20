import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';

import { PainelRh, ResultadoRh } from '../rh-api';
import { Secao, SECOES, secaoDoEndereco } from './copiloto';
import { DadosDaAba, FichaDoPainel, MediaDaDimensao, Periodo } from './dados-da-aba';
import { FolhasRh } from './folhas-rh';
import { SecaoComunidade } from './secao-comunidade';
import { SecaoConteudos } from './secao-conteudos';
import { SecaoLideres } from './secao-lideres';
import { SecaoRanking } from './secao-ranking';
import { SecaoStore } from './secao-store';
import { SecaoVisaoGeral } from './secao-visao-geral';

/**
 * O Desenvolvimento do painel do administrador: como os líderes estão se desenvolvendo no Portal do Líder, todos
 * juntos (desde 20/12/2026: das empresas e os sem empresa, cada um com a empresa de onde veio), em seis seções de
 * verdade (visão geral, líderes, conteúdos, ranking, Loja e comunidade), com um filtro de período, cargo e empresa que
 * vale para as três primeiras (o ranking tem o mês; a Loja conta desde o início; a Comunidade mostra o mês). A seção
 * fica no endereço (?secao=), e a empresa (?empresa=), o painel de um líder (?lider=) e o de um conteúdo (?conteudo=)
 * também. Só o painel acompanha e age por todos os líderes (lembra, parabeniza, convida e indica): o Portal do Gestor
 * não tem esta aba desde 19/12/2026.
 */
@Component({
  selector: 'app-desenvolvimento-rh',
  imports: [
    DecimalPipe,
    NgTemplateOutlet,
    FolhasRh,
    SecaoVisaoGeral,
    SecaoLideres,
    SecaoConteudos,
    SecaoRanking,
    SecaoStore,
    SecaoComunidade,
  ],
  providers: [DadosDaAba],
  host: { class: 'block' },
  templateUrl: './desenvolvimento-rh.html',
  styleUrl: './navegacao.css',
})
export class DesenvolvimentoRh {
  readonly painel = input.required<PainelRh>();
  readonly resultado = input<ResultadoRh | undefined>();
  /** Só para as sementes dos números de exemplo que ainda restam (0 em todos os líderes). */
  readonly empresaId = input(0);
  /** ?empresa=: a empresa escolhida no filtro (o id; "0": sem empresa; nada: todas). */
  readonly empresa = input<string | undefined>();
  /** ?lider=: o painel de um líder aberto (o "voltar" do navegador fecha). */
  readonly liderAberto = input<number | null>(null);
  /** ?conteudo=: o painel de um conteúdo aberto (o "voltar" do navegador fecha). */
  readonly conteudoAberto = input<string | null>(null);
  /** ?secao=: a seção aberta (sem nada, a visão geral). */
  readonly secao = input<string | undefined>();
  /** A ficha do painel, a primeira aba de cada líder (contato, diagnóstico e o que fez no portal). */
  readonly fichaDoLider = input<FichaDoPainel | null>(null);
  /** O endereço dos líderes na API (/api/admin/todos). */
  readonly base = input.required<string>();
  /** A média de cada dimensão em todos os líderes (aponta o ponto mais frágil). */
  readonly dimensoes = input<MediaDaDimensao[] | null>(null);

  readonly abrirLider = output<number>();
  readonly trocarLider = output<number>();
  readonly fecharLider = output<void>();
  readonly abrirConteudo = output<string>();
  readonly trocarConteudo = output<string>();
  readonly fecharConteudo = output<void>();
  readonly verParticipacao = output<void>();
  readonly trocarSecao = output<Secao>();
  /** Trocou a empresa do filtro (null: todas): a página guarda no endereço. */
  readonly trocarEmpresa = output<string | null>();

  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly topo = viewChild<ElementRef<HTMLElement>>('topo');
  protected readonly dados = inject(DadosDaAba);

  protected readonly secoes = SECOES;
  protected readonly periodos: Periodo[] = [7, 30, 90];
  /** O link antigo (?secao=store) abre a Loja; uma seção que não existe mais (metas, engajamento, impacto) abre a visão geral. */
  protected readonly secaoAtual = computed<Secao>(() => secaoDoEndereco(this.secao()));

  /**
   * O período e o cargo não valem no ranking (o filtro é o mês), na Loja (desde o início) nem na Comunidade
   * (o mês, só números do grupo inteiro): ali o filtro some.
   */
  protected readonly comFiltro = computed(
    () => !['ranking', 'loja', 'comunidade'].includes(this.secaoAtual()),
  );

  private destino: { secao: Secao; ancora?: string } | null = null;

  constructor() {
    this.dados.ligar({
      painel: this.painel,
      resultado: this.resultado,
      empresaId: this.empresaId,
      fichaDoLider: this.fichaDoLider,
      base: this.base,
      dimensoes: this.dimensoes,
    });
    this.dados.aoAbrirLider = (id) => this.abrirLider.emit(id);
    this.dados.aoTrocarOrigem = (chave) => this.trocarEmpresa.emit(chave);
    this.dados.aoAbrirConteudo = (id) => this.abrirConteudo.emit(id);
    this.dados.aoIrPara = (secao, ancora) => this.irPara(secao, ancora);

    effect(() => {
      this.base();
      untracked(() => void this.dados.carregarUso());
    });
    // A empresa do filtro segue o endereço (ao abrir e no "voltar"); trocar no filtro ou em "De onde eles vêm" passa
    // por dados.escolherOrigem, que avisa a página para gravar no endereço.
    effect(() => {
      const doEndereco = this.empresa()?.trim() || null;
      untracked(() => this.dados.origem.set(doEndereco));
    });
    effect(() => this.dados.liderAberto.set(this.liderAberto()));
    effect(() => this.dados.conteudoAberto.set(this.conteudoAberto()));

    // Trocou de seção: depois de desenhar a nova, rola até o começo dela (ou até o bloco pedido).
    effect(() => {
      const secao = this.secaoAtual();
      untracked(() => {
        const destino = this.destino;
        if (!destino || destino.secao !== secao) return;
        this.destino = null;
        afterNextRender(() => this.rolar(destino.ancora), { injector: this.injector });
      });
    });
  }

  protected irPara(secao: Secao, ancora?: string): void {
    if (secao === this.secaoAtual()) {
      this.rolar(ancora);
      return;
    }
    this.destino = { secao, ancora };
    this.trocarSecao.emit(secao);
  }

  /** Para o começo da seção (só se a pessoa já desceu além dele) ou para um bloco dela. */
  private rolar(ancora?: string): void {
    const janela = this.documento.defaultView;
    if (!janela) return;
    // No celular, a aba escolhida aparece inteira na barra (ela rola para o lado).
    this.documento
      .querySelector('.aba-secao[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const behavior: ScrollBehavior = janela.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth';
    if (ancora) {
      this.documento.getElementById(ancora)?.scrollIntoView({ behavior, block: 'start' });
      return;
    }
    const topo = this.topo()?.nativeElement;
    if (!topo) return;
    const y =
      topo.getBoundingClientRect().top +
      janela.scrollY -
      parseFloat(getComputedStyle(topo).scrollMarginTop || '0');
    if (janela.scrollY > y) janela.scrollTo({ top: Math.max(0, y), behavior });
  }

  protected mudarCargo(valor: string): void {
    this.dados.cargo.set(valor || null);
  }

  /** "*" é "Todas as empresas" ("0" é quem veio sem empresa). */
  protected mudarOrigem(valor: string): void {
    this.dados.escolherOrigem(valor === '*' ? null : valor);
  }
}
