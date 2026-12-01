import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, Component, computed, DOCUMENT, effect, ElementRef, inject, Injector, input, output, untracked, viewChild } from '@angular/core';

import { preconectar } from '../../portal/imagens';
import { PainelRh, ResultadoRh } from '../rh-api';
import { Secao, SECOES } from './copiloto';
import { DadosDaAba, Periodo } from './dados-da-aba';
import { EscolhasRh } from './escolhas-rh';
import { FolhasRh } from './folhas-rh';
import { SecaoConteudos } from './secao-conteudos';
import { SecaoEngajamento } from './secao-engajamento';
import { SecaoImpacto } from './secao-impacto';
import { SecaoLideres } from './secao-lideres';
import { SecaoMetas } from './secao-metas';
import { SecaoVisaoGeral } from './secao-visao-geral';

/**
 * A aba Desenvolvimento do Portal do Gestor: como os líderes estão se desenvolvendo no Portal do
 * Líder, em seis seções (visão geral, líderes, conteúdos, metas e PDI, engajamento e impacto) com
 * um filtro de período e cargo que vale para todas. A seção fica no endereço (?secao=) e o painel de
 * um líder também (?lider=). Os números são de exemplo até o portal medir as aulas.
 */
@Component({
  selector: 'app-desenvolvimento-rh',
  imports: [NgTemplateOutlet, FolhasRh, SecaoVisaoGeral, SecaoLideres, SecaoConteudos, SecaoMetas, SecaoEngajamento, SecaoImpacto],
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
  /** ?secao=: a seção aberta (sem nada, a visão geral). */
  readonly secao = input<string | undefined>();

  readonly abrirLider = output<number>();
  readonly trocarLider = output<number>();
  readonly fecharLider = output<void>();
  readonly verParticipacao = output<void>();
  readonly trocarSecao = output<Secao>();

  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly topo = viewChild<ElementRef<HTMLElement>>('topo');
  protected readonly dados = inject(DadosDaAba);

  protected readonly secoes = SECOES;
  protected readonly periodos: Periodo[] = [7, 30, 90];
  protected readonly secaoAtual = computed<Secao>(() => SECOES.find((s) => s.id === this.secao())?.id ?? 'visao');
  /** O que espera o gestor em cada seção (por enquanto, os desafios para validar). */
  protected readonly pendentes = computed<Partial<Record<Secao, number>>>(() => ({ impacto: this.dados.desafios().aguardando.length }));

  private destino: { secao: Secao; ancora?: string } | null = null;

  constructor() {
    preconectar(this.documento);
    const escolhas = inject(EscolhasRh);
    this.dados.ligar({ painel: this.painel, resultado: this.resultado, empresaId: this.empresaId });
    this.dados.aoAbrirLider = (id) => this.abrirLider.emit(id);
    this.dados.aoIrPara = (secao, ancora) => this.irPara(secao, ancora);

    effect(() => {
      const id = this.empresaId();
      untracked(() => {
        this.dados.indicacoes.usar(id);
        escolhas.usar(id);
      });
    });
    effect(() => this.dados.liderAberto.set(this.liderAberto()));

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
    this.documento.querySelector('.aba-secao[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const behavior: ScrollBehavior = janela.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (ancora) {
      this.documento.getElementById(ancora)?.scrollIntoView({ behavior, block: 'start' });
      return;
    }
    const topo = this.topo()?.nativeElement;
    if (!topo) return;
    const y = topo.getBoundingClientRect().top + janela.scrollY - parseFloat(getComputedStyle(topo).scrollMarginTop || '0');
    if (janela.scrollY > y) janela.scrollTo({ top: Math.max(0, y), behavior });
  }

  protected mudarCargo(valor: string): void {
    this.dados.cargo.set(valor || null);
  }
}
