import { IMAGE_LOADER, NgOptimizedImage } from '@angular/common';
import { afterNextRender, Component, computed, DOCUMENT, effect, ElementRef, inject, input, output, untracked, viewChild } from '@angular/core';

import { titulo as tituloPorId } from '../../portal/catalogo';
import { carregarImagem } from '../../portal/imagens';
import { primeiroNome } from '../rh-api';
import { AbaDoLider, DadosDaAba } from './dados-da-aba';
import { conquistaRecente, EvolucaoDoLider } from './dados-exemplo';
import { BLOCOS_DO_DIA, DIAS_DA_SEMANA, RISCOS } from './dados-lider';
import { GraficoSemanas } from './grafico-semanas';
import { IconeDev } from './icone-dev';
import { LiderCompetenciasRh } from './lider-competencias-rh';
import { LiderConquistasRh } from './lider-conquistas-rh';
import { LiderPdiRh } from './lider-pdi-rh';
import { Indicacao, TipoDeMensagem } from './mensagens-portal';
import { fraseDaSituacao, haQuanto, horas, iniciais, porcentagem, SITUACOES, variacao } from './situacoes';

const ABAS: { id: AbaDoLider; nome: string }[] = [
  { id: 'uso', nome: 'Uso' },
  { id: 'pdi', nome: 'PDI' },
  { id: 'competencias', nome: 'Competências' },
  { id: 'conquistas', nome: 'Conquistas' },
];

const ICONE_DA_ACAO: Record<TipoDeMensagem, string> = {
  lembrar: 'sino',
  reconhecer: 'conquista',
  convidar: 'convite',
  indicar: 'indicar',
  prazo: 'prazo',
  mentoria: 'mentoria',
  pauta: 'pauta',
};

/**
 * O desenvolvimento de um líder no Portal do Líder: um painel que sobe do rodapé no celular e entra
 * pela direita no computador (as setas passam de líder). Em cima, a situação e as ações (lembrar,
 * parabenizar, convidar, indicar, a pauta do 1:1 e o PDF); embaixo, quatro abas: o uso do portal, o
 * PDI, as competências e as conquistas. Do diagnóstico, só se refez (o resultado fica com o líder).
 */
@Component({
  selector: 'app-lider-portal-rh',
  imports: [GraficoSemanas, IconeDev, LiderCompetenciasRh, LiderConquistasRh, LiderPdiRh, NgOptimizedImage],
  providers: [{ provide: IMAGE_LOADER, useValue: carregarImagem }],
  host: { '(document:keydown)': 'tecla($event)' },
  styleUrls: ['../acompanhar.css', './folha.css'],
  template: `
    @let e = evolucao();
    @let s = situacao();
    <dialog #folha class="folha" [attr.aria-labelledby]="'portal-titulo-' + e.lider.id" (close)="fechar.emit()" (click)="cliqueFora($event)">
      <div class="flex max-h-[inherit] flex-col lg:h-full">
        <div class="flex items-center justify-between gap-2 px-4 pt-3 lg:px-6 lg:pt-5">
          <span class="mx-auto block h-1.5 w-10 rounded-full bg-linha lg:hidden" aria-hidden="true"></span>
          <div class="hidden items-center gap-1 lg:flex">
            <button type="button" class="grid size-10 place-items-center rounded-full text-abeto-2 hover:bg-white hover:text-abeto disabled:opacity-30" [disabled]="!temAnterior()" (click)="anterior.emit()" aria-label="Líder anterior" title="Líder anterior (←)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            <button type="button" class="grid size-10 place-items-center rounded-full text-abeto-2 hover:bg-white hover:text-abeto disabled:opacity-30" [disabled]="!temProximo()" (click)="proximo.emit()" aria-label="Próximo líder" title="Próximo líder (→)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
            <span class="ml-1 text-[13px] text-abeto-2 tabular-nums">{{ posicao() }}</span>
          </div>
          <button type="button" class="folha-fechar absolute top-2 right-2 lg:static" (click)="folha.close()" aria-label="Fechar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" /></svg>
          </button>
        </div>

        <div #rolagem class="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(24px,env(safe-area-inset-bottom))] lg:px-7">
          <!-- Quem é, como está no portal e o que fazer. -->
          <header class="pt-3 lg:pt-4">
            <div class="flex items-center gap-4">
              <span class="display grid size-14 shrink-0 place-items-center rounded-2xl text-[20px] font-bold" [style.background]="s.fundo" [style.color]="s.texto" aria-hidden="true">{{ iniciais(e.lider.nome) }}</span>
              <div class="min-w-0">
                <h2 [id]="'portal-titulo-' + e.lider.id" class="display text-[26px] leading-[1.05] font-bold break-words">{{ e.lider.nome }}</h2>
                <p class="mt-1 text-[14px] text-abeto-2">{{ e.lider.cargo ?? 'Sem cargo' }}</p>
              </div>
            </div>

            <div class="mt-5 rounded-[20px] bg-white p-4 ring-1 ring-linha/70">
              <div class="flex flex-wrap items-center gap-2">
                <p class="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13.5px] font-bold" [style.background]="s.fundo" [style.color]="s.texto">
                  <i class="block size-2 rounded-full" [style.background]="s.cor" aria-hidden="true"></i>
                  {{ s.rotulo }}
                </p>
                @if (risco(); as r) {
                  @if (r.nivel !== 'baixo') {
                    <p class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13.5px] font-bold" [style.background]="riscos[r.nivel].fundo" [style.color]="riscos[r.nivel].texto">
                      <app-icone-dev nome="risco" [tamanho]="14" [traco]="2.4" /> {{ r.nivel === 'alto' ? 'Pode parar' : 'Risco médio de parar' }}
                    </p>
                  }
                }
              </div>
              <p class="mt-3 text-[15px] leading-snug">{{ frase() }}</p>
              @if (risco(); as r) {
                @if (r.nivel !== 'baixo' && r.motivos.length) {
                  <ul class="mt-2 space-y-1 text-[13.5px] leading-snug text-abeto-2">
                    @for (m of r.motivos.slice(0, 3); track m) {
                      <li class="flex gap-2"><span aria-hidden="true">·</span>{{ m }}</li>
                    }
                  </ul>
                }
              }
              @if (conquista(); as c) {
                <p class="mt-2 flex items-center gap-1.5 text-[14px] font-semibold text-[#17714A]">
                  <app-icone-dev nome="conquista" [tamanho]="16" [traco]="2.2" />
                  Concluiu "{{ c.titulo.nome }}" {{ haQuanto(c.concluidaHa) }}
                </p>
              }

              <button type="button" class="botao-primario mt-4 min-h-12 w-full text-[15.5px]" (click)="acao.emit(principal().tipo)">{{ principal().rotulo }}</button>
              <div class="mt-2 grid grid-cols-3 gap-2">
                @for (a of secundarias(); track a.tipo) {
                  <button type="button" class="acao-rapida" (click)="acao.emit(a.tipo)">
                    <app-icone-dev [nome]="iconeDa(a.tipo)" [tamanho]="19" />
                    {{ a.rotulo }}
                  </button>
                }
                <button type="button" class="acao-rapida" (click)="dados.abrirPauta(e.lider.id)">
                  <app-icone-dev nome="pauta" [tamanho]="19" />
                  Pauta do 1:1
                </button>
                <button type="button" class="acao-rapida" (click)="imprimir.emit()">
                  <app-icone-dev nome="documento" [tamanho]="19" />
                  Resumo PDF
                </button>
              </div>
            </div>
          </header>

          <!-- As abas do painel: o uso, o PDI, as competências e as conquistas. -->
          <div class="abas-lider" role="tablist" aria-label="Sobre o líder" (keydown)="teclaNasAbas($event)">
            @for (a of abas; track a.id) {
              <button
                type="button"
                role="tab"
                class="aba-lider"
                [id]="'aba-lider-' + a.id"
                [attr.aria-selected]="aba() === a.id"
                [attr.aria-controls]="'painel-lider-' + a.id"
                [attr.tabindex]="aba() === a.id ? 0 : -1"
                (click)="trocarAba(a.id)"
              >
                {{ a.nome }}
              </button>
            }
          </div>

          <div role="tabpanel" [id]="'painel-lider-' + aba()" [attr.aria-labelledby]="'aba-lider-' + aba()">
            @if (completo(); as l) {
              @switch (aba()) {
                @case ('pdi') {
                  <app-lider-pdi-rh [lider]="l" />
                }
                @case ('competencias') {
                  <app-lider-competencias-rh [lider]="l" />
                }
                @case ('conquistas') {
                  <app-lider-conquistas-rh [lider]="l" />
                }
                @default {
                  @if (e.contaHa === null) {
                    <p class="mt-5 rounded-[20px] bg-white px-4 py-4 text-[15px] leading-snug text-abeto-2 ring-1 ring-linha/70">
                      Quando {{ primeiro() }} criar o acesso, aparecem aqui as trilhas, as horas no portal e o andamento do plano indicado pelo diagnóstico.
                    </p>
                  } @else {
                    <!-- Os números do mês. -->
                    <section class="mt-5" aria-labelledby="portal-numeros">
                      <h3 id="portal-numeros" class="secao-titulo">Nos últimos 30 dias</h3>
                      <dl class="mt-3 grid grid-cols-2 gap-2">
                        <div class="rounded-[18px] bg-white px-4 py-3 ring-1 ring-linha/70">
                          <dt class="text-[13px] text-abeto-2">Horas assistidas</dt>
                          <dd class="mt-0.5 text-[24px] leading-tight font-bold">{{ horas(e.minutosMes) }}</dd>
                          @if (variacaoMes(); as v) {
                            <dd class="text-[12.5px] font-semibold" [class]="v.subiu ? 'text-[#17714A]' : 'text-[#A52B40]'">{{ v.texto }}</dd>
                          }
                        </div>
                        <div class="rounded-[18px] bg-white px-4 py-3 ring-1 ring-linha/70">
                          <dt class="text-[13px] text-abeto-2">Dias no portal</dt>
                          <dd class="mt-0.5 text-[24px] leading-tight font-bold">{{ e.diasAtivos }} <span class="text-[15px] font-semibold text-abeto-2">de 30</span></dd>
                        </div>
                        <div class="rounded-[18px] bg-white px-4 py-3 ring-1 ring-linha/70">
                          <dt class="text-[13px] text-abeto-2">Semanas seguidas</dt>
                          <dd class="mt-0.5 text-[24px] leading-tight font-bold">{{ e.sequencia }}</dd>
                        </div>
                        <div class="rounded-[18px] bg-white px-4 py-3 ring-1 ring-linha/70">
                          <dt class="text-[13px] text-abeto-2">Trilhas concluídas</dt>
                          <dd class="mt-0.5 text-[24px] leading-tight font-bold">{{ concluidas().length }}</dd>
                          @if (concluidas().length) {
                            <dd class="text-[12.5px] text-abeto-2">{{ concluidas().length === 1 ? '1 certificado' : concluidas().length + ' certificados' }}</dd>
                          }
                        </div>
                      </dl>
                      @if (horario(); as h) {
                        <p class="mt-2 flex items-start gap-2 rounded-[16px] bg-white px-4 py-3 text-[14px] leading-snug ring-1 ring-linha/70">
                          <app-icone-dev class="mt-0.5 text-abeto-2" [nome]="h.celular >= 0.5 ? 'celular' : 'computador'" [tamanho]="17" />
                          <span>Costuma estudar {{ h.texto }}, {{ h.celular >= 0.5 ? 'mais no celular' : 'mais no computador' }}.</span>
                        </p>
                      }
                    </section>

                    <!-- O plano personalizado: só a conta (os títulos entregariam o resultado). -->
                    <section class="mt-6" aria-labelledby="portal-plano">
                      <h3 id="portal-plano" class="secao-titulo">Plano indicado pelo diagnóstico</h3>
                      <div class="mt-3 rounded-[20px] bg-white p-4 ring-1 ring-linha/70">
                        <div class="flex items-baseline justify-between gap-3">
                          <p class="text-[15px]"><strong class="text-[22px]">{{ e.plano.feitos }}</strong> de {{ e.plano.total }} conteúdos feitos</p>
                          <p class="text-[17px] font-bold">{{ porcentagem(e.plano.feitos / e.plano.total) }}</p>
                        </div>
                        <div class="mt-2 h-2 overflow-hidden rounded-full bg-nevoa" role="progressbar" [attr.aria-valuenow]="Math.round((e.plano.feitos / e.plano.total) * 100)" aria-valuemin="0" aria-valuemax="100" aria-label="Plano indicado pelo diagnóstico">
                          <span class="block h-full rounded-full bg-acao transition-[width] duration-700" [style.width.%]="(e.plano.feitos / e.plano.total) * 100"></span>
                        </div>
                        <p class="mt-3 flex items-start gap-2 text-[13px] leading-snug text-abeto-2">
                          <app-icone-dev class="mt-0.5" nome="cadeado" [tamanho]="15" />
                          O plano sai do diagnóstico de {{ primeiro() }}: quais conteúdos estão nele fica só com o líder.
                        </p>
                      </div>
                    </section>

                    <!-- As últimas 12 semanas. -->
                    <section class="mt-6" aria-labelledby="portal-atividade">
                      <h3 id="portal-atividade" class="secao-titulo">Atividade por semana</h3>
                      <div class="mt-3 rounded-[20px] bg-white px-4 pt-6 pb-3 ring-1 ring-linha/70">
                        <app-grafico-semanas [valores]="e.semanas" [formatar]="horas" [altura]="96" [cor]="s.cor" descricao="Tempo assistido por semana, nas últimas 12 semanas" />
                      </div>
                    </section>

                    <!-- Trilhas em andamento e concluídas. -->
                    <section class="mt-6" aria-labelledby="portal-trilhas">
                      <h3 id="portal-trilhas" class="secao-titulo">Trilhas</h3>
                      <ul class="mt-3 divide-y divide-linha/70 rounded-[20px] bg-white px-4 ring-1 ring-linha/70">
                        @for (t of emAndamento(); track t.titulo.id) {
                          <li class="flex gap-3 py-3.5">
                            <img [ngSrc]="t.titulo.foto + '?ar=16:9'" width="88" height="50" alt="" class="mt-0.5 block shrink-0 rounded-lg bg-abeto/10 object-cover" />
                            <div class="min-w-0 flex-1">
                              <p class="text-[15px] leading-snug font-semibold">{{ t.titulo.nome }}</p>
                              <p class="mt-0.5 text-[13px] text-abeto-2">{{ t.aula }} · última aula {{ haQuanto(t.ultimaHa) }}</p>
                              <div class="mt-2 flex items-center gap-2">
                                <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-nevoa" aria-hidden="true">
                                  <span class="block h-full rounded-full bg-acao" [style.width.%]="t.progresso * 100"></span>
                                </div>
                                <span class="text-[13px] font-semibold tabular-nums">{{ porcentagem(t.progresso) }}</span>
                              </div>
                            </div>
                          </li>
                        }
                        @for (t of concluidas(); track t.titulo.id) {
                          <li class="flex items-center gap-3 py-3.5">
                            <img [ngSrc]="t.titulo.foto + '?ar=16:9'" width="88" height="50" alt="" class="block shrink-0 rounded-lg bg-abeto/10 object-cover" />
                            <div class="min-w-0 flex-1">
                              <p class="text-[15px] leading-snug font-semibold">{{ t.titulo.nome }}</p>
                              <p class="mt-0.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#17714A]">
                                <app-icone-dev nome="check" [tamanho]="14" [traco]="2.6" />
                                Concluída {{ haQuanto(t.concluidaHa) }} · certificado
                              </p>
                            </div>
                          </li>
                        }
                      </ul>
                    </section>

                    @if (e.palestras.length) {
                      <section class="mt-6" aria-labelledby="portal-palestras">
                        <h3 id="portal-palestras" class="secao-titulo">Palestras assistidas</h3>
                        <ul class="mt-3 divide-y divide-linha/70 rounded-[20px] bg-white px-4 ring-1 ring-linha/70">
                          @for (p of e.palestras; track p.titulo.id) {
                            <li class="flex min-h-13 items-center justify-between gap-3 py-2.5">
                              <span class="text-[15px] leading-snug">{{ p.titulo.nome }}</span>
                              <span class="shrink-0 text-[13px] text-abeto-2">{{ haQuanto(p.ha) }}</span>
                            </li>
                          }
                        </ul>
                      </section>
                    }
                  }

                  <!-- O que o gestor indicou (de exemplo: fica neste aparelho). -->
                  @if (indicadas().length) {
                    <section class="mt-6" aria-labelledby="portal-indicadas">
                      <h3 id="portal-indicadas" class="secao-titulo">Indicadas por você</h3>
                      <ul class="mt-3 divide-y divide-linha/70 rounded-[20px] bg-white px-4 ring-1 ring-linha/70">
                        @for (i of indicadas(); track i.titulo.id) {
                          <li class="flex min-h-14 items-center gap-3 py-2">
                            <span class="min-w-0 flex-1">
                              <span class="block text-[15px] leading-snug font-semibold">{{ i.titulo.nome }}</span>
                              <span class="block text-[13px] text-abeto-2">Indicada {{ i.quando }} · {{ i.estado }}</span>
                            </span>
                            <button type="button" class="grid size-11 shrink-0 place-items-center rounded-full text-abeto-2 hover:bg-nevoa-2 hover:text-abeto" [attr.aria-label]="'Tirar a indicação de ' + i.titulo.nome" (click)="removerIndicacao.emit(i.titulo.id)">
                              <app-icone-dev nome="fechar" [tamanho]="18" [traco]="2.2" />
                            </button>
                          </li>
                        }
                      </ul>
                    </section>
                  }

                  <!-- O novo diagnóstico: só o fato. A evolução do grupo fica na seção Impacto. -->
                  <section class="mt-6 mb-2" aria-labelledby="portal-rediagnostico">
                    <h3 id="portal-rediagnostico" class="secao-titulo">Novo diagnóstico</h3>
                    <p class="mt-3 flex items-start gap-3 rounded-[20px] bg-white px-4 py-3.5 text-[14px] leading-snug text-abeto-2 ring-1 ring-linha/70">
                      <app-icone-dev class="mt-0.5" nome="cadeado" [tamanho]="17" />
                      @if (e.refezHa !== null) {
                        <span>{{ primeiro() }} refez o diagnóstico {{ haQuanto(e.refezHa) }}. O resultado fica com o líder; a evolução do grupo está na seção Impacto.</span>
                      } @else {
                        <span>{{ primeiro() }} ainda não refez o diagnóstico. O convite para refazer sai alguns meses depois do primeiro, para medir a evolução do grupo.</span>
                      }
                    </p>
                  </section>
                }
              }
            }
          </div>
        </div>
      </div>
    </dialog>
  `,
})
export class LiderPortalRh {
  readonly evolucao = input.required<EvolucaoDoLider>();
  readonly indicacoes = input<Indicacao[]>([]);
  /** "3 de 20": a posição na lista que está na tela. */
  readonly posicao = input('');
  readonly temAnterior = input(false);
  readonly temProximo = input(false);

  readonly fechar = output<void>();
  readonly anterior = output<void>();
  readonly proximo = output<void>();
  readonly acao = output<TipoDeMensagem>();
  readonly imprimir = output<void>();
  readonly removerIndicacao = output<string>();

  protected readonly dados = inject(DadosDaAba);
  private readonly documento = inject(DOCUMENT);
  private readonly folha = viewChild.required<ElementRef<HTMLDialogElement>>('folha');
  private readonly rolagem = viewChild<ElementRef<HTMLElement>>('rolagem');

  protected readonly Math = Math;
  protected readonly horas = horas;
  protected readonly haQuanto = haQuanto;
  protected readonly porcentagem = porcentagem;
  protected readonly iniciais = iniciais;
  protected readonly riscos = RISCOS;
  protected readonly abas = ABAS;

  protected readonly aba = this.dados.abaDoLider;
  protected readonly completo = computed(() => this.dados.todos().find((l) => l.e.lider.id === this.evolucao().lider.id) ?? null);
  protected readonly risco = computed(() => this.completo()?.x.risco ?? null);
  /** "na terça, das 12h às 14h". */
  protected readonly horario = computed(() => {
    const h = this.completo()?.x.horario;
    if (!h) return null;
    const [de, ate] = BLOCOS_DO_DIA[h.bloco].split('–');
    return { celular: h.celular, texto: `${h.dia >= 5 ? 'no' : 'na'} ${DIAS_DA_SEMANA[h.dia].toLocaleLowerCase('pt-BR')}, das ${de} às ${ate}` };
  });

  protected readonly situacao = computed(() => SITUACOES[this.evolucao().situacao]);
  protected readonly frase = computed(() => fraseDaSituacao(this.evolucao()));
  protected readonly primeiro = computed(() => primeiroNome(this.evolucao().lider.nome));
  protected readonly conquista = computed(() => conquistaRecente(this.evolucao()));
  protected readonly variacaoMes = computed(() => variacao(this.evolucao().minutosMes, this.evolucao().minutosMesAnterior));
  protected readonly emAndamento = computed(() => this.evolucao().trilhas.filter((t) => t.concluidaHa === null));
  protected readonly concluidas = computed(() => this.evolucao().trilhas.filter((t) => t.concluidaHa !== null));

  /** A ação que faz mais sentido agora, em destaque; ao lado, a segunda (com a pauta e o PDF). */
  protected readonly principal = computed<{ tipo: TipoDeMensagem; rotulo: string }>(() => {
    const e = this.evolucao();
    if (e.situacao === 'SEM_CONTA') return { tipo: 'convidar', rotulo: 'Convidar para o portal' };
    if (e.situacao === 'PAROU' || e.situacao === 'DESACELEROU' || this.risco()?.nivel === 'alto') return { tipo: 'lembrar', rotulo: `Lembrar ${this.primeiro()}` };
    if (this.conquista()) return { tipo: 'reconhecer', rotulo: `Parabenizar ${this.primeiro()}` };
    return { tipo: 'indicar', rotulo: 'Indicar uma trilha' };
  });
  protected readonly secundarias = computed(() => {
    const todas: { tipo: TipoDeMensagem; rotulo: string }[] = [
      { tipo: 'indicar', rotulo: 'Indicar trilha' },
      { tipo: 'lembrar', rotulo: 'Lembrar' },
      ...(this.conquista() ? [{ tipo: 'reconhecer' as const, rotulo: 'Parabenizar' }] : []),
    ];
    return todas.filter((a) => a.tipo !== this.principal().tipo).slice(0, 1);
  });

  protected readonly indicadas = computed(() => {
    const e = this.evolucao();
    return this.indicacoes()
      .map((i) => ({ i, titulo: tituloPorId(i.tituloId) }))
      .filter((x): x is { i: Indicacao; titulo: NonNullable<typeof x.titulo> } => x.titulo !== null)
      .map(({ i, titulo }) => {
        const trilha = e.trilhas.find((t) => t.titulo.id === titulo.id);
        const estado = trilha ? (trilha.concluidaHa !== null ? 'concluída' : `em andamento, ${porcentagem(trilha.progresso)}`) : 'ainda não começou';
        return { titulo, quando: haQuanto(Math.floor((Date.now() - i.quando) / 86_400_000)), estado };
      });
  });

  constructor() {
    afterNextRender(() => this.folha().nativeElement.showModal());
    // Trocou de líder pelas setas: o painel volta para o topo.
    effect(() => {
      this.evolucao().lider.id;
      untracked(() => this.rolagem()?.nativeElement.scrollTo({ top: 0 }));
    });
  }

  protected iconeDa(tipo: TipoDeMensagem): string {
    return ICONE_DA_ACAO[tipo];
  }

  protected trocarAba(aba: AbaDoLider): void {
    this.aba.set(aba);
  }

  /** As setas andam entre as abas (Início e Fim vão para a primeira e a última). */
  protected teclaNasAbas(evento: KeyboardEvent): void {
    const i = ABAS.findIndex((a) => a.id === this.aba());
    const destino =
      evento.key === 'ArrowRight' ? (i + 1) % ABAS.length : evento.key === 'ArrowLeft' ? (i - 1 + ABAS.length) % ABAS.length : evento.key === 'Home' ? 0 : evento.key === 'End' ? ABAS.length - 1 : null;
    if (destino === null) return;
    evento.preventDefault();
    this.aba.set(ABAS[destino].id);
    this.documento.getElementById(`aba-lider-${ABAS[destino].id}`)?.focus();
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (evento.target === this.folha().nativeElement) this.folha().nativeElement.close();
  }

  /** ← e → passam de líder no computador (fora dos campos, das abas e sem outra folha aberta por cima). */
  protected tecla(evento: KeyboardEvent): void {
    const alvo = evento.target as HTMLElement | null;
    if (alvo?.closest('input, textarea, select, [contenteditable], [role="tablist"]')) return;
    if (this.documento.querySelector('dialog.folha-centro[open]')) return;
    if (evento.key === 'ArrowLeft' && this.temAnterior()) this.anterior.emit();
    if (evento.key === 'ArrowRight' && this.temProximo()) this.proximo.emit();
  }
}
