import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';

import { primeiroNome } from '../rh-api';
import { DadosDaAba } from './dados-da-aba';
import { MEDALHAS, NIVEIS_DO_PORTAL, nivelDosPontos, regrasDosPontos } from './dados-lider';
import { dataPorExtenso, emQuanto, REGRAS } from './dados-time';
import { IconeDev } from './icone-dev';
import { haQuanto, iniciais, SITUACOES } from './situacoes';

/**
 * Engajamento: o ranking do período (só o gestor vê; para os líderes, só os vizinhos, se ligar),
 * os níveis e as medalhas, as mentorias ao vivo (agenda, inscritos, presença e gravação) e os
 * lembretes automáticos (cada regra liga e desliga; o resumo da semana vai para o gestor).
 */
@Component({
  selector: 'app-secao-engajamento',
  imports: [DecimalPipe, IconeDev],
  host: { class: 'block' },
  templateUrl: './secao-engajamento.html',
  styleUrls: ['./secoes.css', './engajamento.css'],
})
export class SecaoEngajamento {
  protected readonly dados = inject(DadosDaAba);

  protected readonly haQuanto = haQuanto;
  protected readonly iniciais = iniciais;
  protected readonly primeiroNome = primeiroNome;
  protected readonly dataPorExtenso = dataPorExtenso;
  protected readonly emQuanto = emQuanto;
  protected readonly nivelDosPontos = nivelDosPontos;
  protected readonly situacoes = SITUACOES;
  protected readonly medalhas = MEDALHAS;
  /** Os pontos de concluir vêm de cada categoria do portal. No painel, quem valida o desafio é o gestor (e não quem está lendo). */
  protected readonly regrasDosPontos = computed(() => {
    const regras = regrasDosPontos(this.dados.categorias());
    return this.dados.doPainel() ? regras.map((r) => ({ ...r, por: r.por.replace('por você', 'pelo gestor') })) : regras;
  });
  protected readonly niveisDoPortal = NIVEIS_DO_PORTAL;
  protected readonly regras = REGRAS;

  protected readonly todos = signal(false);
  protected readonly ranking = computed(() => (this.todos() ? this.dados.ranking() : this.dados.ranking().slice(0, 8)));
  protected readonly maiorNivel = computed(() => Math.max(1, ...this.dados.niveis().map((n) => n.quantos)));
  protected readonly niveisDeCima = computed(() => [...this.dados.niveis()].reverse());

  /** O que um líder do meio do ranking veria (ele, quem está logo acima e logo abaixo). */
  protected readonly vizinhos = computed(() => {
    const lista = this.dados.ranking();
    if (lista.length < 3) return null;
    const i = Math.min(lista.length - 2, Math.max(1, Math.floor(lista.length / 2)));
    const eu = lista[i];
    const acima = lista[i - 1];
    return { eu, linhas: [acima, eu, lista[i + 1]], faltam: Math.max(1, acima.pontos - eu.pontos + 1), acima };
  });

  protected readonly proxima = computed(() => this.dados.agenda().filter((a) => a.m.emDias >= 0).sort((a, b) => a.m.emDias - b.m.emDias)[0] ?? null);
  protected readonly outrasProximas = computed(() =>
    this.dados
      .agenda()
      .filter((a) => a.m.emDias >= 0 && a !== this.proxima())
      .sort((a, b) => a.m.emDias - b.m.emDias),
  );
  protected readonly passadas = computed(() =>
    this.dados
      .agenda()
      .filter((a) => a.m.emDias < 0)
      .sort((a, b) => b.m.emDias - a.m.emDias),
  );

  protected readonly rankingParaLideres = computed(() => this.dados.escolhas().rankingParaLideres ?? false);

  protected numero(v: number): string {
    return v.toLocaleString('pt-BR');
  }

  protected plural(n: number, um: string, varios: string): string {
    return `${this.numero(n)} ${n === 1 ? um : varios}`;
  }

  /** "qui", "4", "dez": o bloco da data da mentoria. */
  protected dataEmPartes(dias: number): { semana: string; dia: string; mes: string } {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + dias);
    return {
      semana: d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''),
      dia: String(d.getDate()),
      mes: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''),
    };
  }
}
