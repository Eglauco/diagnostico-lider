import { Component, computed, inject, input, linkedSignal, resource } from '@angular/core';

import { primeiroNome } from '../dados-rh';
import { DadosDaAba } from './dados-da-aba';
import { EvolucaoDoLider } from './dados-exemplo';
import { RankingDoLider } from './ranking-e-store';
import { RankingDoLiderDetalhe } from './ranking-do-lider';

/**
 * A aba "Conquistas" do painel de um líder: o ranking de verdade, num mês (a posição no ranking de todos, os
 * pontos por tipo, a curva do mês, as conquistas e o mês a mês) e os créditos com os pedidos. Abre no mês
 * que a seção Ranking mostra (ou no atual); trocar de mês vale ao passar de um líder para outro.
 */
@Component({
  selector: 'app-lider-conquistas-rh',
  imports: [RankingDoLiderDetalhe],
  host: { class: 'block' },
  styleUrl: './ranking.css',
  template: `
    <div class="mt-5">
      @if (leitura.error() && !detalhe()) {
        <div class="cartao px-4 py-6 text-center" role="alert">
          <p class="text-[15px] leading-snug">
            Não deu para carregar o ranking de {{ primeiro() }}. Confira a conexão e tente de novo.
          </p>
          <button type="button" class="botao-texto mt-1" (click)="leitura.reload()">
            Tentar de novo
          </button>
        </div>
      } @else if (detalhe(); as d) {
        @if (leitura.error()) {
          <p
            class="mb-3 flex flex-wrap items-center gap-x-3 rounded-[16px] bg-[#FDEDEF] px-4 py-2 text-[14px] text-[#A52B40]"
            role="alert"
          >
            Não deu para trocar de mês agora.
            <button type="button" class="botao-texto" (click)="leitura.reload()">
              Tentar de novo
            </button>
          </p>
        }
        <app-ranking-do-lider
          class="block transition-opacity"
          [class.opacity-60]="leitura.isLoading()"
          [attr.aria-busy]="leitura.isLoading()"
          [detalhe]="d"
          (mudarMes)="mes.set($event)"
        />
      } @else {
        <div class="space-y-3" aria-busy="true" aria-label="Carregando o ranking">
          <div class="esqueleto h-12 w-56"></div>
          <div class="esqueleto h-[140px]"></div>
          <div class="esqueleto h-[200px]"></div>
          <div class="esqueleto h-[260px]"></div>
        </div>
      }
    </div>
  `,
})
export class LiderConquistasRh {
  readonly evolucao = input.required<EvolucaoDoLider>();

  private readonly dados = inject(DadosDaAba);

  protected readonly primeiro = computed(() => primeiroNome(this.evolucao().lider.nome));
  /** O mês na tela: o da seção Ranking (null: o atual), até a pessoa escolher outro aqui. */
  protected readonly mes = linkedSignal(() => this.dados.mesDoRanking());

  protected readonly leitura = resource({
    params: () => ({ lider: this.evolucao().lider.id, mes: this.mes() }),
    loader: ({ params }) => this.dados.rankingDoLider(params.lider, params.mes),
  });
  /** O último que chegou do mesmo líder: trocar de mês deixa o anterior na tela (apagado) até o novo chegar. */
  protected readonly detalhe = linkedSignal<
    { id: number; valor: RankingDoLider | undefined },
    RankingDoLider | undefined
  >({
    source: () => ({
      id: this.evolucao().lider.id,
      valor: this.leitura.hasValue() ? this.leitura.value() : undefined,
    }),
    computation: (novo, anterior) =>
      novo.valor ?? (anterior && anterior.source.id === novo.id ? anterior.value : undefined),
  });
}
