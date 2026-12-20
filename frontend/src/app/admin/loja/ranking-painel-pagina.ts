import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router } from '@angular/router';

import { RankingDoGrupoVista } from '../../acompanhar/desenvolvimento/ranking-do-grupo';
import {
  capitalizar,
  LiderNoRanking,
  RankingDoGrupo,
} from '../../acompanhar/desenvolvimento/ranking-e-store';
import { SeletorDoMes } from '../../acompanhar/desenvolvimento/seletor-do-mes';
import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';
import { API_ADMIN, EmpresaResumo } from '../admin-modelos';
import { LojaAbas } from './loja-abas';
import { RankingContaDialogo } from './ranking-conta-dialogo';

/**
 * Loja › Ranking: todos os líderes (o padrão, com a empresa de cada um) ou os de um grupo (uma empresa ou os sem
 * empresa) no ranking do mês, que é um
 * só para todos, com o nome de todos e a posição no ranking de todos. O grupo, o mês e a pessoa aberta ficam no
 * endereço (?empresa=, ?mes=, ?conta=): recarregar e voltar funcionam. Abrir uma pessoa mostra o mesmo que a aba
 * Conquistas do painel do líder (na aba Desenvolvimento), num diálogo.
 */
@Component({
  selector: 'app-ranking-painel-pagina',
  imports: [LojaAbas, RankingContaDialogo, RankingDoGrupoVista, SeletorDoMes],
  styleUrl: '../admin.css',
  styles: `
    .seletor-grupo {
      height: 48px;
      width: 100%;
      max-width: 100%;
      padding: 0 40px 0 16px;
      border-radius: 999px;
      background: #fff;
      box-shadow: inset 0 0 0 1px var(--color-linha);
      color: var(--color-abeto);
      font-size: 15px;
      font-weight: 600;
      text-overflow: ellipsis;
      cursor: pointer;
    }
    .seletor-grupo:hover {
      box-shadow: inset 0 0 0 1.5px var(--color-abeto-3);
    }
    .seletor-grupo:focus-visible {
      outline: 2px solid var(--color-abeto);
      outline-offset: 2px;
    }
    @media (width >= 40rem) {
      .seletor-grupo {
        width: auto;
        min-width: 260px;
      }
    }
  `,
  template: `
    <main class="mx-auto max-w-pagina px-4 pt-6 pb-24 sm:px-6 lg:px-8 sm:pt-8">
      <app-loja-abas atual="ranking" />
      <h1 class="display mt-6 text-[40px] leading-none font-bold">Ranking</h1>
      <p class="mt-3 max-w-2xl text-[16px] text-abeto-2">
        O ranking do mês é um só para todos os líderes. Veja todos, com a empresa de cada um, ou
        escolha uma empresa ou os líderes sem empresa, sempre com a posição no ranking de todos.
        Abra uma pessoa para ver os pontos dia a dia, o mês a mês e os pedidos na Loja.
      </p>

      <!-- O grupo e o mês. -->
      <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
        <div class="flex min-w-0 items-center gap-2">
          <label for="ranking-grupo" class="shrink-0 text-[14px] font-semibold text-abeto-2"
            >Grupo</label
          >
          <select
            #campoGrupo
            id="ranking-grupo"
            class="seletor-grupo min-w-0 flex-1 sm:flex-none"
            (change)="escolherGrupo(campoGrupo.value)"
          >
            <option value="todos" [selected]="grupo() === 'todos'">Todos os líderes</option>
            @for (e of opcoes(); track e.id) {
              <option [value]="'' + e.id" [selected]="e.id === grupo()">{{ e.nome }}</option>
            }
            <option value="0" [selected]="grupo() === 0">Líderes sem empresa</option>
          </select>
        </div>
        @if (ranking(); as r) {
          <app-seletor-do-mes [meses]="r.meses" [mes]="r.mes" (mudar)="escolherMes($event)" />
        }
      </div>
      @if (empresas.error()) {
        <p class="mt-3 text-[14px] text-abeto-2" role="status">
          Não deu para carregar a lista de empresas.
          <button
            type="button"
            class="inline-flex min-h-12 items-center font-semibold text-abeto underline underline-offset-4"
            (click)="empresas.reload()"
          >
            Tentar de novo
          </button>
        </p>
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
            Não deu para trocar o grupo ou o mês agora.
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

  /** ?empresa=: o grupo (0: os líderes sem empresa; sem nada ou "todos": todos os líderes). */
  readonly empresa = input<string>();
  /** ?mes=: aaaa-mm (sem nada, o atual). */
  readonly mes = input<string>();
  /** ?conta=: a pessoa aberta no diálogo (o "voltar" do navegador fecha). */
  readonly conta = input<string>();

  protected readonly capitalizar = capitalizar;

  protected readonly empresas = httpResource<EmpresaResumo[]>(() => `${API_ADMIN}/empresas`);
  protected readonly opcoes = computed(() =>
    (this.empresas.hasValue() ? this.empresas.value() : [])
      .slice()
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
  );

  /** O grupo na tela: o do endereço (uma empresa ou 0, os sem empresa); sem ele, todos os líderes. */
  protected readonly grupo = computed<number | 'todos'>(() => {
    const pedido = Number(this.empresa());
    return this.empresa() && Number.isInteger(pedido) && pedido >= 0 ? pedido : 'todos';
  });

  protected readonly leitura = httpResource<RankingDoGrupo>(() => {
    const grupo = this.grupo();
    const mes = this.mes()?.trim();
    const params = [
      ...(grupo === 'todos' ? [] : [`empresa=${grupo}`]),
      ...(mes ? [`mes=${encodeURIComponent(mes)}`] : []),
    ];
    return `${API_ADMIN}/loja/ranking${params.length ? `?${params.join('&')}` : ''}`;
  });
  /** O último ranking que chegou: trocar de grupo ou de mês deixa o anterior na tela (apagado) até o novo chegar. */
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

  protected escolherGrupo(valor: string): void {
    void this.router.navigate([], {
      queryParams: { empresa: valor === 'todos' ? null : valor, conta: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      state: MANTER_ROLAGEM,
    });
  }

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
