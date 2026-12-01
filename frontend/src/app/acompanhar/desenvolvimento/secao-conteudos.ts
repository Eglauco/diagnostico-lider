import { IMAGE_LOADER, NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';

import { carregarImagem } from '../../portal/imagens';
import { DadosDaAba } from './dados-da-aba';
import { BLOCOS_DO_DIA, DIAS_DA_SEMANA } from './dados-lider';
import { TrilhaNoTime } from './dados-time';
import { GraficoSemanas } from './grafico-semanas';
import { IconeDev } from './icone-dev';
import { horas, porcentagem } from './situacoes';

/**
 * Conteúdos: onde os líderes param em cada trilha (conclusão, a aula com mais abandono e a nota que
 * deram), o que o time mais assiste, a atividade por semana e quando o time estuda (dia, horário e
 * aparelho), para marcar mentorias e lembretes na hora certa.
 */
@Component({
  selector: 'app-secao-conteudos',
  imports: [GraficoSemanas, IconeDev, NgOptimizedImage],
  providers: [{ provide: IMAGE_LOADER, useValue: carregarImagem }],
  host: { class: 'block' },
  templateUrl: './secao-conteudos.html',
  styleUrls: ['./secoes.css', './conteudos.css'],
})
export class SecaoConteudos {
  protected readonly dados = inject(DadosDaAba);

  protected readonly horas = horas;
  protected readonly porcentagem = porcentagem;
  protected readonly dias = DIAS_DA_SEMANA;
  protected readonly blocos = BLOCOS_DO_DIA;

  protected readonly formatarLideres = (v: number) => (v === 1 ? '1 líder' : `${v} líderes`);
  protected readonly ativosPorSemana = computed(() => this.dados.resumo().semanas.map((s) => s.ativos));
  protected readonly detalheDaSemana = (i: number) => `${horas(this.dados.resumo().semanas[i]?.minutos ?? 0)} assistidas`;
  protected readonly maisAssistido = computed(() => Math.max(1, ...this.dados.resumo().maisAssistidos.map((m) => m.lideres)));
  protected readonly celulaAtiva = signal<{ dia: number; bloco: number } | null>(null);
  /** "na terça, das 12h às 14h": o horário em que o time mais estuda. */
  protected readonly pico = computed(() => {
    const { dia, bloco } = this.dados.horarios().pico;
    const [de, ate] = BLOCOS_DO_DIA[bloco].split('–');
    return `${dia >= 5 ? 'no' : 'na'} ${DIAS_DA_SEMANA[dia].toLocaleLowerCase('pt-BR')}, das ${de} às ${ate}`;
  });

  protected rotulosDe(t: TrilhaNoTime): string[] {
    return t.aulas.map((_, i) => `Aula ${i + 1}`);
  }

  protected detalheDaAula(t: TrilhaNoTime): (i: number) => string {
    return (i) => t.aulas[i] ?? '';
  }

  /** Quem parou nesta trilha (há 14 dias ou mais, sem concluir): os que vale lembrar. */
  protected paradosEm(t: TrilhaNoTime) {
    return this.dados
      .linhas()
      .filter((l) => l.e.trilhas.some((x) => x.titulo.id === t.titulo.id && x.concluidaHa === null && x.ultimaHa >= 14))
      .map((l) => l.e);
  }

  /** A cor da célula: um tom só, do claro (pouco) ao escuro (muito). */
  protected corDa(v: number): string {
    const parte = v / this.dados.horarios().maximo;
    return v === 0 ? 'var(--color-nevoa-2)' : `color-mix(in oklab, var(--color-abeto) ${Math.round(10 + parte * 88)}%, var(--color-nevoa))`;
  }

  protected escura(v: number): boolean {
    return v / this.dados.horarios().maximo > 0.5;
  }

  protected blocoCurto(b: number): string {
    return this.blocos[b].replace('h–', '–');
  }
}
