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
import { DadosDaAba, FichaDoPainel, ModoDaAba, Periodo } from './dados-da-aba';
import { EscolhasRh } from './escolhas-rh';
import { FolhasRh } from './folhas-rh';
import { SecaoComunidade } from './secao-comunidade';
import { SecaoConteudos } from './secao-conteudos';
import { SecaoEngajamento } from './secao-engajamento';
import { SecaoImpacto } from './secao-impacto';
import { SecaoLideres } from './secao-lideres';
import { SecaoMetas } from './secao-metas';
import { SecaoRanking } from './secao-ranking';
import { SecaoStore } from './secao-store';
import { SecaoVisaoGeral } from './secao-visao-geral';

/**
 * A aba Desenvolvimento do Portal do Gestor: como os líderes estão se desenvolvendo no Portal do
 * Líder, em nove seções (visão geral, líderes, conteúdos, metas e PDI, engajamento, ranking, Loja,
 * comunidade e impacto) com um filtro de período e cargo que vale para quase todas (o ranking tem o mês;
 * a Loja conta desde o início; a Comunidade, ainda protótipo, mostra o mês). A seção fica no endereço
 * (?secao=), e o painel de um líder (?lider=) e o de um conteúdo (?conteudo=) também. O uso do portal é
 * de verdade (o que o player mede); metas e PDI, engajamento e impacto ainda são de exemplo e levam o
 * selo; a Comunidade leva o dela.
 */
const EXEMPLO_NAS_SECOES: Partial<Record<Secao, string>> = {
  metas:
    'O PDI e os conteúdos obrigatórios ainda são de exemplo. A meta do mês já conta o tempo de verdade no portal.',
  engajamento:
    'Os pontos, os níveis, as medalhas, o ranking do período e as mentorias desta seção ainda são de exemplo. O ranking e a Loja de verdade estão nas seções Ranking e Loja.',
  impacto: 'Avaliações, pesquisa com a equipe e o novo diagnóstico ainda são de exemplo.',
};

@Component({
  selector: 'app-desenvolvimento-rh',
  imports: [
    DecimalPipe,
    NgTemplateOutlet,
    FolhasRh,
    SecaoVisaoGeral,
    SecaoLideres,
    SecaoConteudos,
    SecaoMetas,
    SecaoEngajamento,
    SecaoRanking,
    SecaoStore,
    SecaoComunidade,
    SecaoImpacto,
  ],
  providers: [DadosDaAba],
  host: { class: 'block' },
  templateUrl: './desenvolvimento-rh.html',
  styleUrl: './navegacao.css',
})
export class DesenvolvimentoRh {
  readonly painel = input.required<PainelRh>();
  readonly resultado = input<ResultadoRh | undefined>();
  readonly empresaId = input.required<number>();
  /** ?lider=: o painel de um líder aberto (o "voltar" do navegador fecha). */
  readonly liderAberto = input<number | null>(null);
  /** ?conteudo=: o painel de um conteúdo aberto (o "voltar" do navegador fecha). */
  readonly conteudoAberto = input<string | null>(null);
  /** ?secao=: a seção aberta (sem nada, a visão geral). */
  readonly secao = input<string | undefined>();
  /** O painel do administrador abre a aba só para olhar, com a ficha dele no topo de cada líder. */
  readonly modo = input<ModoDaAba>('gestor');
  readonly fichaDoLider = input<FichaDoPainel | null>(null);

  readonly abrirLider = output<number>();
  readonly trocarLider = output<number>();
  readonly fecharLider = output<void>();
  readonly abrirConteudo = output<string>();
  readonly trocarConteudo = output<string>();
  readonly fecharConteudo = output<void>();
  readonly verParticipacao = output<void>();
  readonly trocarSecao = output<Secao>();

  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly topo = viewChild<ElementRef<HTMLElement>>('topo');
  protected readonly dados = inject(DadosDaAba);

  protected readonly secoes = SECOES;
  protected readonly periodos: Periodo[] = [7, 30, 90];
  /** O link antigo (?secao=store) abre a Loja. */
  protected readonly secaoAtual = computed<Secao>(() => secaoDoEndereco(this.secao()));

  /**
   * O período e o cargo não valem no ranking (o filtro é o mês), na Loja (desde o início) nem na Comunidade
   * (o mês, só números da empresa inteira): ali o filtro some.
   */
  protected readonly comFiltro = computed(
    () => !['ranking', 'loja', 'comunidade'].includes(this.secaoAtual()),
  );

  /** As seções que ainda não medem: o selo diz o que é de exemplo nelas. */
  protected readonly exemploDaSecao = computed(() => EXEMPLO_NAS_SECOES[this.secaoAtual()] ?? null);

  private destino: { secao: Secao; ancora?: string } | null = null;

  constructor() {
    const escolhas = inject(EscolhasRh);
    this.dados.ligar({
      painel: this.painel,
      resultado: this.resultado,
      empresaId: this.empresaId,
      modo: this.modo,
      fichaDoLider: this.fichaDoLider,
    });
    this.dados.aoAbrirLider = (id) => this.abrirLider.emit(id);
    this.dados.aoAbrirConteudo = (id) => this.abrirConteudo.emit(id);
    this.dados.aoIrPara = (secao, ancora) => this.irPara(secao, ancora);

    effect(() => {
      const id = this.empresaId();
      untracked(() => {
        escolhas.usar(id);
        void this.dados.carregarUso();
      });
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
}
