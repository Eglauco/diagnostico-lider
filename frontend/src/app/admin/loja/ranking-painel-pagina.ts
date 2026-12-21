import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';

import { RankingDoGrupoVista } from '../desenvolvimento/ranking-do-grupo';
import {
  capitalizar,
  LiderNoRanking,
  RankingDoGrupo,
} from '../desenvolvimento/ranking-e-store';
import { SeletorDoMes } from '../desenvolvimento/seletor-do-mes';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { API_ADMIN } from '../admin-modelos';
import { LojaAbas } from './loja-abas';
import { RankingContaDialogo } from './ranking-conta-dialogo';

/**
 * Loja › Ranking: todos os líderes que pontuaram no ranking do mês, que é um só para todos e sem empresa (desde
 * 20/12/2026), com o nome de todos e a posição de cada um. O mês e a pessoa aberta ficam no endereço (?mes=, ?conta=): recarregar e voltar funcionam. Abrir uma pessoa mostra o mesmo que a aba
 * Conquistas do painel do líder (na aba Desenvolvimento), num diálogo.
 */
@Component({
  selector: 'app-ranking-painel-pagina',
  imports: [LojaAbas, RankingContaDialogo, RankingDoGrupoVista, SeletorDoMes],
  styleUrl: '../admin.css',
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-loja-abas atual="ranking" />
      <h1 class="display mt-6 text-[40px] leading-none font-bold">Ranking</h1>
      <p class="mt-3 max-w-2xl text-[16px] text-abeto-2">
        O ranking do mês é um só para todos os líderes, com a posição de cada um. Abra uma pessoa para ver os pontos dia a dia, o mês a mês e os pedidos na Loja.
      </p>

      <!-- O mês. -->
      @if (ranking(); as r) {
        <div class="mt-6">
          <app-seletor-do-mes [meses]="r.meses" [mes]="r.mes" (mudar)="escolherMes($event)" />
        </div>
      }

      @if (leitura.error() && !ranking()) {
        <div class="cartao mt-8 max-w-xl p-6" role="alert">
          <p class="font-semibold">Não deu para carregar o ranking.</p>
          <p class="mt-1 text-[15px] text-abeto-2">Confira a sua conexão e tente de novo.</p>
          <button type="button" class="botao-secundario mt-4" (click)="leitura.reload()">
            Tentar de novo
          </button>
        </div>
      } @else if (ranking(); as r) {
        @if (leitura.error()) {
          <p class="mt-6 rounded-2xl bg-[#FDEDEF] px-4 py-3 text-[15px] text-travada" role="alert">
            Não deu para trocar o mês agora.
            <button
              type="button"
              class="ml-1 inline-flex min-h-12 items-center font-semibold underline underline-offset-4"
              (click)="leitura.reload()"
            >
              Tentar de novo
            </button>
          </p>
        }
        <h2 class="display mt-10 text-[28px] leading-tight font-bold sm:text-[32px]">
          {{ r.grupo }} · {{ capitalizar(r.nomeDoMes) }}
        </h2>
        <app-ranking-do-grupo
          class="mt-5 transition-opacity"
          [class.opacity-60]="leitura.isLoading()"
          [attr.aria-busy]="leitura.isLoading()"
          [ranking]="r"
          [podeAbrir]="temConta"
          (abrir)="abrir($event)"
        />
        <p class="sr-only" aria-live="polite">
          {{
            leitura.isLoading()
              ? ''
              : r.grupo +
                ', ' +
                r.nomeDoMes +
                ': ' +
                (r.pontuaram === 1 ? '1 líder pontuou.' : r.pontuaram + ' líderes pontuaram.')
          }}
        </p>
      } @else {
        <div class="grid min-h-[40dvh] place-items-center" aria-busy="true">
          <span
            class="size-8 animate-spin rounded-full border-[3px] border-linha border-t-abeto"
            aria-hidden="true"
          ></span>
          <span class="sr-only">Carregando o ranking…</span>
        </div>
      }
    </main>

    @if (contaAberta(); as c) {
      <app-ranking-conta-dialogo
        [conta]="c"
        [mesInicial]="ranking()?.mes ?? null"
        [nomeInicial]="pessoaAberta()?.nome ?? null"
        [anterior]="vizinhos().anterior"
        [proxima]="vizinhos().proxima"
        (trocar)="trocar($event)"
        (fechou)="fechar()"
      />
    }
  `,
})
export class RankingPainelPagina {
  private readonly router = inject(Router);

  /** ?mes=: aaaa-mm (sem nada, o atual). */
  readonly mes = input<string>();
  /** ?conta=: a pessoa aberta no diálogo (o "voltar" do navegador fecha). */
  readonly conta = input<string>();

  protected readonly capitalizar = capitalizar;

  protected readonly leitura = httpResource<RankingDoGrupo>(() => {
    const mes = this.mes()?.trim();
    return `${API_ADMIN}/loja/ranking${mes ? `?mes=${encodeURIComponent(mes)}` : ''}`;
  });
  /** O último ranking que chegou: trocar de mês deixa o anterior na tela (apagado) até o novo chegar. */
  protected readonly ranking = linkedSignal<RankingDoGrupo | undefined, RankingDoGrupo | undefined>(
    {
      source: () => (this.leitura.hasValue() ? this.leitura.value() : undefined),
      computation: (novo, anterior) => novo ?? anterior?.value,
    },
  );

  protected readonly contaAberta = computed(() => {
    const id = Number(this.conta());
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  /** Quem tem conta abre o detalhe; quem ainda não entrou no portal não tem o que mostrar. */
  protected readonly temConta = (l: LiderNoRanking): boolean => l.conta !== null;
  private readonly comConta = computed(() =>
    (this.ranking()?.lista ?? []).filter((l) => l.conta !== null),
  );
  protected readonly pessoaAberta = computed(
    () => this.comConta().find((l) => l.conta === this.contaAberta()) ?? null,
  );
  protected readonly vizinhos = computed(() => {
    const lista = this.comConta();
    const i = lista.findIndex((l) => l.conta === this.contaAberta());
    return {
      anterior: i > 0 ? lista[i - 1].conta : null,
      proxima: i >= 0 && i < lista.length - 1 ? lista[i + 1].conta : null,
    };
  });

  /** Abriu o diálogo por aqui (e não por um endereço colado): fechar volta no histórico. */
  private abriuAqui = false;

  protected escolherMes(mes: string): void {
    void this.router.navigate([], {
      queryParams: { mes, conta: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  protected abrir(l: LiderNoRanking): void {
    if (l.conta === null) return;
    this.abriuAqui = true;
    void this.router.navigate([], {
      queryParams: { conta: l.conta },
      queryParamsHandling: 'merge',
      state: MANTER_ROLAGEM,
    });
  }

  protected trocar(conta: number): void {
    void this.router.navigate([], {
      queryParams: { conta },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

  protected fechar(): void {
    if (this.abriuAqui) {
      this.abriuAqui = false;
      history.back();
      return;
    }
    void this.router.navigate([], {
      queryParams: { conta: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }
}
