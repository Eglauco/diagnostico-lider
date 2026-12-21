import {
  Component,
  computed,
  DestroyRef,
  inject,
  linkedSignal,
  resource,
  signal,
} from '@angular/core';

import { DadosDaAba } from './dados-da-aba';
import { LiderNoRanking, RankingDoGrupo } from './ranking-e-store';
import { RankingDoGrupoVista } from './ranking-do-grupo';
import { SeletorDoMes } from './seletor-do-mes';

/**
 * Ranking: os líderes do grupo no ranking de todos do mês (um só para todos os líderes desde 19/12/2026; os
 * pontos zeram todo mês; o primeiro é dezembro de 2026), com o nome de todos, mesmo de quem mostra só as iniciais aos
 * colegas, e a posição de cada um no ranking de todos. O período e o cargo da aba não valem aqui: o mês é o
 * filtro. Abrir um líder abre o painel dele na aba Conquistas, no mesmo mês, e as setas do painel seguem a
 * ordem do ranking.
 */
@Component({
  selector: 'app-secao-ranking',
  imports: [RankingDoGrupoVista, SeletorDoMes],
  host: { class: 'block' },
  styleUrl: './ranking.css',
  template: `
    @let r = grupo();
    <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div class="min-w-0">
        <h2 class="display text-[26px] leading-[1.08] font-bold lg:text-[30px]">
          Ranking{{ r ? ' de ' + r.nomeDoMes : ' do mês' }}
        </h2>
        <p class="texto-apoio mt-1">
          Os pontos que os líderes ganham no Portal do Líder assistindo às aulas, concluindo
          conteúdos, passando nas avaliações e tirando certificados, no ranking de todos os líderes.
          Todo mês o ranking começa do zero.
        </p>
      </div>
      @if (r) {
        <app-seletor-do-mes [meses]="r.meses" [mes]="r.mes" (mudar)="escolherMes($event)" />
      }
    </div>
    <p class="sr-only" aria-live="polite">{{ anuncio() }}</p>

    @if (leitura.error() && !r) {
      <div class="cartao mt-5 px-5 py-10 text-center" role="alert">
        <p class="text-[16px] font-semibold">Não deu para carregar o ranking.</p>
        <p class="mt-1 text-[14.5px] text-abeto-2">Confira a sua conexão e tente de novo.</p>
        <button type="button" class="botao-texto mt-2" (click)="leitura.reload()">
          Tentar de novo
        </button>
      </div>
    } @else if (r) {
      @if (leitura.error()) {
        <p
          class="mt-4 flex flex-wrap items-center gap-x-3 rounded-[16px] bg-[#FDEDEF] px-4 py-2 text-[14.5px] text-[#A52B40]"
          role="alert"
        >
          Não deu para trocar de mês agora.
          <button type="button" class="botao-texto" (click)="leitura.reload()">
            Tentar de novo
          </button>
        </p>
      }
      <app-ranking-do-grupo
        class="mt-5 transition-opacity"
        [class.opacity-60]="leitura.isLoading()"
        [attr.aria-busy]="leitura.isLoading()"
        [ranking]="r"
        [podeAbrir]="podeAbrir"
        (abrir)="abrir($event)"
      />
    } @else {
      <div class="mt-5 space-y-3" aria-busy="true" aria-label="Carregando o ranking">
        <div class="esqueleto h-[132px]"></div>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          @for (x of [1, 2, 3, 4, 5, 6]; track x) {
            <div class="esqueleto h-[104px]"></div>
          }
        </div>
        <div class="esqueleto h-[320px]"></div>
      </div>
    }
  `,
})
export class SecaoRanking {
  protected readonly dados = inject(DadosDaAba);

  /** O mês escolhido (null: o atual, que o servidor decide). */
  private readonly mes = signal<string | null>(this.dados.mesDoRanking());

  protected readonly leitura = resource({
    params: () => ({ base: this.dados.baseDaEmpresa(), mes: this.mes() }),
    loader: ({ params }) => this.dados.rankingDoGrupo(params.mes),
  });
  /** O último ranking que chegou: trocar de mês deixa o anterior na tela (apagado) até o novo chegar. */
  protected readonly grupo = linkedSignal<RankingDoGrupo | undefined, RankingDoGrupo | undefined>({
    source: () => (this.leitura.hasValue() ? this.leitura.value() : undefined),
    computation: (novo, anterior) => novo ?? anterior?.value,
  });

  protected readonly anuncio = computed(() => {
    const r = this.grupo();
    return this.leitura.isLoading() || !r
      ? ''
      : `Ranking de ${r.nomeDoMes}: ${r.pontuaram === 1 ? '1 líder pontuou' : r.pontuaram + ' líderes pontuaram'}.`;
  });

  /** Os líderes que a aba conhece (quem respondeu o diagnóstico): só eles abrem o painel. */
  private readonly naAba = computed(() => new Set(this.dados.todos().map((l) => l.e.lider.id)));
  protected readonly podeAbrir = (l: LiderNoRanking): boolean =>
    l.lider !== null && this.naAba().has(l.lider);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.dados.mesDoRanking.set(null);
      this.dados.ordemPedida.set(null);
    });
  }

  protected escolherMes(mes: string): void {
    this.mes.set(mes);
    this.dados.mesDoRanking.set(mes);
  }

  /** Abre o painel do líder (na aba Conquistas, para quem tem conta); as setas dele seguem a ordem do ranking. */
  protected abrir(l: LiderNoRanking): void {
    if (l.lider === null) return;
    const naAba = this.naAba();
    const ordem = (this.grupo()?.lista ?? []).flatMap((x) =>
      x.lider !== null && naAba.has(x.lider) ? [x.lider] : [],
    );
    this.dados.ordemPedida.set(ordem);
    this.dados.abrirLider(l.lider, l.conta === null ? null : 'conquistas');
  }
}
