import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, inject, resource, signal } from '@angular/core';

import { numero, quando } from '../../compartilhado/formatos';
import { DadosDaAba } from './dados-da-aba';
import {
  estadoDosPedidos,
  LiderNaLoja,
  plural,
  SITUACOES_DA_TROCA,
  TrocaDoLider,
  TrocaNaEmpresa,
} from './ranking-e-store';

/**
 * Loja: os créditos e os pedidos dos líderes do grupo (uma empresa ou os sem empresa), desde o início. A Loja é
 * uma só para todos os líderes, e só a chave geral abre ou fecha os pedidos (desde 19/12/2026). Aqui: o que os
 * líderes podem fazer na Loja, os números, os itens mais pedidos, cada líder e os pedidos mais recentes, com o
 * que cada um pediu e quando, nunca o endereço, a pergunta, a dedicatória ou o destinatário (o servidor já
 * tira). Um líder abre o painel dele na aba Conquistas, onde estão os pedidos dele.
 */
@Component({
  selector: 'app-secao-store',
  imports: [NgTemplateOutlet],
  host: { class: 'block' },
  styleUrl: './ranking.css',
  styles: `
    .linha {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 16px;
    }
    .linha.troca {
      align-items: flex-start;
      padding-block: 12px;
    }
    .col-num,
    .cabecalho {
      display: none;
    }
    @media (width >= 64rem) {
      .linha.lider,
      .cabecalho {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 80px 80px 80px 88px 150px 18px;
        gap: 16px;
        padding: 10px 20px;
      }
      .cabecalho {
        padding-block: 0;
        color: var(--color-abeto-2);
        font-size: 12.5px;
        font-weight: 600;
      }
      .col-num {
        display: block;
        text-align: right;
        font-size: 14.5px;
        font-variant-numeric: tabular-nums;
      }
      .col-num.data {
        font-size: 13.5px;
      }
      .so-celular {
        display: none;
      }
    }
  `,
  template: `
    <div class="min-w-0">
      <h2 class="display text-[26px] leading-[1.08] font-bold lg:text-[30px]">Loja</h2>
      <p class="texto-apoio mt-1">
        Os créditos e os pedidos dos líderes, desde o início. Você vê o que cada um pediu e quando;
        o endereço, a pergunta e a dedicatória ficam só com o líder e com a equipe da Loja.
      </p>
    </div>

    @if (leitura.error()) {
      <div class="cartao mt-5 px-5 py-10 text-center" role="alert">
        <p class="text-[16px] font-semibold">Não deu para carregar a Loja.</p>
        <p class="mt-1 text-[14.5px] text-abeto-2">Confira a sua conexão e tente de novo.</p>
        <button type="button" class="botao-texto mt-2" (click)="leitura.reload()">
          Tentar de novo
        </button>
      </div>
    } @else if (leitura.hasValue()) {
      @let s = leitura.value();
      @let pedidos = estadoDosPedidos(s.geralLigada);
      <!-- O que os líderes podem fazer na Loja agora (a chave geral vale para todos). -->
      <section class="cartao mt-5 p-5 lg:p-6" aria-label="O que os líderes podem fazer na Loja">
        <span class="estado" [attr.data-tom]="pedidos.tom">{{ pedidos.rotulo }}</span>
        <p class="mt-3 max-w-[72ch] text-[14.5px] leading-snug">{{ textoDosPedidos() }}</p>
        @if (pedidos.tom !== 'ligado') {
          <p class="texto-apoio mt-1">
            A chave geral da Loja vale para todos os líderes e fica no painel, em Loja › Pedidos.
          </p>
        }
      </section>

      <!-- Os números da Loja no grupo. -->
      <dl class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-6">
        <div class="numero">
          <dt>Líderes com créditos</dt>
          <dd class="valor">{{ numero(s.lideresComCreditos) }}</dd>
          <dd class="detalhe">ganharam pelo menos 1</dd>
        </div>
        <div class="numero">
          <dt>Pediram</dt>
          <dd class="valor">{{ numero(s.lideresQueTrocaram) }}</dd>
          <dd class="detalhe">
            {{ s.lideresQueTrocaram === 1 ? 'líder fez' : 'líderes fizeram' }} pelo menos 1 pedido
          </dd>
        </div>
        <div class="numero">
          <dt>Créditos ganhos</dt>
          <dd class="valor">{{ numero(s.creditosGanhos) }}</dd>
          <dd class="detalhe">pontos, boas-vindas e ajustes</dd>
        </div>
        <div class="numero">
          <dt>Créditos usados</dt>
          <dd class="valor">{{ numero(s.creditosTrocados) }}</dd>
          <dd class="detalhe">em itens</dd>
        </div>
        <div class="numero">
          <dt>Saldo em aberto</dt>
          <dd class="valor">{{ numero(s.saldoEmAberto) }}</dd>
          <dd class="detalhe">créditos guardados</dd>
        </div>
        <div class="numero">
          <dt>Pedidos abertos</dt>
          <dd class="valor">{{ numero(s.pedidosAbertos) }}</dd>
          <dd class="detalhe">
            {{
              s.pedidosConcluidos === 1
                ? '1 concluído'
                : numero(s.pedidosConcluidos) + ' concluídos'
            }}
          </dd>
        </div>
      </dl>

      <!-- Os itens mais pedidos: no celular, uma lista; no computador, lado a lado, do 1º ao 5º, com os números alinhados embaixo. -->
      <section class="cartao mt-4 p-5 lg:p-6" aria-labelledby="store-itens">
        <h3 id="store-itens" class="titulo-bloco">Itens mais pedidos</h3>
        @if (s.maisTrocados.length) {
          <ol
            class="mt-3 divide-y divide-linha/70 lg:mt-4 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:divide-x lg:divide-y-0"
          >
            @for (i of s.maisTrocados; track i.item; let n = $index) {
              <li
                class="flex min-h-14 items-center gap-3 py-2.5 lg:flex-col lg:items-start lg:gap-2 lg:px-5 lg:py-0 lg:first:pl-0 lg:last:pr-0"
              >
                <span class="posicao" [class.podio]="n === 0" aria-hidden="true">{{ n + 1 }}</span>
                <span
                  class="min-w-0 flex-1 text-[15px] leading-snug font-semibold break-words lg:flex-none"
                  >{{ i.item }}</span
                >
                <span class="shrink-0 text-right lg:mt-auto lg:text-left">
                  <strong class="block text-[15px] tabular-nums">{{
                    plural(i.trocas, 'pedido', 'pedidos')
                  }}</strong>
                  <span class="block text-[12.5px] text-abeto-2 tabular-nums">{{
                    plural(i.creditos, 'crédito', 'créditos')
                  }}</span>
                </span>
              </li>
            }
          </ol>
        } @else {
          <p class="texto-apoio mt-3">
            Nenhum pedido ainda. Quando os líderes fizerem pedidos, os itens mais procurados
            aparecem aqui.
          </p>
        }
      </section>

      <!-- Cada líder com créditos ou pedidos. -->
      <section class="mt-10" aria-labelledby="store-lideres">
        <h3 id="store-lideres" class="titulo-bloco">Cada líder</h3>
        <p class="texto-apoio mt-1">
          Quem já ganhou créditos ou fez pedidos, de quem usou mais créditos para quem usou menos.
        </p>
        @if (s.lideres.length) {
          <div class="cabecalho mt-4" aria-hidden="true">
            <span>Líder</span>
            <span class="col-num">Saldo</span>
            <span class="col-num">Ganhos</span>
            <span class="col-num">Usados</span>
            <span class="col-num">Pedidos</span>
            <span class="col-num">Último pedido</span>
            <span></span>
          </div>
          <ul class="cartao mt-3 divide-y divide-linha/70 overflow-hidden lg:mt-2">
            @for (l of lideresNaTela(); track l.lider ?? l.email) {
              <li>
                @if (podeAbrir(l.lider)) {
                  <button type="button" class="linha lider" (click)="abrir(l.lider)">
                    <ng-container
                      [ngTemplateOutlet]="colunas"
                      [ngTemplateOutletContext]="{ $implicit: l, abre: true }"
                    />
                  </button>
                } @else {
                  <div class="linha lider">
                    <ng-container
                      [ngTemplateOutlet]="colunas"
                      [ngTemplateOutletContext]="{ $implicit: l, abre: false }"
                    />
                  </div>
                }
              </li>
            }
          </ul>
          @if (s.lideres.length > 12) {
            <button
              type="button"
              class="botao-texto mt-1"
              [attr.aria-expanded]="todosOsLideres()"
              (click)="todosOsLideres.set(!todosOsLideres())"
            >
              {{
                todosOsLideres()
                  ? 'Mostrar só os 12 primeiros'
                  : 'Ver todos os ' + numero(s.lideres.length)
              }}
            </button>
          }
        } @else {
          <p class="cartao mt-3 px-5 py-8 text-center text-[15px] text-abeto-2">
            Quando os líderes ganharem pontos no Portal do Líder, os créditos deles aparecem aqui.
          </p>
        }
      </section>

      <!-- Os pedidos, do mais recente. -->
      <section class="mt-10" aria-labelledby="store-trocas">
        <h3 id="store-trocas" class="titulo-bloco">Pedidos recentes</h3>
        @if (s.trocas.length) {
          <ul class="cartao mt-3 divide-y divide-linha/70 overflow-hidden">
            @for (t of trocasNaTela(); track t.troca.numero) {
              <li>
                @if (podeAbrir(t.lider)) {
                  <button type="button" class="linha troca" (click)="abrir(t.lider)">
                    <ng-container
                      [ngTemplateOutlet]="troca"
                      [ngTemplateOutletContext]="{ $implicit: t, abre: true }"
                    />
                  </button>
                } @else {
                  <div class="linha troca">
                    <ng-container
                      [ngTemplateOutlet]="troca"
                      [ngTemplateOutletContext]="{ $implicit: t, abre: false }"
                    />
                  </div>
                }
              </li>
            }
          </ul>
          @if (s.trocas.length > trocasVisiveis()) {
            <button
              type="button"
              class="botao-texto mt-1"
              (click)="trocasVisiveis.set(trocasVisiveis() + 20)"
            >
              Ver mais {{ numero(Math.min(20, s.trocas.length - trocasVisiveis())) }} de
              {{ numero(s.trocas.length - trocasVisiveis()) }}
            </button>
          }
        } @else {
          <p class="cartao mt-3 px-5 py-8 text-center text-[15px] text-abeto-2">
            Nenhum pedido ainda.
          </p>
        }
      </section>

      <ng-template #colunas let-l let-abre="abre">
        <span class="min-w-0 flex-1" aria-hidden="true">
          <span class="nome block text-[15.5px] leading-snug font-semibold break-words">{{
            l.nome
          }}</span>
          <span class="so-celular block text-[13px] leading-snug text-abeto-2">
            Ganhou {{ numero(l.ganhos) }} · usou {{ numero(l.trocados) }} · {{ pedidosEmTexto(l) }}
          </span>
          <span class="so-celular block text-[13px] leading-snug text-abeto-2">{{
            l.ultimaTroca ? 'Último pedido: ' + quando(l.ultimaTroca) : 'Ainda não pediu'
          }}</span>
        </span>
        <span class="so-celular shrink-0 text-right" aria-hidden="true">
          <strong class="block text-[16px] tabular-nums">{{ numero(l.saldo) }}</strong>
          <span class="block text-[12px] text-abeto-2">de saldo</span>
        </span>
        <span class="col-num font-semibold" aria-hidden="true">{{ numero(l.saldo) }}</span>
        <span class="col-num" aria-hidden="true">{{ numero(l.ganhos) }}</span>
        <span class="col-num" aria-hidden="true">{{ numero(l.trocados) }}</span>
        <span class="col-num" aria-hidden="true"
          >{{ numero(l.pedidos)
          }}{{ l.abertos ? ' (' + numero(l.abertos) + ' em aberto)' : '' }}</span
        >
        <span class="col-num data" aria-hidden="true">{{
          l.ultimaTroca ? quando(l.ultimaTroca) : '—'
        }}</span>
        <span class="w-[18px] shrink-0 text-abeto-3" aria-hidden="true">
          @if (abre) {
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
            >
              <path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          }
        </span>
        <span class="sr-only">{{ resumoDoLider(l) }}</span>
      </ng-template>

      <ng-template #troca let-t let-abre="abre">
        @let x = t.troca;
        @let sit = situacaoDe(x);
        <span class="min-w-0 flex-1">
          <span class="nome block text-[15px] leading-snug font-semibold break-words">{{
            x.item
          }}</span>
          <span class="mt-0.5 block text-[13px] leading-snug text-abeto-2">
            {{ t.nome }} · {{ quando(x.feitoEm) }}
          </span>
          @if (x.opcao) {
            <span class="mt-0.5 block text-[13px] leading-snug">Escolha: {{ x.opcao }}</span>
          }
          <span class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="pilula" [style.background]="sit.fundo" [style.color]="sit.cor">{{
              sit.rotulo
            }}</span>
            @if (x.situacao === 'aberto' && x.etapa) {
              <span class="text-[13px] text-abeto-2">{{ x.etapa }}</span>
            }
          </span>
        </span>
        <span class="shrink-0 text-right">
          <strong class="block text-[15px] tabular-nums">{{ numero(x.preco) }}</strong>
          <span class="block text-[12px] text-abeto-2">{{
            x.preco === 1 ? 'crédito' : 'créditos'
          }}</span>
        </span>
        @if (abre) {
          <svg
            class="mt-0.5 shrink-0 self-center text-abeto-3"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            aria-hidden="true"
          >
            <path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        }
      </ng-template>
    } @else {
      <div class="mt-5 space-y-3" aria-busy="true" aria-label="Carregando a Loja">
        <div class="esqueleto h-[112px]"></div>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          @for (x of [1, 2, 3, 4, 5, 6]; track x) {
            <div class="esqueleto h-[104px]"></div>
          }
        </div>
        <div class="esqueleto h-[240px]"></div>
      </div>
    }
  `,
})
export class SecaoStore {
  protected readonly dados = inject(DadosDaAba);

  protected readonly numero = numero;
  protected readonly estadoDosPedidos = estadoDosPedidos;
  protected readonly quando = quando;
  protected readonly plural = plural;
  protected readonly Math = Math;

  protected readonly leitura = resource({
    params: () => ({ base: this.dados.baseDaEmpresa() }),
    loader: () => this.dados.lojaDaEmpresa(),
  });
  private readonly loja = computed(() => (this.leitura.hasValue() ? this.leitura.value() : null));

  protected readonly todosOsLideres = signal(false);
  protected readonly trocasVisiveis = signal(10);

  protected readonly textoDosPedidos = computed(() => {
    const s = this.loja();
    if (!s) return '';
    return s.geralLigada
      ? 'Os líderes usam os créditos para pedir itens da Loja: conversas com mentores, conteúdos e reconhecimentos.'
      : 'Os pedidos na Loja ainda não abriram: os líderes juntam créditos e veem o catálogo, e os créditos ficam guardados até lá.';
  });

  protected readonly lideresNaTela = computed(() => {
    const lideres = this.loja()?.lideres ?? [];
    return this.todosOsLideres() ? lideres : lideres.slice(0, 12);
  });
  protected readonly trocasNaTela = computed<TrocaNaEmpresa[]>(() =>
    (this.loja()?.trocas ?? []).slice(0, this.trocasVisiveis()),
  );

  /** Os líderes que a aba conhece (quem respondeu o diagnóstico): só eles abrem o painel. */
  private readonly naAba = computed(() => new Set(this.dados.todos().map((l) => l.e.lider.id)));

  constructor() {
    inject(DestroyRef).onDestroy(() => this.dados.ordemPedida.set(null));
  }

  protected podeAbrir(lider: number | null): lider is number {
    return lider !== null && this.naAba().has(lider);
  }

  /** O painel do líder na aba Conquistas, onde estão os créditos e os pedidos dele; as setas seguem a lista "Cada líder". */
  protected abrir(lider: number | null): void {
    if (!this.podeAbrir(lider)) return;
    const naAba = this.naAba();
    this.dados.ordemPedida.set(
      (this.loja()?.lideres ?? []).flatMap((l) =>
        l.lider !== null && naAba.has(l.lider) ? [l.lider] : [],
      ),
    );
    this.dados.abrirLider(lider, 'conquistas');
  }

  protected situacaoDe(t: TrocaDoLider) {
    return SITUACOES_DA_TROCA[t.situacao];
  }

  protected pedidosEmTexto(l: LiderNaLoja): string {
    const pedidos = plural(l.pedidos, 'pedido', 'pedidos');
    return l.abertos ? `${pedidos} (${numero(l.abertos)} em aberto)` : pedidos;
  }

  protected resumoDoLider(l: LiderNaLoja): string {
    const ultima = l.ultimaTroca ? `último pedido ${quando(l.ultimaTroca)}` : 'ainda não pediu';
    return `${l.nome}: saldo de ${plural(l.saldo, 'crédito', 'créditos')}, ganhou ${numero(l.ganhos)}, usou ${numero(l.trocados)}, ${this.pedidosEmTexto(l)}, ${ultima}.`;
  }
}
