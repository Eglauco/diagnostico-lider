import { IMAGE_LOADER, NgOptimizedImage } from '@angular/common';
import { Component, computed, inject } from '@angular/core';

import { carregarImagem } from '../../portal/imagens';
import { primeiroNome } from '../rh-api';
import { DadosDaAba } from './dados-da-aba';
import { EvolucaoDoLider } from './dados-exemplo';
import { COMPETENCIAS, CompetenciaDoLider, EstadoDoPdi, NIVEIS_DE_COMPETENCIA } from './dados-lider';
import { dataPorExtenso, emQuanto, ESTADOS_NA_OBRIGATORIA, ObrigatoriaDoTime, ORDEM_NA_OBRIGATORIA } from './dados-time';
import { IconeDev } from './icone-dev';
import { haQuanto, horas, iniciais, porcentagem, SITUACOES } from './situacoes';

export const ESTADOS_DO_PDI: Record<EstadoDoPdi | 'sem', { rotulo: string; fundo: string; texto: string }> = {
  'em-dia': { rotulo: 'Em dia', fundo: '#E2F2EA', texto: '#17714A' },
  atencao: { rotulo: 'Atenção', fundo: '#FBF0DC', texto: '#855300' },
  atrasado: { rotulo: 'Atrasado', fundo: '#FDEDEF', texto: '#A52B40' },
  sem: { rotulo: 'Sem PDI', fundo: 'var(--color-nevoa)', texto: 'var(--color-abeto-2)' },
};

/** "em 3 dias", "hoje" ou "atrasado 5 dias": quando é o próximo check-in. */
export function textoDoCheckin(dias: number): string {
  if (dias < 0) return dias === -1 ? 'check-in atrasado 1 dia' : `check-in atrasado ${-dias} dias`;
  return `check-in ${emQuanto(dias)}`;
}

/** As cores dos níveis de competência: um tom só, claro no 1 e escuro no 5. */
export const COR_DO_NIVEL = ['', 'color-mix(in oklab, var(--color-abeto) 12%, #fff)', 'color-mix(in oklab, var(--color-abeto) 28%, #fff)', 'color-mix(in oklab, var(--color-abeto) 62%, #fff)', 'color-mix(in oklab, var(--color-abeto) 78%, #fff)', 'color-mix(in oklab, var(--color-abeto) 94%, #fff)'];

/**
 * Metas e PDI: a meta de estudo do mês, as trilhas obrigatórias com prazo (atrasados primeiro), o PDI
 * de cada líder com a pauta do 1:1 a um toque e o mapa de competências (medido nas avaliações das
 * trilhas, contra o esperado para o cargo), com as trilhas que fecham cada lacuna.
 */
@Component({
  selector: 'app-secao-metas',
  imports: [IconeDev, NgOptimizedImage],
  providers: [{ provide: IMAGE_LOADER, useValue: carregarImagem }],
  host: { class: 'block' },
  templateUrl: './secao-metas.html',
  styleUrls: ['./secoes.css', './metas.css'],
})
export class SecaoMetas {
  protected readonly dados = inject(DadosDaAba);

  protected readonly horas = horas;
  protected readonly haQuanto = haQuanto;
  protected readonly porcentagem = porcentagem;
  protected readonly iniciais = iniciais;
  protected readonly primeiroNome = primeiroNome;
  protected readonly dataPorExtenso = dataPorExtenso;
  protected readonly emQuanto = emQuanto;
  protected readonly textoDoCheckin = textoDoCheckin;
  protected readonly situacoes = SITUACOES;
  protected readonly estados = ESTADOS_NA_OBRIGATORIA;
  protected readonly ordemDosEstados = ORDEM_NA_OBRIGATORIA;
  protected readonly estadosDoPdi = ESTADOS_DO_PDI;
  protected readonly competencias = COMPETENCIAS;
  protected readonly niveis = NIVEIS_DE_COMPETENCIA;
  protected readonly corDoNivel = COR_DO_NIVEL;
  protected readonly metas = [60, 120, 180, 240];
  protected readonly round = Math.round;

  protected readonly abaixoDaMeta = computed(() => this.dados.meta().abaixo.map((l) => l.e));

  protected parteDaMeta(minutos: number): number {
    return Math.min(100, (minutos / this.dados.metaMinutos()) * 100);
  }

  protected readonly mediaDoMes = computed(() => {
    const comAcesso = this.dados.evolucoes().filter((e) => e.contaHa !== null);
    return comAcesso.length ? comAcesso.reduce((t, e) => t + e.minutosMes, 0) / comAcesso.length : 0;
  });

  protected atrasadosEm(o: ObrigatoriaDoTime): EvolucaoDoLider[] {
    return o.lideres.filter((l) => l.estado === 'atrasado').map((l) => l.e);
  }

  protected prazoDe(o: ObrigatoriaDoTime): string {
    return o.o.prazoEm >= 0 ? `vence em ${dataPorExtenso(o.o.prazoEm)}` : 'já venceu';
  }

  protected lembrarPrazo(o: ObrigatoriaDoTime): void {
    this.dados.escrever('prazo', this.atrasadosEm(o), { titulo: o.o.titulo, prazo: this.prazoDe(o) });
  }

  protected textoDaBarra(o: ObrigatoriaDoTime): string {
    return this.ordemDosEstados
      .filter((e) => o.contagem[e])
      .map((e) => `${this.estados[e].rotulo}: ${o.contagem[e]}`)
      .join(', ');
  }

  protected nivelDe(competencias: CompetenciaDoLider[], id: string): CompetenciaDoLider | undefined {
    return competencias.find((c) => c.id === id);
  }

  protected mudarMeta(valor: string): void {
    this.dados.mudarMeta(Number(valor));
  }

  /** "1,9" (média de 1 a 5). */
  protected decimal(v: number | null): string {
    return v === null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
}
