import { Component, computed, DestroyRef, DOCUMENT, inject, input, linkedSignal, resource, signal } from '@angular/core';

import { salvarBlob } from '../../compartilhado/download';
import { numero } from '../../compartilhado/formatos';
import { primeiroNome } from '../rh-api';
import { CalendarioDoRitmo } from './calendario-do-ritmo';
import { DadosDaAba } from './dados-da-aba';
import { empresaDoLider } from './origens-dos-lideres';
import { categoriaDoConteudo, EvolucaoDoLider } from './dados-exemplo';
import { BLOCOS_DO_DIA, DIAS_DA_SEMANA } from './dados-lider';
import { GraficoPeriodos } from './grafico-periodos';
import { Granularidade, periodos, tempo, textoDaVariacao, textoDoPico } from './historico-do-lider';
import { IconeDev } from './icone-dev';
import { ImpressaoDoRelatorio } from './impressao-do-relatorio';
import { AbreMenuDoPdf, MenuDoPdf } from './menu-do-pdf';
import { PdfDoRelatorio } from './pdf-do-relatorio';
import { planilhaDoRitmo } from './planilha-do-ritmo';
import {
  COMO_LER_O_RITMO,
  ContextoDoRitmo,
  corDoHorario,
  diasComOlhadas,
  GRANULARIDADES,
  historicoInteiro,
  intervalo,
  montarRitmo,
  nomeDaPlanilhaDoRitmo,
  noPeriodo,
  RitmoDoLider,
} from './ritmo-do-lider';
import { impressoDoRitmo } from './ritmo-impresso';

/** Os horários na tabela: "0–6h", "12–14h" (cabem 7 colunas no celular). */
const BLOCOS = BLOCOS_DO_DIA.map((b) => b.replace('h–', '–'));
const DIAS = DIAS_DA_SEMANA.map((d) => d.slice(0, 3));

/**
 * A aba Ritmo do painel do líder: quanto e quando ele estuda, por semana, mês, semestre ou ano. Em cima,
 * o relatório (o PDF do período na tela e a planilha com o histórico inteiro) e o jeito de ver; depois o
 * período escolhido (as setas andam de um em um; tocar numa coluna do gráfico também escolhe), com o
 * tempo assistido, a comparação com o período anterior e com a mediana da empresa e os números; o dia a
 * dia num calendário (no semestre e no ano, tocar num mês abre o mês); os horários; o que assistiu; a
 * constância. O histórico (até 3 anos) chega quando a aba abre.
 */
@Component({
  selector: 'app-lider-ritmo-rh',
  imports: [AbreMenuDoPdf, CalendarioDoRitmo, GraficoPeriodos, IconeDev, MenuDoPdf],
  styleUrl: './lider-ritmo.css',
  template: `
    @let e = evolucao();
    @if (e.contaHa === null) {
      <p class="mt-5 rounded-[20px] bg-white px-4 py-4 text-[15px] leading-snug text-abeto-2 ring-1 ring-linha/70">
        Quando {{ primeiro() }} criar o acesso, aparecem aqui o tempo de estudo por semana, mês, semestre e ano, o dia a dia e os horários.
      </p>
    } @else {
      <!-- O relatório: o PDF do período na tela (imprimir, abrir, baixar) e a planilha com o histórico inteiro. -->
      <section class="mt-5 rounded-[20px] bg-white p-4 ring-1 ring-linha/70 lg:flex lg:items-center lg:gap-5 lg:px-5" aria-labelledby="ritmo-relatorio">
        <div class="min-w-0 lg:flex-1">
          <h3 id="ritmo-relatorio" class="text-[15.5px] leading-snug font-bold">Ritmo de estudo de {{ primeiro() }}</h3>
          <p class="mt-0.5 text-[13.5px] leading-snug text-abeto-2">O PDF traz o período na tela; o Excel, o histórico inteiro, dia a dia.</p>
        </div>
        <div class="mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 lg:mt-0 lg:flex lg:shrink-0">
          <button type="button" class="botao-arquivo lg:min-w-28" [disabled]="!ritmo()" [appAbreMenuDoPdf]="menuDoRitmo">
            @switch (pdf.estado()) {
              @case ('gerando') {
                <span class="girando" aria-hidden="true"></span>
                Gerando…
              }
              @case ('baixado') {
                <app-icone-dev nome="check" [tamanho]="18" [traco]="2.6" />
                Baixado
              }
              @default {
                <app-icone-dev nome="documento" [tamanho]="18" />
                PDF
                <app-icone-dev nome="baixo" [tamanho]="16" [traco]="2.4" />
              }
            }
          </button>
          <app-menu-do-pdf #menuDoRitmo [rotulo]="'PDF do ritmo de estudo de ' + primeiro()" (abriu)="pdf.preparar()" (escolheu)="pdf.escolher($event)" />
          <button type="button" class="botao-arquivo" [disabled]="!ritmo()" (click)="baixarPlanilha()">
            @if (baixou()) {
              <app-icone-dev nome="check" [tamanho]="18" [traco]="2.6" />
              Baixado
            } @else {
              <app-icone-dev nome="planilha" [tamanho]="18" />
              Baixar Excel
            }
          </button>
        </div>
      </section>
      <p class="sr-only" aria-live="polite">{{ anuncio() }}</p>

      <!-- Ver por semana, mês, semestre ou ano (trocar mantém a mesma época: novembro vira o 2º semestre). -->
      <div class="seletor mt-5 lg:max-w-md" role="group" aria-label="Ver o ritmo por">
        @for (g of granularidades; track g.id) {
          <button type="button" [attr.aria-pressed]="granularidade() === g.id" (click)="granularidade.set(g.id)">{{ g.nome }}</button>
        }
      </div>

      @if (historico.error()) {
        <div class="cartao mt-3 text-center">
          <p class="text-[15px] leading-snug">Não deu para carregar o histórico de {{ primeiro() }}. Confira a conexão e tente de novo.</p>
          <button type="button" class="botao-arquivo mx-auto mt-3 px-5" (click)="historico.reload()">Tentar de novo</button>
        </div>
      } @else if (ritmo(); as r) {
        @let n = r.numeros;
        <!-- O período: o nome com as setas, o tempo assistido, a comparação e o gráfico. -->
        <section class="cartao mt-3" aria-labelledby="ritmo-periodo">
          <div class="flex items-center gap-1">
            <button type="button" class="seta" [disabled]="r.indice === 0" (click)="passar(-1)" [attr.aria-label]="'Período anterior a ' + r.periodo.nome">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            <div class="min-w-0 flex-1 text-center" aria-live="polite">
              <h3 id="ritmo-periodo" class="display text-[19px] leading-tight font-bold lg:text-[21px]">{{ r.periodo.nome }}</h3>
              <p class="mt-0.5 text-[13px] leading-snug text-abeto-2">{{ subtitulo() }}</p>
            </div>
            <button type="button" class="seta" [disabled]="r.indice === r.total - 1" (click)="passar(1)" [attr.aria-label]="'Período depois de ' + r.periodo.nome">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          </div>

          <div class="mt-4 text-center">
            <p class="display text-[44px] leading-none font-bold tabular-nums lg:text-[52px]">{{ tempo(n.minutos) }}</p>
            <p class="mt-1.5 text-[13.5px] text-abeto-2">de vídeo assistido{{ r.periodo.atual ? ' até hoje' : '' }}</p>
            <p class="comparacao mt-3" [attr.data-tom]="comparacao().tom">
              @if (comparacao().variacao; as v) {
                <strong>{{ v }}</strong>
              }
              {{ comparacao().texto }}
            </p>
          </div>

          <app-grafico-periodos
            class="mt-5 block"
            [periodos]="r.serie"
            [escolhida]="r.naSerie"
            [formatar]="tempo"
            [descricao]="'Tempo assistido, ' + nomeDaSerie().toLocaleLowerCase('pt-BR') + '. Escolha uma coluna para ver o período.'"
            [altura]="largo() ? 168 : 150"
            (escolher)="escolherNaSerie(r, $event)"
          />

          @if (r.empresaNoPeriodo; as x) {
            <p class="empresa mt-4" [attr.data-tom]="x.tom">
              <strong>{{ x.texto }}</strong>
              <span>A mediana foi {{ tempo(x.mediana) }}{{ r.periodo.atual ? ' até hoje' : '' }}, entre {{ numero(x.lideres) }} líderes com acesso no período.</span>
            </p>
          }
        </section>

        <!-- Os números do período. -->
        <dl class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div class="numero">
            <dt>Dias com acesso</dt>
            <dd class="valor">
              {{ numero(n.diasComAcesso) }} <span>de {{ numero(n.dias) }}</span>
            </dd>
            <dd class="detalhe">{{ n.diasComVideo ? 'assistiu em ' + numero(n.diasComVideo) : 'em nenhum assistiu' }}</dd>
          </div>
          @if (r.granularidade === 'semana') {
            <div class="numero">
              <dt>Semanas seguidas</dt>
              <dd class="valor">{{ numero(r.constancia.semanas) }}</dd>
              <dd class="detalhe">recorde: {{ numero(r.constancia.maiorDeSemanas) }}</dd>
            </div>
          } @else {
            <div class="numero">
              <dt>Semanas com vídeo</dt>
              <dd class="valor">
                {{ numero(n.semanasComVideo) }} <span>de {{ numero(n.semanas) }}</span>
              </dd>
              <dd class="detalhe">de segunda a domingo</dd>
            </div>
          }
          <div class="numero">
            <dt>Média</dt>
            <dd class="valor">{{ tempo(n.media.minutos) }}</dd>
            <dd class="detalhe">por {{ n.media.por }}</dd>
          </div>
          <div class="numero">
            <dt>Visitas</dt>
            <dd class="valor">{{ numero(n.visitas) }}</dd>
            <dd class="detalhe">{{ textoDasVisitas() }}</dd>
          </div>
          <div class="numero">
            <dt>No celular</dt>
            <dd class="valor">{{ n.celular === null ? '—' : porcento(n.celular) }}</dd>
            <dd class="detalhe">{{ n.celular === null ? 'nada assistido' : porcento(1 - n.celular) + ' no computador' }}</dd>
          </div>
          <div class="numero">
            <dt>Conteúdos concluídos</dt>
            <dd class="valor">{{ numero(n.concluidos.length) }}</dd>
            <dd class="detalhe">no período</dd>
          </div>
        </dl>
        @if (n.concluidos.length) {
          <p class="mt-2 rounded-[16px] bg-white px-4 py-3 text-[13.5px] leading-snug ring-1 ring-linha/70">
            <app-icone-dev class="mr-1 inline-block align-[-3px] text-[#17714A]" nome="conquista" [tamanho]="16" [traco]="2.2" />
            Concluiu {{ juntar(n.concluidos.map(nomeEntreAspas)) }}.
          </p>
        }

        <!-- O dia a dia: a semana, a folhinha do mês ou os meses do semestre e do ano. -->
        <section class="mt-6" aria-labelledby="ritmo-dias">
          <h3 id="ritmo-dias" class="secao-titulo">Dia a dia</h3>
          <div class="cartao mt-3">
            <app-calendario-do-ritmo [ritmo]="r" (abrirMes)="abrirMes($event)" />
            @if (r.mesDeMaisTempo; as m) {
              <p class="mt-3 text-[13.5px] leading-snug text-abeto-2">
                Mês de mais tempo: <strong class="text-abeto">{{ m.nome }}</strong>, com {{ tempo(m.minutos) }}. Escolha um mês para ver os dias.
              </p>
            }
          </div>
        </section>

        <!-- Os horários: dia da semana por faixa do dia. -->
        <section class="mt-6" aria-labelledby="ritmo-horarios">
          <h3 id="ritmo-horarios" class="secao-titulo">Quando {{ primeiro() }} assiste</h3>
          <div class="cartao mt-3">
            @if (r.horarios.pico; as pico) {
              <p class="text-[14.5px] leading-snug">
                Mais tempo <strong>{{ textoDoPico(pico) }}</strong>{{ n.celular === null ? '' : n.celular >= 0.5 ? ', mais no celular' : ', mais no computador' }}.
              </p>
              <!-- No computador, o mapa de calor não estica: as casas ficam do tamanho de uma casa. -->
              <div class="mt-3 max-w-xl overflow-x-auto">
                <table class="calor">
                  <caption class="sr-only">
                    Minutos de vídeo por dia da semana e faixa de horário, {{ noPeriodo(r.periodo, r.granularidade) }}
                  </caption>
                  <thead>
                    <tr>
                      <td></td>
                      @for (b of blocos; track b) {
                        <th scope="col">{{ b }}</th>
                      }
                    </tr>
                  </thead>
                  <tbody>
                    @for (d of dias; track d; let i = $index) {
                      <tr>
                        <th scope="row">{{ d }}</th>
                        @for (m of r.horarios.minutos[i]; track $index; let j = $index) {
                          <td [style.background]="corDoHorario(m, r.horarios.maximo)" [attr.title]="diasPorExtenso[i] + ', ' + blocosPorExtenso[j] + ': ' + (m > 0 ? tempo(m) : 'nada')">
                            <span class="sr-only">{{ m > 0 ? tempo(m) : 'nada' }}</span>
                          </td>
                        }
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <p class="legenda-calor">
                Menos
                @for (x of [0, 0.25, 0.5, 0.75, 1]; track x) {
                  <i [style.background]="corDoHorario(x * r.horarios.maximo, r.horarios.maximo)" aria-hidden="true"></i>
                }
                Mais · horário de Brasília
              </p>
            } @else {
              <p class="text-[14.5px] leading-snug text-abeto-2">Nenhum vídeo neste período.</p>
            }
          </div>
        </section>

        <!-- O que assistiu no período, do conteúdo de mais tempo para o de menos. -->
        <section class="mt-6" aria-labelledby="ritmo-conteudos">
          <h3 id="ritmo-conteudos" class="secao-titulo">O que assistiu</h3>
          @if (r.conteudos.length) {
            <ul class="mt-3 divide-y divide-linha/70 rounded-[20px] bg-white px-4 ring-1 ring-linha/70 lg:px-5">
              @for (t of conteudosNaTela(); track t.id) {
                <li class="py-3">
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <p class="categoria">{{ t.categoria }}</p>
                      <p class="text-[15px] leading-snug font-semibold">{{ t.nome }}</p>
                    </div>
                    <p class="shrink-0 text-[15px] font-bold tabular-nums">{{ tempo(t.minutos) }}</p>
                  </div>
                  <div class="mt-2 flex items-center gap-2">
                    <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-nevoa" aria-hidden="true">
                      <span class="block h-full rounded-full bg-abeto" [style.width.%]="(t.minutos / r.conteudos[0].minutos) * 100"></span>
                    </div>
                    <span class="w-10 text-right text-[12.5px] text-abeto-2 tabular-nums">{{ porcento(t.parte) }}</span>
                  </div>
                </li>
              }
            </ul>
            @if (r.conteudos.length > 5) {
              <button type="button" class="botao-arquivo mt-2 w-full" [attr.aria-expanded]="todosOsConteudos()" (click)="todosOsConteudos.set(!todosOsConteudos())">
                {{ todosOsConteudos() ? 'Mostrar só os 5 de mais tempo' : 'Ver os ' + numero(r.conteudos.length) + ' conteúdos' }}
              </button>
            }
          } @else {
            <p class="mt-3 rounded-[20px] bg-white px-4 py-4 text-[14.5px] leading-snug text-abeto-2 ring-1 ring-linha/70">Nenhum conteúdo assistido neste período.</p>
          }
        </section>

        <!-- A constância e a tendência: o histórico inteiro, não só o período. -->
        <section class="mt-6" aria-labelledby="ritmo-constancia">
          <h3 id="ritmo-constancia" class="secao-titulo">Constância</h3>
          <div class="cartao mt-3">
            <dl class="grid grid-cols-2 gap-3">
              <div>
                <dt class="text-[13px] text-abeto-2">Semanas seguidas assistindo</dt>
                <dd class="display mt-0.5 text-[26px] leading-tight font-bold tabular-nums">{{ numero(r.constancia.semanas) }}</dd>
              </div>
              <div>
                <dt class="text-[13px] text-abeto-2">Recorde de semanas seguidas</dt>
                <dd class="display mt-0.5 text-[26px] leading-tight font-bold tabular-nums">{{ numero(r.constancia.maiorDeSemanas) }}</dd>
              </div>
            </dl>
            @if (r.tendencia; as t) {
              <p class="mt-3 border-t border-linha/70 pt-3 text-[14px] leading-snug">
                Nos últimos 3 meses, <strong>{{ tempo(t.recente) }} por mês</strong>, contra {{ tempo(t.noAno) }} por mês no último ano
                @if (t.variacao !== null) {
                  <span class="tendencia" [attr.data-tom]="t.variacao > 0 ? 'bom' : t.variacao < 0 ? 'ruim' : 'neutro'">{{ textoDaVariacao(t.variacao) }}</span>
                }
              </p>
            } @else {
              <p class="mt-3 border-t border-linha/70 pt-3 text-[13.5px] leading-snug text-abeto-2">A tendência do último ano aparece quando o acesso completa 6 meses.</p>
            }
            @if (r.cortado) {
              <p class="mt-2 text-[13px] leading-snug text-abeto-2">O histórico aqui cobre os últimos 3 anos.</p>
            }
          </div>
        </section>

        <details class="como-ler mt-6">
          <summary>Como ler estes números</summary>
          <ul>
            @for (t of comoLer; track t) {
              <li>{{ t }}</li>
            }
          </ul>
        </details>
      } @else {
        <!-- Carregando o histórico. -->
        <div class="mt-3 space-y-3" aria-busy="true" aria-label="Carregando o histórico">
          <div class="esqueleto h-[300px]"></div>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
            @for (x of [1, 2, 3, 4, 5, 6]; track x) {
              <div class="esqueleto h-[88px]"></div>
            }
          </div>
        </div>
      }
    }
  `,
})
export class LiderRitmoRh {
  readonly evolucao = input.required<EvolucaoDoLider>();
  /** Computador: o gráfico ganha altura. */
  readonly largo = input(false);

  protected readonly dados = inject(DadosDaAba);
  private readonly impressao = inject(ImpressaoDoRelatorio);
  private readonly documento = inject(DOCUMENT);

  protected readonly granularidades = GRANULARIDADES;
  protected readonly comoLer = COMO_LER_O_RITMO;
  protected readonly blocos = BLOCOS;
  protected readonly dias = DIAS;
  protected readonly diasPorExtenso = DIAS_DA_SEMANA;
  protected readonly blocosPorExtenso = BLOCOS_DO_DIA;
  protected readonly tempo = tempo;
  protected readonly numero = numero;
  protected readonly textoDoPico = textoDoPico;
  protected readonly textoDaVariacao = textoDaVariacao;
  protected readonly corDoHorario = corDoHorario;
  protected readonly noPeriodo = noPeriodo;
  protected readonly nomeEntreAspas = (c: { nome: string }) => `"${c.nome}"`;

  protected readonly primeiro = computed(() => primeiroNome(this.evolucao().lider.nome));

  /** O histórico do líder (até 3 anos): só para quem criou o acesso, guardado por 2 minutos. */
  protected readonly historico = resource({
    params: () => (this.evolucao().contaHa === null ? undefined : this.evolucao().lider.id),
    loader: ({ params }) => this.dados.historicoDe(params),
  });
  private readonly doServidor = computed(() => (this.historico.hasValue() ? this.historico.value() : null));
  private readonly base = computed(() => {
    const h = this.doServidor();
    return h ? diasComOlhadas(h) : null;
  });

  protected readonly granularidade = signal<Granularidade>('mes');
  /** Uma data do período escolhido (null: o período de hoje). Trocar de jeito de ver mantém a mesma época. */
  private readonly ancora = linkedSignal<number, string | null>({ source: () => this.evolucao().lider.id, computation: () => null });

  private readonly contexto = computed<ContextoDoRitmo>(() => ({
    empresa: empresaDoLider(this.evolucao().lider),
    usoDaEmpresa: this.dados.uso(),
    tituloPorId: this.dados.tituloPorId,
    categoriaDe: (t) => categoriaDoConteudo(t, this.dados.categorias()).nome,
  }));

  protected readonly ritmo = computed<RitmoDoLider | null>(() => {
    const h = this.doServidor();
    const base = this.base();
    if (!h || !base) return null;
    return montarRitmo(h, this.evolucao(), this.contexto(), this.granularidade(), this.ancora(), base);
  });

  protected readonly nomeDaSerie = computed(() => GRANULARIDADES.find((g) => g.id === this.granularidade())?.serie ?? '');

  /** "1º a 7 de dezembro de 2026 · até hoje" (e, no primeiro período, desde quando conta). */
  protected readonly subtitulo = computed(() => {
    const r = this.ritmo();
    if (!r) return '';
    const p = r.periodo;
    const partes = [intervalo(p)];
    if (p.atual) partes.push('até hoje');
    if (!p.inteiro) partes.push('desde que criou o acesso');
    return partes.join(' · ');
  });

  /** A comparação com o período anterior: o número em destaque e o texto. */
  protected readonly comparacao = computed<{ variacao: string | null; texto: string; tom: 'bom' | 'ruim' | 'neutro' }>(() => {
    const r = this.ritmo();
    const c = r?.comparacao;
    if (!r || !c) return { variacao: null, texto: 'Primeiro período com o acesso: ainda não dá para comparar.', tom: 'neutro' };
    if (c.variacao === null) {
      return r.numeros.minutos > 0
        ? { variacao: null, texto: `Nada assistido no período anterior (${c.contra.replace('contra ', '')}).`, tom: 'bom' }
        : { variacao: null, texto: 'Nenhum vídeo neste período nem no anterior.', tom: 'ruim' };
    }
    return { variacao: textoDaVariacao(c.variacao), texto: c.contra, tom: c.variacao > 0 ? 'bom' : c.variacao < 0 ? 'ruim' : 'neutro' };
  });

  protected readonly textoDasVisitas = computed(() => {
    const n = this.ritmo()?.numeros;
    if (!n || !n.visitas) return 'nenhuma no período';
    const media = n.visitaMedia === null ? '' : `${tempo(n.visitaMedia)} cada`;
    const sem = n.semVideo ? `${numero(n.semVideo)} sem vídeo` : '';
    return [media, sem].filter(Boolean).join(' · ');
  });

  protected readonly todosOsConteudos = linkedSignal({ source: () => this.ritmo()?.periodo.chave, computation: () => false });
  protected readonly conteudosNaTela = computed(() => {
    const lista = this.ritmo()?.conteudos ?? [];
    return this.todosOsConteudos() ? lista : lista.slice(0, 5);
  });

  /** O PDF do período na tela (imprimir, abrir, baixar). */
  protected readonly pdf = new PdfDoRelatorio<RitmoDoLider>({
    lider: () => this.evolucao().lider.id,
    montar: () => this.ritmo() as RitmoDoLider,
    chave: (r) => JSON.stringify(r),
    imprimir: (r) => this.impressao.imprimir(impressoDoRitmo(r, new Date())),
    gerar: (r) => this.impressao.gerarPdf(impressoDoRitmo(r, new Date()), this.dados.urlDoRelatorioPdf()),
    oQue: () => `o ritmo de estudo de ${this.primeiro()}`,
    avisar: (texto) => this.dados.avisar(texto),
    janela: () => this.documento.defaultView,
  });

  /** A planilha acabou de baixar: o botão confirma por alguns segundos. */
  protected readonly baixou = linkedSignal({ source: () => this.evolucao().lider.id, computation: () => false });
  private relogioDoDownload: ReturnType<typeof setTimeout> | undefined;

  protected readonly anuncio = computed(() => {
    const p = this.primeiro();
    const estado = this.pdf.estado();
    if (estado === 'gerando') return `Gerando o PDF do ritmo de estudo de ${p}…`;
    if (estado === 'baixado') return `Ritmo de estudo de ${p} baixado em PDF.`;
    return this.baixou() ? `Ritmo de estudo de ${p} baixado em Excel.` : '';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.pdf.parar();
      clearTimeout(this.relogioDoDownload);
    });
  }

  protected porcento(parte: number): string {
    return `${Math.round(parte * 100)}%`;
  }

  /** "a", "a e b", "a, b e c". */
  protected juntar(itens: string[]): string {
    return itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}` : (itens[0] ?? '');
  }

  /** As setas: o período anterior ou o seguinte (o último é o de hoje). */
  protected passar(passo: -1 | 1): void {
    const base = this.base();
    const r = this.ritmo();
    if (!base || !r) return;
    const lista = periodos(base.dias, this.granularidade());
    const destino = lista[r.indice + passo];
    if (destino) this.ancora.set(destino.atual ? null : destino.fim);
  }

  protected escolherNaSerie(r: RitmoDoLider, i: number): void {
    const p = r.serie[i];
    if (p) this.ancora.set(p.atual ? null : p.fim);
  }

  /** Tocou num mês do semestre ou do ano: o mês inteiro, com a folhinha. */
  protected abrirMes(chave: string): void {
    const hoje = this.ritmo()?.hoje ?? '';
    const ultimo = new Date(Date.UTC(Number(chave.slice(0, 4)), Number(chave.slice(5, 7)), 0)).toISOString().slice(0, 10);
    this.granularidade.set('mes');
    this.ancora.set(hoje.startsWith(chave) ? null : ultimo);
  }

  protected baixarPlanilha(): void {
    const h = this.doServidor();
    const base = this.base();
    const r = this.ritmo();
    if (!h || !base || !r) return;
    salvarBlob(planilhaDoRitmo(r, historicoInteiro(h, this.contexto(), base)), nomeDaPlanilhaDoRitmo(r));
    clearTimeout(this.relogioDoDownload);
    this.baixou.set(true);
    this.relogioDoDownload = setTimeout(() => this.baixou.set(false), 4000);
  }
}
