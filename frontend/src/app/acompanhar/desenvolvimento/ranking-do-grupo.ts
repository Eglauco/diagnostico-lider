import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import {
  capitalizar,
  estadoDosPedidos,
  LiderNoRanking,
  plural,
  RankingDoGrupo,
  soOMes,
  TIPOS_DE_PONTO,
} from './ranking-e-store';

/** Quantos aparecem de cada grupo grande antes do "Ver todos". */
const LIMITE = 20;

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR');

/**
 * Os líderes de um grupo (uma empresa, os sem empresa ou todos) no ranking de todos, num mês. Desde 19/12/2026 o
 * ranking é um só para todos os líderes e a Loja só tem a chave geral: o cartão do topo diz o que os líderes veem e se
 * os pedidos estão abertos; depois vêm os números do grupo, de onde vieram os pontos e a lista completa, com o nome
 * de todos e a posição no ranking de todos: quem está no Top 10 de todos, quem está fora dele, quem tem conta e não
 * pontuou e, no fim, quem ainda não criou a conta. A linha abre o líder quando dá (podeAbrir). A mesma peça na aba
 * Desenvolvimento e na Loja do painel.
 */
@Component({
  selector: 'app-ranking-do-grupo',
  imports: [NgTemplateOutlet],
  styleUrl: './ranking.css',
  styles: `
    .linha {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 16px;
    }
    .col-nome {
      flex: 1;
    }
    .col-tipo,
    .col-saldo,
    .col-trocas,
    .cabecalho {
      display: none;
    }
    .col-pontos {
      flex: none;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .col-seta {
      width: 18px;
      flex: none;
      color: var(--color-abeto-3);
    }
    @media (width >= 64rem) {
      .linha,
      .cabecalho {
        display: grid;
        grid-template-columns: 32px minmax(0, 1fr) 88px 72px 64px 18px;
        gap: 16px;
        padding: 10px 20px;
      }
      .cabecalho {
        padding-block: 0;
        align-items: end;
        color: var(--color-abeto-2);
        font-size: 12.5px;
        font-weight: 600;
      }
      .col-saldo,
      .col-trocas {
        display: block;
        text-align: right;
        font-size: 14.5px;
        font-variant-numeric: tabular-nums;
      }
      .so-celular-saldo,
      .rotulo-pontos {
        display: none;
      }
    }
    @media (width >= 80rem) {
      .linha,
      .cabecalho {
        grid-template-columns: 32px minmax(0, 1fr) repeat(6, 72px) 88px 72px 64px 18px;
      }
      .col-tipo {
        display: block;
        text-align: right;
        font-size: 14.5px;
        font-variant-numeric: tabular-nums;
      }
      .so-celular-tipos {
        display: none;
      }
    }
    /* Quem ainda não tem conta: só o nome, sem colunas. */
    .linha.compacta {
      display: flex;
      min-height: 56px;
    }
  `,
  template: `
    @let r = ranking();
    @let pedidos = estadoDosPedidos(r.geralLigada);
    @let mes = soOMes(r.nomeDoMes);

    <!-- O que os líderes veem: o ranking de todos e se os pedidos na Loja estão abertos (a chave geral). -->
    <section class="cartao p-5 lg:p-6" aria-label="O que os líderes veem">
      <div class="flex flex-wrap gap-2">
        <span class="estado" data-tom="ligado">Ranking de todos os líderes</span>
        <span class="estado" [attr.data-tom]="pedidos.tom">{{ pedidos.rotulo }}</span>
      </div>
      <p class="mt-3 max-w-[72ch] text-[14.5px] leading-snug">{{ textoDoRanking() }}</p>
      <p class="texto-apoio mt-1">{{ textoDosPedidos() }}</p>
    </section>

    <!-- Os números do grupo no mês. -->
    <dl class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-6">
      @if (r.empresa) {
        <div class="numero">
          <dt>Líderes</dt>
          <dd class="valor">{{ numero(r.lideres) }}</dd>
          <dd class="detalhe">responderam o diagnóstico</dd>
        </div>
        <div class="numero">
          <dt>Com conta no portal</dt>
          <dd class="valor">{{ numero(r.comConta) }}</dd>
          <dd class="detalhe">
            {{
              r.lideres ? porcento(r.comConta / r.lideres) + ' dos líderes' : 'nenhum líder ainda'
            }}
          </dd>
        </div>
      }
      <div class="numero">
        <dt>Pontuaram</dt>
        <dd class="valor">{{ numero(r.pontuaram) }}</dd>
        <dd class="detalhe">
          em {{ mes
          }}{{ r.empresa && r.comConta ? ', de ' + numero(r.comConta) + ' com conta' : '' }}
        </dd>
      </div>
      <div class="numero">
        <dt>Pontos</dt>
        <dd class="valor">{{ numero(r.pontos) }}</dd>
        <dd class="detalhe">{{ atual() ? 'no mês, até agora' : 'no mês' }}</dd>
      </div>
      <div class="numero">
        <dt>Média</dt>
        <dd class="valor">{{ r.media === null ? '—' : numero(r.media) }}</dd>
        <dd class="detalhe">por líder que pontuou</dd>
      </div>
      <div class="numero">
        <dt>Corte do Top 10</dt>
        <dd class="valor">{{ r.corte === null ? '—' : numero(r.corte) }}</dd>
        <dd class="detalhe">
          {{
            r.corte === null
              ? 'menos de 10 pontuaram no ranking de todos'
              : 'pontos do 10º lugar no ranking de todos'
          }}
        </dd>
      </div>
    </dl>

    <!-- De onde vieram os pontos do grupo e como eles são contados. -->
    <div
      class="mt-4 grid gap-4 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-6"
    >
      <section class="cartao p-5 lg:p-6" [attr.aria-labelledby]="'tipos-' + r.empresa">
        <h3 [id]="'tipos-' + r.empresa" class="titulo-bloco">De onde vieram os pontos</h3>
        <ul class="mt-4 space-y-3.5">
          @for (t of tiposDoGrupo(); track t.id) {
            <li>
              <div class="flex items-baseline justify-between gap-3 text-[14.5px]">
                <span class="font-semibold" [class.text-abeto-2]="!t.pontos">{{ t.nome }}</span>
                <span class="shrink-0 tabular-nums">
                  <strong [class.font-normal]="!t.pontos" [class.text-abeto-2]="!t.pontos">{{
                    t.pontos ? numero(t.pontos) : '—'
                  }}</strong>
                  @if (t.pontos && r.pontos) {
                    <span class="ml-1 text-[13px] text-abeto-2">{{
                      porcento(t.pontos / somaDosTipos())
                    }}</span>
                  }
                </span>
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
      <section class="cartao p-5 lg:p-6" [attr.aria-labelledby]="'regras-' + r.empresa">
        <h3 [id]="'regras-' + r.empresa" class="titulo-bloco">Como os pontos são contados</h3>
        <ul class="mt-3 space-y-2 text-[14px] leading-snug">
          @for (t of tipos; track t.id) {
            <li>
              <strong class="font-semibold">{{ t.curto }}:</strong> {{ t.como }}.
            </li>
          }
        </ul>
        <p class="texto-apoio mt-4">
          Os pontos do ranking começam do zero todo mês. A cada 10 pontos, o líder ganha 1 crédito
          para a Loja, e os créditos não vencem. Rever uma aula ou passar tempo no portal não vale
          pontos.
        </p>
      </section>
    </div>

    <!-- A lista: quem está no Top 10 de todos, quem está fora dele, quem não pontuou e quem ainda não tem conta. -->
    <section class="mt-10" [attr.aria-labelledby]="'lista-' + r.empresa">
      <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div class="min-w-0">
          <h3 [id]="'lista-' + r.empresa" class="titulo-bloco">Todos os líderes</h3>
          <p class="texto-apoio mt-1">
            Pontos de {{ mes }}, com a posição no ranking de todos ({{
              r.noRanking === 1 ? '1 líder pontuou' : numero(r.noRanking) + ' líderes pontuaram'
            }}); saldo e pedidos, desde o início.{{
              algumAbre() ? ' Abra um líder para ver o mês dia a dia e os pedidos.' : ''
            }}
          </p>
        </div>
        @if (r.lista.length >= 8) {
          <div class="relative w-full sm:w-64">
            <label [for]="'busca-ranking-' + r.empresa" class="sr-only"
              >Buscar líder pelo nome</label
            >
            <svg
              class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-abeto-3"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16 16l4.5 4.5" stroke-linecap="round" />
            </svg>
            <input
              #campoBusca
              [id]="'busca-ranking-' + r.empresa"
              class="busca"
              type="search"
              enterkeyhint="search"
              autocomplete="off"
              placeholder="Buscar pelo nome"
              [value]="busca()"
              (input)="busca.set(campoBusca.value)"
            />
          </div>
        }
      </div>
      <p class="sr-only" aria-live="polite">{{ busca() ? encontrados() : '' }}</p>

      @if (!r.lista.length) {
        <p class="cartao mt-5 px-5 py-8 text-center text-[15px] text-abeto-2">
          {{
            r.empresa
              ? 'Quando os líderes responderem o diagnóstico, eles aparecem aqui.'
              : 'Ninguém pontuou em ' + mes + ' ainda.'
          }}
        </p>
      } @else if (busca() && !filtrados().length) {
        <p class="cartao mt-5 px-5 py-8 text-center text-[15px] text-abeto-2">
          Ninguém com “{{ busca() }}” no nome.
        </p>
      }

      @if (top10().length) {
        <h4 class="sobretitulo mt-6">No Top 10 de todos · o que os líderes veem</h4>
        <ng-container [ngTemplateOutlet]="cabecalho" />
        <!-- Uma lista simples: as posições são as do ranking de todos e podem pular (2º, 7º…). -->
        <ul class="cartao mt-2 divide-y divide-linha/70 overflow-hidden">
          @for (l of top10(); track l.conta) {
            <li>
              <ng-container
                [ngTemplateOutlet]="linha"
                [ngTemplateOutletContext]="{ $implicit: l }"
              />
            </li>
          }
        </ul>
      }

      @if (depois().length) {
        <h4 class="sobretitulo mt-8">Do 11º lugar em diante no ranking de todos</h4>
        <ng-container [ngTemplateOutlet]="cabecalho" />
        <ul class="cartao mt-2 divide-y divide-linha/70 overflow-hidden">
          @for (l of limitar(depois(), 'depois'); track l.conta) {
            <li>
              <ng-container
                [ngTemplateOutlet]="linha"
                [ngTemplateOutletContext]="{ $implicit: l }"
              />
            </li>
          }
        </ul>
        <ng-container
          [ngTemplateOutlet]="verTodos"
          [ngTemplateOutletContext]="{ $implicit: 'depois', total: depois().length }"
        />
      }

      @if (semPontos().length) {
        <h4 class="sobretitulo mt-8">Sem pontos em {{ mes }}</h4>
        <p class="texto-apoio mt-1">Já têm conta no portal, mas ainda não pontuaram no mês.</p>
        <ul class="cartao mt-3 divide-y divide-linha/70 overflow-hidden">
          @for (l of limitar(semPontos(), 'semPontos'); track l.conta) {
            <li>
              <ng-container
                [ngTemplateOutlet]="linha"
                [ngTemplateOutletContext]="{ $implicit: l }"
              />
            </li>
          }
        </ul>
        <ng-container
          [ngTemplateOutlet]="verTodos"
          [ngTemplateOutletContext]="{ $implicit: 'semPontos', total: semPontos().length }"
        />
      }

      @if (semConta().length) {
        <h4 class="sobretitulo mt-8">Ainda sem conta no portal</h4>
        <p class="texto-apoio mt-1">
          Responderam o diagnóstico, mas ainda não entraram no Portal do Líder. Os pontos começam
          quando criarem a conta.
        </p>
        <ul class="cartao mt-3 divide-y divide-linha/70 overflow-hidden">
          @for (l of limitar(semConta(), 'semConta'); track l.lider ?? l.email) {
            <li>
              @if (podeAbrir()(l)) {
                <button type="button" class="linha compacta" (click)="abrir.emit(l)">
                  <ng-container
                    [ngTemplateOutlet]="semContaLinha"
                    [ngTemplateOutletContext]="{ $implicit: l, abre: true }"
                  />
                </button>
              } @else {
                <div class="linha compacta">
                  <ng-container
                    [ngTemplateOutlet]="semContaLinha"
                    [ngTemplateOutletContext]="{ $implicit: l, abre: false }"
                  />
                </div>
              }
            </li>
          }
        </ul>
        <ng-container
          [ngTemplateOutlet]="verTodos"
          [ngTemplateOutletContext]="{ $implicit: 'semConta', total: semConta().length }"
        />
      }
    </section>

    <!-- Os títulos das colunas (no computador; no celular cada linha diz o que é cada número). -->
    <ng-template #cabecalho>
      <div class="cabecalho mt-3" aria-hidden="true">
        <span>#</span>
        <span>Líder</span>
        @for (t of tipos; track t.id) {
          <span class="col-tipo">{{ t.curto }}</span>
        }
        <span class="col-pontos">Pontos</span>
        <span class="col-saldo">Saldo</span>
        <span class="col-trocas">Pedidos</span>
        <span></span>
      </div>
    </ng-template>

    <!-- Uma linha: um botão quando abre o líder; senão, só a linha. O nome para o leitor de tela é o resumo. -->
    <ng-template #linha let-l>
      @if (podeAbrir()(l)) {
        <button type="button" class="linha" (click)="abrir.emit(l)">
          <ng-container
            [ngTemplateOutlet]="colunas"
            [ngTemplateOutletContext]="{ $implicit: l, abre: true }"
          />
        </button>
      } @else {
        <div class="linha">
          <ng-container
            [ngTemplateOutlet]="colunas"
            [ngTemplateOutletContext]="{ $implicit: l, abre: false }"
          />
        </div>
      }
    </ng-template>

    <ng-template #colunas let-l let-abre="abre">
      <span
        class="posicao"
        [class.podio]="l.posicao !== null && l.posicao <= 3"
        aria-hidden="true"
        >{{ l.posicao ?? '—' }}</span
      >
      <span class="col-nome min-w-0" aria-hidden="true">
        <span class="nome block text-[15.5px] leading-snug font-semibold break-words">{{
          l.nome
        }}</span>
        @if (comEmpresa()) {
          <span class="block text-[13px] leading-snug text-abeto-2">{{
            l.empresa ?? 'Sem empresa'
          }}</span>
        }
        @if (l.posicao !== null) {
          <span class="block text-[13px] leading-snug text-abeto-2">{{ posicaoEmTexto(l) }}</span>
        }
        @if (oculto(l)) {
          <span class="selo-oculto mt-1">Nome oculto para os outros líderes</span>
        }
        <span class="so-celular-tipos mt-0.5 block text-[13px] leading-snug text-abeto-2">{{
          tiposEmTexto(l)
        }}</span>
        <span class="so-celular-saldo block text-[13px] leading-snug text-abeto-2">{{
          saldoEmTexto(l)
        }}</span>
      </span>
      @for (t of tipos; track t.id) {
        <span class="col-tipo" [class.text-abeto-2]="!l.porTipo[t.id]" aria-hidden="true">{{
          l.porTipo[t.id] ? numero(l.porTipo[t.id]) : '—'
        }}</span>
      }
      <span class="col-pontos" aria-hidden="true">
        <strong class="block text-[16px]">{{ numero(l.pontos) }}</strong>
        <span class="rotulo-pontos block text-[12px] text-abeto-2">{{
          l.pontos === 1 ? 'ponto' : 'pontos'
        }}</span>
      </span>
      <span class="col-saldo" aria-hidden="true">{{ numero(l.saldo) }}</span>
      <span class="col-trocas" aria-hidden="true">{{ numero(l.trocas) }}</span>
      <span class="col-seta" aria-hidden="true">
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
      <span class="sr-only">{{ resumo(l) }}</span>
    </ng-template>

    <ng-template #semContaLinha let-l let-abre="abre">
      <span class="col-nome min-w-0">
        <span class="nome block text-[15px] leading-snug font-semibold break-words">{{
          l.nome
        }}</span>
        <span class="block text-[13px] text-abeto-2"
          >{{ comEmpresa() ? (l.empresa ?? 'Sem empresa') + ' · ' : '' }}Ainda sem conta no
          portal</span
        >
      </span>
      @if (abre) {
        <svg
          class="shrink-0 text-abeto-3"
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

    <ng-template #verTodos let-grupo let-total="total">
      @if (!busca() && total > limite) {
        <button
          type="button"
          class="botao-texto mt-1"
          [attr.aria-expanded]="abertos().has(grupo)"
          (click)="alternar(grupo)"
        >
          {{
            abertos().has(grupo)
              ? 'Mostrar só os ' + limite + ' primeiros'
              : 'Ver todos os ' + numero(total)
          }}
        </button>
      }
    </ng-template>
  `,
})
export class RankingDoGrupoVista {
  readonly ranking = input.required<RankingDoGrupo>();
  /** Se a linha de um líder abre alguma coisa (o painel do líder, o detalhe da conta). */
  readonly podeAbrir = input<(l: LiderNoRanking) => boolean>(() => false);
  readonly abrir = output<LiderNoRanking>();

  protected readonly numero = numero;
  protected readonly estadoDosPedidos = estadoDosPedidos;
  protected readonly soOMes = soOMes;
  protected readonly tipos = TIPOS_DE_PONTO;
  protected readonly limite = LIMITE;

  protected readonly busca = signal('');
  /** Os grupos grandes abertos por inteiro ("Ver todos"). */
  protected readonly abertos = signal<ReadonlySet<string>>(new Set());

  protected readonly atual = computed(() => this.ranking().mes === this.ranking().meses[0]?.mes);

  /** Com o grupo de todos os líderes, cada linha diz de que empresa o líder veio. */
  protected readonly comEmpresa = computed(() => this.ranking().empresa === null);

  /** O ranking é um só para todos os líderes (das empresas e os sem empresa): cada um vê o Top 10 de todos. */
  protected readonly textoDoRanking = computed(() => {
    const r = this.ranking();
    const quem =
      r.empresa === null
        ? 'O ranking é um só para todos os líderes, das empresas e os sem empresa'
        : r.empresa === 0
          ? 'Os líderes sem empresa estão no ranking de todos, com os das empresas'
          : `Os líderes da ${r.grupo} estão no ranking de todos, com os das outras empresas e os sem empresa`;
    const quantos =
      r.noRanking === 1 ? '1 líder pontuou' : `${numero(r.noRanking)} líderes pontuaram`;
    return `${quem}: em ${soOMes(r.nomeDoMes)}, ${quantos}. Cada um vê o Top 10 de todos e a própria posição. No Top 10, o nome aparece só de quem escolheu mostrar. Aqui você vê o nome de todos.`;
  });

  /** A chave geral da Loja é a única: abre ou fecha os pedidos para todos os líderes. */
  protected readonly textoDosPedidos = computed(() =>
    this.ranking().geralLigada
      ? 'Na Loja, eles usam os créditos para fazer pedidos.'
      : 'Os pedidos na Loja ainda não abriram: os créditos ficam guardados até lá. A chave geral fica no painel, em Loja › Pedidos.',
  );

  protected readonly tiposDoGrupo = computed(() =>
    TIPOS_DE_PONTO.map((t) => ({ ...t, pontos: this.ranking().porTipo[t.id] ?? 0 })),
  );
  protected readonly maiorTipo = computed(() =>
    Math.max(1, ...this.tiposDoGrupo().map((t) => t.pontos)),
  );
  protected readonly somaDosTipos = computed(() =>
    Math.max(
      1,
      this.tiposDoGrupo().reduce((s, t) => s + t.pontos, 0),
    ),
  );

  protected readonly filtrados = computed(() => {
    const termo = semAcento(this.busca().trim());
    const lista = this.ranking().lista;
    return termo ? lista.filter((l) => semAcento(l.nome).includes(termo)) : lista;
  });
  protected readonly top10 = computed(() =>
    this.filtrados().filter((l) => l.posicao !== null && l.posicao <= 10),
  );
  protected readonly depois = computed(() =>
    this.filtrados().filter((l) => l.posicao !== null && l.posicao > 10),
  );
  protected readonly semPontos = computed(() =>
    this.filtrados().filter((l) => l.posicao === null && l.conta !== null),
  );
  protected readonly semConta = computed(() => this.filtrados().filter((l) => l.conta === null));
  protected readonly algumAbre = computed(() =>
    this.ranking().lista.some((l) => this.podeAbrir()(l)),
  );
  protected readonly encontrados = computed(() => {
    const n = this.filtrados().length;
    return n === 0
      ? 'Ninguém encontrado.'
      : n === 1
        ? '1 líder encontrado.'
        : `${numero(n)} líderes encontrados.`;
  });

  protected limitar(lista: LiderNoRanking[], grupo: string): LiderNoRanking[] {
    return this.busca() || this.abertos().has(grupo) ? lista : lista.slice(0, LIMITE);
  }

  protected alternar(grupo: string): void {
    this.abertos.update((atual) => {
      const novo = new Set(atual);
      if (!novo.delete(grupo)) novo.add(grupo);
      return novo;
    });
  }

  /** "12º de 340 no ranking de todos". */
  protected posicaoEmTexto(l: LiderNoRanking): string {
    return `${l.posicao}º de ${numero(this.ranking().noRanking)} no ranking de todos`;
  }

  protected oculto(l: LiderNoRanking): boolean {
    return l.posicao !== null && !l.nomeVisivel;
  }

  protected porcento(parte: number): string {
    return `${Math.round(parte * 100)}%`;
  }

  /** "Aulas 45 · Conteúdos 100": só os tipos com pontos (no celular e no computador médio). */
  protected tiposEmTexto(l: LiderNoRanking): string {
    const com = TIPOS_DE_PONTO.filter((t) => l.porTipo[t.id]);
    return com.length
      ? com.map((t) => `${t.curto} ${numero(l.porTipo[t.id])}`).join(' · ')
      : 'Sem pontos no mês';
  }

  protected saldoEmTexto(l: LiderNoRanking): string {
    return `Saldo de ${plural(l.saldo, 'crédito', 'créditos')} · ${plural(l.trocas, 'pedido', 'pedidos')}`;
  }

  /** O que o leitor de tela lê na linha: a posição, o nome, os pontos (por tipo), o saldo e os pedidos. */
  protected resumo(l: LiderNoRanking): string {
    const mes = soOMes(this.ranking().nomeDoMes);
    const tipos = TIPOS_DE_PONTO.filter((t) => l.porTipo[t.id])
      .map((t) => `${t.curto.toLocaleLowerCase('pt-BR')} ${numero(l.porTipo[t.id])}`)
      .join(', ');
    const deOnde = this.comEmpresa() ? `, ${l.empresa ?? 'sem empresa'}` : '';
    const quem =
      l.posicao === null ? `${l.nome}${deOnde}` : `${this.posicaoEmTexto(l)}, ${l.nome}${deOnde}`;
    const oculto = this.oculto(l) ? ' (nome oculto para os outros líderes)' : '';
    const pontos =
      l.posicao === null
        ? `sem pontos em ${mes}`
        : `${plural(l.pontos, 'ponto', 'pontos')} em ${mes}${tipos ? ` (${tipos})` : ''}`;
    return `${quem}${oculto}: ${pontos}. ${capitalizar(this.saldoEmTexto(l).toLocaleLowerCase('pt-BR'))}.`;
  }
}
