import { DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, DOCUMENT, inject, signal } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { DadosDaAba } from './dados-da-aba';
import { IconeDev } from './icone-dev';
import { horas, porcentagem, SITUACOES, variacao } from './situacoes';

/**
 * Visão geral: o copiloto (o resumo do mês, as próximas ações já com o botão e as perguntas prontas) e
 * a janela do Portal do Líder (quantos entraram no período e o funil). Nos líderes sem empresa, também
 * de onde eles vêm (a empresa que cada um digitou). Os atalhos para Metas e PDI, Engajamento e Impacto
 * saíram com essas seções de exemplo (19/12/2026): a navegação da aba já leva às outras.
 */
@Component({
  selector: 'app-secao-visao-geral',
  imports: [DecimalPipe, IconeDev],
  host: { class: 'block' },
  templateUrl: './secao-visao-geral.html',
  styleUrls: ['./secoes.css', './desenvolvimento-rh.css', './visao-geral.css'],
})
export class SecaoVisaoGeral {
  protected readonly dados = inject(DadosDaAba);
  private readonly documento = inject(DOCUMENT);

  protected readonly horas = horas;
  protected readonly porcentagem = porcentagem;
  protected readonly situacoes = SITUACOES;

  protected readonly todas = signal(false);
  protected readonly acoes = computed(() =>
    this.todas() ? this.dados.acoesDoCopiloto() : this.dados.acoesDoCopiloto().slice(0, 3),
  );

  /** "+3" ou "−2" contra o período anterior (com o sinal de menos de verdade). */
  protected readonly variacaoAtivos = computed(() => {
    const p = this.dados.noPeriodo();
    if (p.ativosAntes === null) return null;
    const v = p.ativos - p.ativosAntes;
    const antes = this.dados.periodo() === 7 ? 'à semana anterior' : 'aos 30 dias anteriores';
    return v === 0
      ? null
      : { texto: `${v > 0 ? '+' : '−'}${numero(Math.abs(v))} em relação ${antes}`, desceu: v < 0 };
  });
  protected readonly variacaoHoras = computed(() => {
    const p = this.dados.noPeriodo();
    return p.minutosAntes === null ? null : variacao(p.minutos, p.minutosAntes);
  });
  protected readonly funil = computed(() => {
    const r = this.dados.resumo();
    return [
      { rotulo: 'Responderam o diagnóstico', valor: r.responderam },
      { rotulo: 'Criaram o acesso ao portal', valor: r.comConta },
      { rotulo: 'Assistiram a alguma aula', valor: r.assistiram },
      { rotulo: 'Concluíram ao menos um conteúdo', valor: r.concluiramConteudo },
      { rotulo: 'Refizeram o diagnóstico (exemplo)', valor: r.refizeram },
    ];
  });

  // ---------------------------------------------------------------- de onde vêm (a empresa de cada líder)
  /** Quantas empresas aparecem antes do "Ver todas". */
  protected readonly limiteDeOrigens = 8;
  protected readonly todasAsOrigens = signal(false);
  protected readonly origensNaTela = computed(() => {
    const origens = this.dados.origens();
    return this.todasAsOrigens() ? origens : origens.slice(0, this.limiteDeOrigens);
  });
  protected diagnosticosDe(n: number): string {
    return n === 1 ? '1 diagnóstico' : `${numero(n)} diagnósticos`;
  }
  protected noPortalDe(n: number): string {
    return n === 0 ? 'ninguém no portal' : n === 1 ? '1 no portal' : `${numero(n)} no portal`;
  }
  /** Mostra os líderes que vieram dessa empresa (ou sem empresa), na seção Líderes. */
  protected verOrigem(chave: string): void {
    this.dados.escolherOrigem(chave);
    this.dados.irPara('lideres');
  }

  // ---------------------------------------------------------------- perguntas ao copiloto
  protected readonly aberta = signal<number | null>(null);
  protected readonly digitado = signal(0);
  protected readonly resposta = computed(() => {
    const i = this.aberta();
    return i === null ? null : (this.dados.perguntas()[i] ?? null);
  });
  protected readonly terminou = computed(
    () => this.digitado() >= (this.resposta()?.resposta.length ?? 0),
  );
  private relogio: ReturnType<typeof setInterval> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.relogio));
  }

  /** A resposta aparece escrevendo (de uma vez, para quem prefere menos movimento). */
  protected perguntar(i: number): void {
    clearInterval(this.relogio);
    this.aberta.set(i);
    const total = this.dados.perguntas()[i]?.resposta.length ?? 0;
    if (this.documento.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.digitado.set(total);
      return;
    }
    this.digitado.set(0);
    this.relogio = setInterval(() => {
      this.digitado.update((n) => Math.min(total, n + 4));
      if (this.digitado() >= total) clearInterval(this.relogio);
    }, 16);
  }

  protected periodoPorExtenso(): string {
    return `nos últimos ${this.dados.periodo()} dias`;
  }
}
