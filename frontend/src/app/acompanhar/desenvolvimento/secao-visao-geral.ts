import { DecimalPipe } from '@angular/common';
import { Component, computed, DestroyRef, DOCUMENT, inject, signal } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { Secao } from './copiloto';
import { DadosDaAba } from './dados-da-aba';
import { dataPorExtenso } from './dados-time';
import { IconeDev } from './icone-dev';
import { horas, porcentagem, SITUACOES, variacao } from './situacoes';

/**
 * Visão geral: o copiloto (o resumo do mês, as próximas ações já com o botão e as perguntas prontas),
 * a janela do Portal do Líder (quantos entraram no período e o funil) e um atalho para cada seção.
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

  /** Um atalho para cada seção, com o número que mais importa nela agora. */
  protected readonly atalhos = computed<
    {
      secao: Secao;
      nome: string;
      numero: string;
      texto: string;
      detalhe: string;
      exemplo?: boolean;
    }[]
  >(() => {
    const conteudos = this.dados.conteudos();
    const comecaram = conteudos.reduce((t, x) => t + x.comecaram, 0);
    const concluiram = conteudos.reduce((t, x) => t + x.concluiram, 0);
    const meta = this.dados.meta();
    const pdi = this.dados.pdi();
    const proxima = this.dados
      .agenda()
      .filter((a) => a.m.emDias >= 0)
      .sort((a, b) => a.m.emDias - b.m.emDias)[0];
    const primeiro = this.dados.ranking()[0];
    const avaliacoes = this.dados.avaliacoes();
    return [
      {
        secao: 'conteudos',
        nome: 'Conteúdos',
        numero: comecaram ? porcentagem(concluiram / comecaram) : '—',
        texto: 'dos conteúdos começados já foram concluídos',
        detalhe: conteudos[0]
          ? `O mais feito: ${conteudos[0].titulo.nome}`
          : 'Nenhum conteúdo começado',
      },
      {
        secao: 'metas',
        nome: 'Metas e PDI',
        exemplo: true,
        numero: `${numero(meta.bateram)}/${numero(meta.total)}`,
        texto: `bateram a meta de ${horas(this.dados.metaMinutos())} no mês`,
        detalhe:
          pdi.atrasadas === 1
            ? '1 ação de PDI atrasada'
            : `${numero(pdi.atrasadas)} ações de PDI atrasadas`,
      },
      {
        secao: 'engajamento',
        nome: 'Engajamento',
        exemplo: true,
        numero: proxima ? numero(proxima.inscritos.length) : '—',
        texto: proxima
          ? `inscritos na mentoria de ${dataPorExtenso(proxima.m.emDias)}`
          : 'sem mentoria marcada',
        detalhe: primeiro
          ? `${primeiro.e.lider.nome.split(' ')[0]} lidera o ranking`
          : 'Ranking vazio',
      },
      {
        secao: 'impacto',
        nome: 'Impacto',
        exemplo: true,
        numero:
          avaliacoes.media === null
            ? '—'
            : avaliacoes.media.toLocaleString('pt-BR', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              }),
        texto: 'de nota média nas avaliações dos conteúdos',
        detalhe: avaliacoes.total
          ? `${porcentagem(avaliacoes.aprovados / avaliacoes.total)} com 7 ou mais`
          : 'Nenhuma avaliação ainda',
      },
    ];
  });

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
