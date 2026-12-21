import { Component, computed, input, output, signal } from '@angular/core';

import { numero, quando } from '../../compartilhado/formatos';
import { primeiroNome } from '../dados-rh';
import { CurvaDoAcumulado } from './curva-do-acumulado';
import {
  capitalizar,
  diaDoMes,
  extratoDoMes,
  mesCurto,
  NOME_DO_TIPO,
  plural,
  RankingDoLider,
  SITUACOES_DA_TROCA,
  soOMes,
  TIPOS_DE_PONTO,
} from './ranking-e-store';
import { SeletorDoMes } from './seletor-do-mes';

let proximoId = 0;

/**
 * Um líder no ranking, num mês: a posição no ranking de todos e os pontos, a curva do mês dia a dia, de onde vieram
 * os pontos, o extrato, o mês a mês (tocar num mês abre o mês) e os créditos com os pedidos (desde o
 * início). A mesma peça na aba Conquistas do painel do líder e no ranking da Loja, no painel.
 */
@Component({
  selector: 'app-ranking-do-lider',
  imports: [CurvaDoAcumulado, SeletorDoMes],
  styleUrl: './ranking.css',
  styles: `
    .destaque {
      padding: 18px;
      border-radius: 22px;
      background:
        radial-gradient(110% 80% at 100% 0%, rgb(47 203 107 / 0.2), transparent 60%),
        var(--color-abeto);
      color: #fff;
    }
    .selo-claro {
      display: inline-flex;
      min-height: 26px;
      align-items: center;
      padding: 0 10px;
      border-radius: 999px;
      background: rgb(255 255 255 / 0.14);
      font-size: 12.5px;
      font-weight: 700;
    }
    .bloco {
      padding: 14px 16px;
      border-radius: 20px;
      background: #fff;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-linha) 70%, transparent);
    }
    .bloco.lista {
      padding-block: 4px;
    }
    .mes-do-historico {
      display: grid;
      width: 100%;
      min-height: 56px;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 4px 12px;
      padding: 8px 4px;
      text-align: left;
    }
    .mes-do-historico:hover .nome {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .mes-do-historico[aria-current='true'] .nome {
      font-weight: 700;
    }
    .mes-do-historico:focus-visible {
      border-radius: 12px;
      outline: 2px solid var(--color-acao);
      outline-offset: -2px;
    }
  `,
  template: `
    @let d = detalhe();
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h3 class="sr-only">Ranking de {{ d.nomeDoMes }}</h3>
      <app-seletor-do-mes [meses]="d.meses" [mes]="d.mes" (mudar)="mudarMes.emit($event)" />
    </div>

    @if (d.conta === null) {
      <p class="bloco mt-4 text-[15px] leading-snug text-abeto-2">
        {{ primeiro() }} ainda não criou a conta no Portal do Líder. Os pontos e os créditos começam
        a contar quando entrar.
        @if (d.participantes) {
          Em {{ soOMes(d.nomeDoMes) }},
          {{
            d.participantes === 1
              ? '1 líder pontuou'
              : numero(d.participantes) + ' líderes pontuaram'
          }}
          no ranking de todos.
        }
      </p>
    } @else {
      <!-- A posição e os pontos do mês. -->
      <section class="destaque mt-4" [attr.aria-labelledby]="id + '-posicao'">
        <p class="text-[12.5px] font-bold tracking-[0.1em] text-white/75 uppercase">
          {{ capitalizar(d.nomeDoMes) }} · {{ d.grupo }}
        </p>
        <div class="mt-2 flex items-end justify-between gap-4">
          <div class="min-w-0">
            <h3 [id]="id + '-posicao'" class="display text-[32px] leading-none font-bold">
              {{ d.posicao === null ? 'Sem posição' : d.posicao + 'º lugar' }}
            </h3>
            <p class="mt-1.5 text-[14px] leading-snug text-white/80">{{ textoDaPosicao() }}</p>
          </div>
          <p class="shrink-0 text-right">
            <strong class="display block text-[32px] leading-none tabular-nums">{{
              numero(d.pontos)
            }}</strong>
            <span class="text-[12.5px] text-white/75">{{
              d.pontos === 1 ? 'ponto no mês' : 'pontos no mês'
            }}</span>
          </p>
        </div>
        @if ((d.posicao !== null && d.posicao <= 10) || oculto()) {
          <div class="mt-3 flex flex-wrap gap-2">
            @if (d.posicao !== null && d.posicao <= 10) {
              <span class="selo-claro">{{ atual() ? 'No Top 10' : 'Ficou no Top 10' }}</span>
            }
            @if (oculto()) {
              <span class="selo-claro">Só as iniciais para os outros líderes</span>
            }
          </div>
        }
      </section>

      <!-- O mês dia a dia. -->
      <section class="mt-6" [attr.aria-labelledby]="id + '-dia'">
        <h3 [id]="id + '-dia'" class="sobretitulo">Dia a dia</h3>
        <div class="bloco mt-3">
          <app-curva-do-acumulado
            [acumulado]="d.acumulado"
            [diasNoMes]="d.diasNoMes"
            [mesCurto]="curto()"
            [corte]="d.corte"
          />
        </div>
      </section>

      <!-- De onde vieram os pontos: os seis tipos, mesmo os que ficaram em zero. -->
      <section class="mt-6" [attr.aria-labelledby]="id + '-tipos'">
        <h3 [id]="id + '-tipos'" class="sobretitulo">De onde vieram os pontos</h3>
        <ul class="bloco lista mt-3 divide-y divide-linha/70">
          @for (t of tipos(); track t.id) {
            <li class="py-2.5">
              <div class="flex items-baseline justify-between gap-3 text-[14.5px]">
                <span class="min-w-0" [class.text-abeto-2]="!t.pontos">
                  <span class="font-semibold">{{ t.nome }}</span>
                  @if (t.quantas) {
                    <span class="text-[13px] text-abeto-2">
                      · {{ plural(t.quantas, t.unidade[0], t.unidade[1]) }}</span
                    >
                  }
                </span>
                <strong
                  class="shrink-0 tabular-nums"
                  [class.font-normal]="!t.pontos"
                  [class.text-abeto-2]="!t.pontos"
                  >{{ t.pontos ? numero(t.pontos) : '—' }}</strong
                >
              </div>
              <div class="trilho mt-1.5" aria-hidden="true">
                <span
                  [class.zero]="!t.pontos"
                  [style.width.%]="(t.pontos / maiorTipo()) * 100"
                ></span>
              </div>
            </li>
          }
        </ul>
      </section>

      <!-- O extrato do mês, do mais recente para o mais antigo. -->
      <section class="mt-6" [attr.aria-labelledby]="id + '-extrato'">
        <h3 [id]="id + '-extrato'" class="sobretitulo">Conquistas de {{ soOMes(d.nomeDoMes) }}</h3>
        @if (extrato().length) {
          <ul class="bloco lista mt-3 divide-y divide-linha/70">
            @for (l of extratoNaTela(); track $index) {
              <li class="flex min-h-14 items-center gap-3 py-2.5">
                <span class="w-12 shrink-0 text-[13px] font-semibold text-abeto-2 tabular-nums">{{
                  diaDoMes(d.mes, l.dia)
                }}</span>
                <span class="min-w-0 flex-1">
                  <span class="block text-[14.5px] leading-snug font-semibold break-words">{{
                    l.titulo
                  }}</span>
                  <span class="block text-[13px] leading-snug text-abeto-2"
                    >{{ nomeDoTipo[l.tipo].nome }}{{ l.detalhe ? ' · ' + l.detalhe : '' }}</span
                  >
                </span>
                <strong class="shrink-0 text-[14.5px] tabular-nums">+{{ numero(l.pontos) }}</strong>
              </li>
            }
          </ul>
          @if (extrato().length > 6) {
            <button
              type="button"
              class="botao-texto mt-1"
              [attr.aria-expanded]="extratoInteiro()"
              (click)="extratoInteiro.set(!extratoInteiro())"
            >
              {{
                extratoInteiro()
                  ? 'Mostrar só as 6 mais recentes'
                  : 'Ver as ' + numero(extrato().length) + ' conquistas do mês'
              }}
            </button>
          }
        } @else {
          <p class="bloco mt-3 text-[14.5px] text-abeto-2">
            Nenhuma conquista em {{ soOMes(d.nomeDoMes) }}{{ atual() ? ' até agora' : '' }}.
          </p>
        }
      </section>

      <!-- Mês a mês: tocar num mês abre o mês. -->
      <section class="mt-6" [attr.aria-labelledby]="id + '-meses'">
        <h3 [id]="id + '-meses'" class="sobretitulo">Mês a mês</h3>
        @if (d.historico.length > 1) {
          <ul class="bloco lista mt-3 divide-y divide-linha/70">
            @for (m of d.historico; track m.mes; let ehAtual = $first) {
              <li>
                <button
                  type="button"
                  class="mes-do-historico"
                  [attr.aria-current]="m.mes === d.mes ? 'true' : null"
                  (click)="mudarMes.emit(m.mes)"
                >
                  <span class="min-w-0">
                    <span class="nome block text-[14.5px]"
                      >{{ capitalizar(m.nome) }}{{ ehAtual ? ' (atual)' : '' }}</span
                    >
                    <span class="block text-[13px] text-abeto-2">
                      {{
                        m.posicao === null
                          ? 'Sem posição'
                          : m.posicao + 'º de ' + numero(m.participantes) + ' no ranking de todos'
                      }}
                    </span>
                  </span>
                  <strong class="text-[14.5px] tabular-nums">{{
                    plural(m.pontos, 'ponto', 'pontos')
                  }}</strong>
                  <span class="trilho col-span-2 block" aria-hidden="true"
                    ><span
                      [class.zero]="!m.pontos"
                      [style.width.%]="(m.pontos / maiorMes()) * 100"
                    ></span
                  ></span>
                </button>
              </li>
            }
          </ul>
        } @else {
          <p class="bloco mt-3 text-[14px] leading-snug text-abeto-2">
            O ranking começou em {{ d.historico[0]?.nome ?? d.nomeDoMes }}. A cada mês, os pontos
            começam do zero e o mês que passou fica aqui, com a posição.
          </p>
        }
      </section>

      <!-- Os créditos e os pedidos: desde o início, não só no mês. -->
      @let c = d.creditos;
      <section class="mt-6 mb-2" [attr.aria-labelledby]="id + '-creditos'">
        <h3 [id]="id + '-creditos'" class="sobretitulo">Créditos e pedidos, desde o início</h3>
        <dl class="mt-3 grid grid-cols-3 gap-2">
          <div class="numero">
            <dt>Saldo</dt>
            <dd class="valor">{{ numero(c.saldo) }}</dd>
            <dd class="detalhe">para usar</dd>
          </div>
          <div class="numero">
            <dt>Ganhos</dt>
            <dd class="valor">{{ numero(c.ganhos) }}</dd>
            <dd class="detalhe">pontos, boas-vindas e ajustes</dd>
          </div>
          <div class="numero">
            <dt>Usados</dt>
            <dd class="valor">{{ numero(c.trocados) }}</dd>
            <dd class="detalhe">na Loja</dd>
          </div>
        </dl>
        @if (c.reservado) {
          <p class="mt-2 text-[13.5px] leading-snug text-abeto-2">
            {{ plural(c.reservado, 'crédito está reservado', 'créditos estão reservados') }} em
            pedidos que aguardam aprovação.
          </p>
        }
        @if (c.trocas.length) {
          <ul class="bloco lista mt-3 divide-y divide-linha/70">
            @for (t of trocasNaTela(); track t.numero) {
              @let s = situacoes[t.situacao];
              <li class="flex items-start justify-between gap-3 py-3">
                <div class="min-w-0">
                  <p class="text-[15px] leading-snug font-semibold break-words">{{ t.item }}</p>
                  <p class="mt-0.5 text-[13px] leading-snug text-abeto-2">
                    {{ quando(t.feitoEm) }} · Pedido {{ t.numero }}
                  </p>
                  @if (t.opcao) {
                    <p class="mt-0.5 text-[13px] leading-snug">Escolha: {{ t.opcao }}</p>
                  }
                  <p class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span class="pilula" [style.background]="s.fundo" [style.color]="s.cor">{{
                      s.rotulo
                    }}</span>
                    @if (t.situacao === 'aberto' && t.etapa) {
                      <span class="text-[13px] text-abeto-2">{{ t.etapa }}</span>
                    }
                  </p>
                </div>
                <p class="shrink-0 text-right">
                  <strong class="block text-[15px] tabular-nums">{{ numero(t.preco) }}</strong>
                  <span class="text-[12px] text-abeto-2">{{
                    t.preco === 1 ? 'crédito' : 'créditos'
                  }}</span>
                </p>
              </li>
            }
          </ul>
          @if (c.trocas.length > 5) {
            <button
              type="button"
              class="botao-texto mt-1"
              [attr.aria-expanded]="todasAsTrocas()"
              (click)="todasAsTrocas.set(!todasAsTrocas())"
            >
              {{
                todasAsTrocas()
                  ? 'Mostrar só os 5 mais recentes'
                  : 'Ver os ' + numero(c.trocas.length) + ' pedidos'
              }}
            </button>
          }
        } @else {
          <p class="bloco mt-3 text-[14px] text-abeto-2">
            {{ primeiro() }} ainda não fez nenhum pedido na Loja.
          </p>
        }
      </section>
    }
  `,
})
export class RankingDoLiderDetalhe {
  readonly detalhe = input.required<RankingDoLider>();
  readonly mudarMes = output<string>();

  protected readonly id = `ranking-do-lider-${++proximoId}`;
  protected readonly numero = numero;
  protected readonly quando = quando;
  protected readonly plural = plural;
  protected readonly capitalizar = capitalizar;
  protected readonly soOMes = soOMes;
  protected readonly diaDoMes = diaDoMes;
  protected readonly nomeDoTipo = NOME_DO_TIPO;
  protected readonly situacoes = SITUACOES_DA_TROCA;

  protected readonly extratoInteiro = signal(false);
  protected readonly todasAsTrocas = signal(false);

  protected readonly primeiro = computed(() => primeiroNome(this.detalhe().nome));
  /** O mês na tela é o atual (o primeiro da lista, que vai do atual ao primeiro mês do ranking). */
  protected readonly atual = computed(() => this.detalhe().mes === this.detalhe().meses[0]?.mes);
  protected readonly curto = computed(() => mesCurto(this.detalhe().mes));
  protected readonly oculto = computed(
    () => this.detalhe().posicao !== null && !this.detalhe().nomeVisivel,
  );

  protected readonly textoDaPosicao = computed(() => {
    const d = this.detalhe();
    const mes = soOMes(d.nomeDoMes);
    const quem = d.participantes === 1 ? '1 líder' : `${numero(d.participantes)} líderes`;
    if (d.posicao !== null)
      return this.atual()
        ? `no ranking de todos, entre ${quem} que pontuaram até agora`
        : `no ranking de todos, entre ${quem} que pontuaram em ${mes}`;
    const ninguem = d.participantes ? `; ${quem} pontuaram no ranking de todos` : '';
    return this.atual()
      ? `${this.primeiro()} ainda não pontuou em ${mes}${ninguem}`
      : `${this.primeiro()} não pontuou em ${mes}${ninguem}`;
  });

  /** Os seis tipos, com quantas conquistas de cada (pelo extrato do mês) e os pontos. */
  protected readonly tipos = computed(() => {
    const d = this.detalhe();
    return TIPOS_DE_PONTO.map((t) => ({
      ...t,
      pontos: d.porTipo[t.id] ?? 0,
      quantas: d.lancamentos.filter((l) => l.tipo === t.id).length,
    }));
  });
  protected readonly maiorTipo = computed(() => Math.max(1, ...this.tipos().map((t) => t.pontos)));
  protected readonly maiorMes = computed(() =>
    Math.max(1, ...this.detalhe().historico.map((m) => m.pontos)),
  );

  protected readonly extrato = computed(() => extratoDoMes(this.detalhe().lancamentos));
  protected readonly extratoNaTela = computed(() =>
    this.extratoInteiro() ? this.extrato() : this.extrato().slice(0, 6),
  );
  protected readonly trocasNaTela = computed(() => {
    const trocas = this.detalhe().creditos.trocas;
    return this.todasAsTrocas() ? trocas : trocas.slice(0, 5);
  });
}
