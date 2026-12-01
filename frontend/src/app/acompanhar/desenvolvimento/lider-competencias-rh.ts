import { Component, computed, inject, input } from '@angular/core';

import { primeiroNome } from '../rh-api';
import { DadosDaAba } from './dados-da-aba';
import { COMPETENCIAS, competencia, MINIMO_DE_RESPOSTAS, NIVEIS_DE_COMPETENCIA, PERGUNTAS_DA_PESQUISA } from './dados-lider';
import { LiderCompleto } from './dados-time';
import { IconeDev } from './icone-dev';
import { COR_DO_NIVEL } from './secao-metas';
import { haQuanto } from './situacoes';

const decimal = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * A aba "Competências" do painel de um líder: o nível em cada competência (medido nas avaliações das
 * trilhas) contra o esperado para o cargo, as notas das avaliações e a pesquisa com a equipe dele
 * (só com 3 respostas ou mais).
 */
@Component({
  selector: 'app-lider-competencias-rh',
  imports: [IconeDev],
  host: { class: 'block' },
  styleUrls: ['./secoes.css', './lider-abas.css'],
  template: `
    @let l = lider();
    <section class="mt-5" aria-labelledby="lider-competencias">
      <h3 id="lider-competencias" class="sobretitulo">Competências · avaliações das trilhas</h3>
      <ul class="bloco-lider mt-3 space-y-4">
        @for (k of l.x.competencias; track k.id) {
          <li>
            <div class="flex items-baseline justify-between gap-3 text-[14.5px]">
              <span class="font-semibold">{{ nome(k.id) }}</span>
              <span class="shrink-0 text-[13px]" [class.text-abeto-2]="k.nivel === null" [class.texto-alerta]="k.nivel !== null && k.nivel < k.esperado">
                {{ k.nivel === null ? 'sem avaliação' : niveis[k.nivel] }}
              </span>
            </div>
            <div class="regua-nivel" role="img" [attr.aria-label]="k.nivel === null ? 'Sem avaliação; esperado ' + k.esperado + ' de 5' : 'Nível ' + k.nivel + ' de 5; esperado ' + k.esperado">
              @for (n of [1, 2, 3, 4, 5]; track n) {
                <span [style.background]="k.nivel !== null && n <= k.nivel ? cores[k.nivel] : null" [class.nivel-esperado]="n === k.esperado"></span>
              }
            </div>
          </li>
        }
      </ul>
      <p class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-abeto-2">
        <span>De 1 (Iniciante) a 5 (Referência)</span>
        <span class="inline-flex items-center gap-1.5"><i class="block h-3 w-3 rounded-[3px] ring-2 ring-[#A86A00] ring-inset" aria-hidden="true"></i>Esperado para o cargo</span>
      </p>
      @if (lacuna(); as c) {
        <button type="button" class="botao-acao mt-3" (click)="dados.indicar([l.e], { rotulo: 'Para ' + c.nome + ', a maior lacuna de ' + primeiro(), titulos: titulosDa(c.id) })">
          Indicar uma trilha de {{ c.nome }}
        </button>
      }
    </section>

    <section class="mt-6" aria-labelledby="lider-avaliacoes">
      <h3 id="lider-avaliacoes" class="sobretitulo">Avaliações</h3>
      @if (l.x.avaliacoes.length) {
        <ul class="bloco-lider bloco-lista mt-3 divide-y divide-linha/70">
          @for (a of l.x.avaliacoes; track a.titulo.id) {
            <li class="flex min-h-14 items-center justify-between gap-3 py-2">
              <span class="min-w-0">
                <span class="block text-[14.5px] leading-snug font-semibold">{{ a.titulo.nome }}</span>
                <span class="block text-[12.5px] text-abeto-2">{{ a.final ? 'Avaliação final' : 'Avaliação do módulo' }} · {{ haQuanto(a.ha) }}</span>
              </span>
              <strong class="shrink-0 text-[17px] tabular-nums" [class.texto-alerta]="a.nota < 7">{{ decimal(a.nota) }}</strong>
            </li>
          }
        </ul>
      } @else {
        <p class="bloco-lider texto-apoio mt-3">As avaliações aparecem quando {{ primeiro() }} chega ao fim do primeiro módulo de uma trilha.</p>
      }
    </section>

    @let q = l.x.pesquisa;
    <section class="mt-6 mb-2" aria-labelledby="lider-pesquisa">
      <h3 id="lider-pesquisa" class="sobretitulo">Pesquisa com a equipe</h3>
      <div class="bloco-lider mt-3">
        @if (q.respostas >= minimo) {
          <div class="flex flex-wrap items-end gap-x-3 gap-y-1">
            <p class="font-display text-[34px] leading-none font-bold">{{ decimal(q.media) }}<span class="text-[15px] font-semibold text-abeto-3"> de 5</span></p>
            <p class="pilula mb-0.5" [style.background]="q.media >= q.anterior ? '#E2F2EA' : '#FDEDEF'" [style.color]="q.media >= q.anterior ? '#17714A' : '#A52B40'">{{ variacao(q.media, q.anterior) }} no mês</p>
          </div>
          <p class="texto-apoio mt-1">{{ q.respostas }} de {{ q.tamanho }} pessoas da equipe responderam.</p>
          <ul class="mt-3 space-y-2">
            @for (texto of perguntas; track texto; let i = $index) {
              <li class="flex items-baseline justify-between gap-3 text-[14px]">
                <span class="min-w-0">{{ texto }}</span>
                <strong class="shrink-0 tabular-nums">{{ decimal(q.perguntas[i]) }}</strong>
              </li>
            }
          </ul>
        } @else {
          <p class="flex items-start gap-2 text-[14px] leading-snug text-abeto-2">
            <app-icone-dev class="mt-0.5" nome="cadeado" [tamanho]="16" />
            Só {{ q.respostas === 1 ? '1 pessoa respondeu' : q.respostas + ' pessoas responderam' }} este mês. Com menos de {{ minimo }} respostas a média fica escondida, para proteger a equipe.
          </p>
        }
      </div>
    </section>
  `,
})
export class LiderCompetenciasRh {
  readonly lider = input.required<LiderCompleto>();

  protected readonly dados = inject(DadosDaAba);
  protected readonly haQuanto = haQuanto;
  protected readonly decimal = decimal;
  protected readonly niveis = NIVEIS_DE_COMPETENCIA;
  protected readonly cores = COR_DO_NIVEL;
  protected readonly perguntas = PERGUNTAS_DA_PESQUISA;
  protected readonly minimo = MINIMO_DE_RESPOSTAS;

  protected readonly primeiro = computed(() => primeiroNome(this.lider().e.lider.nome));
  /** A competência avaliada mais abaixo do esperado (a que vale indicar primeiro). */
  protected readonly lacuna = computed(() => {
    const abaixo = this.lider()
      .x.competencias.filter((k) => k.nivel !== null && k.nivel < k.esperado)
      .sort((a, b) => a.nivel! - a.esperado - (b.nivel! - b.esperado))[0];
    return abaixo ? competencia(abaixo.id) : null;
  });

  protected nome(id: Parameters<typeof competencia>[0]): string {
    return competencia(id).nome;
  }

  protected titulosDa(id: Parameters<typeof competencia>[0]) {
    return this.dados.competencias().find((c) => c.c.id === id)?.titulos ?? [];
  }

  protected variacao(media: number, anterior: number): string {
    const d = Math.round((media - anterior) * 10) / 10;
    return d === 0 ? 'igual' : `${d > 0 ? '+' : '−'}${decimal(Math.abs(d))}`;
  }

  protected readonly todas = COMPETENCIAS;
}
