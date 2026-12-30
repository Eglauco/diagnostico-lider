import { IMAGE_LOADER, NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { numero } from '../../compartilhado/formatos';
import { DIAGNOSTICO_INDIVIDUAL } from '../../compartilhado/nomes';
import { telaDeComputador } from '../../compartilhado/util';
import { carregarImagem } from '../../portal/imagens';
import { primeiroNome } from '../dados-rh';
import { AvisoDaAba } from './aviso-da-aba';
import { AbaDoLider, DadosDaAba } from './dados-da-aba';
import { categoriaDoConteudo, conquistaRecente, EvolucaoDoLider } from './dados-exemplo';
import { RISCOS } from './dados-lider';
import { GraficoSemanas } from './grafico-semanas';
import { IconeDev } from './icone-dev';
import { ImpressaoDoRelatorio, impressoDoRelatorio } from './impressao-do-relatorio';
import { LiderAvaliacoesRh } from './lider-avaliacoes-rh';
import { LiderConquistasRh } from './lider-conquistas-rh';
import { LiderRitmoRh } from './lider-ritmo-rh';
import { Indicacao, TipoDeMensagem } from './mensagens-portal';
import { AbreMenuDoPdf, MenuDoPdf } from './menu-do-pdf';
import { PdfDoRelatorio } from './pdf-do-relatorio';
import { montarRelatorio, RelatorioDoLider, textoDoHorario } from './relatorio-do-lider';
import { usoDe } from './uso-real';
import {
  fraseDaSituacao,
  haQuanto,
  horas,
  iniciais,
  porcentagem,
  SITUACOES,
  variacao,
} from './situacoes';

/** As abas do painel: o nome inteiro no computador e o curto no celular (lá a barra rola de lado). */
const ABAS: { id: AbaDoLider; nome: string; curto: string }[] = [
  { id: 'ficha', nome: 'Ficha do painel', curto: 'Ficha' },
  { id: 'conteudos', nome: 'Conteúdos', curto: 'Conteúdos' },
  { id: 'avaliacoes', nome: 'Avaliações', curto: 'Avaliações' },
  { id: 'ritmo', nome: 'Ritmo de estudo', curto: 'Ritmo' },
  { id: 'conquistas', nome: 'Conquistas', curto: 'Conquistas' },
];

const ICONE_DA_ACAO: Record<TipoDeMensagem, string> = {
  lembrar: 'sino',
  reconhecer: 'conquista',
  convidar: 'convite',
  indicar: 'indicar',
};

/**
 * O desenvolvimento de um líder no Portal do Líder, a peça principal da aba: o painel do administrador abre e
 * passa de um em um (pelas setas da tela ou do teclado). No celular o painel ocupa a tela inteira, com quem é
 * em cima e o passar de líder embaixo, perto do polegar; do tablet em diante abre no meio da tela,
 * grande. No computador se divide em dois: à esquerda o resumo, sempre à vista (a situação, as ações
 * de lembrar, parabenizar, convidar e indicar, os números do mês e as semanas); à direita o detalhe em abas
 * (a ficha com os dados reais, os conteúdos, as avaliações dos módulos, o ritmo de estudo e as conquistas).
 */
@Component({
  selector: 'app-lider-portal-rh',
  imports: [
    AbreMenuDoPdf,
    AvisoDaAba,
    GraficoSemanas,
    IconeDev,
    LiderAvaliacoesRh,
    LiderConquistasRh,
    LiderRitmoRh,
    MenuDoPdf,
    NgOptimizedImage,
    NgTemplateOutlet,
  ],
  providers: [{ provide: IMAGE_LOADER, useValue: carregarImagem }],
  host: { '(document:keydown)': 'tecla($event)' },
  styleUrls: ['../cartoes-rh.css', './folha.css', './lider-portal.css'],
  template: `
    @let e = evolucao();
    @let s = situacao();
    <dialog
      #folha
      class="folha folha-lider"
      [attr.aria-labelledby]="'portal-titulo-' + e.lider.id"
      (close)="fechar.emit()"
      (click)="cliqueFora($event)"
    >
      <div class="lider-quadro">
        <!-- Em cima, sempre à vista: quem é. No computador, também o passar de líder. -->
        <header class="lider-topo">
          @for (x of [e]; track x.lider.id) {
            <div class="lider-quem" [class.lider-trocou]="vindo() !== 0" [style.--vindo]="vindo()">
              <span
                class="lider-avatar display"
                [style.background]="s.fundo"
                [style.color]="s.texto"
                aria-hidden="true"
                >{{ iniciais(x.lider.nome) }}</span
              >
              <div class="min-w-0">
                <h2 [id]="'portal-titulo-' + x.lider.id" class="lider-nome display">
                  {{ x.lider.nome }}
                </h2>
                <p class="lider-cargo">
                  {{ x.lider.cargo ?? 'Sem cargo' }}
                </p>
              </div>
            </div>
          }
          @if (temAnterior() || temProximo()) {
            <div class="lider-setas" role="group" aria-label="Passar de líder">
              <button
                type="button"
                class="lider-seta"
                [disabled]="!temAnterior()"
                (click)="passar(-1)"
                aria-label="Líder anterior"
                title="Líder anterior (←)"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.4"
                  aria-hidden="true"
                >
                  <path d="M15 5l-7 7 7 7" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
              <span class="lider-posicao">{{ posicao() }}</span>
              <button
                type="button"
                class="lider-seta"
                [disabled]="!temProximo()"
                (click)="passar(1)"
                aria-label="Próximo líder"
                title="Próximo líder (→)"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.4"
                  aria-hidden="true"
                >
                  <path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </div>
          }
          <button
            type="button"
            class="folha-fechar shrink-0"
            (click)="folha.close()"
            aria-label="Fechar"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" stroke-linecap="round" />
            </svg>
          </button>
        </header>
        <!-- Ao passar de líder, o leitor de tela ouve quem abriu. -->
        <p class="sr-only" aria-live="polite" aria-atomic="true">{{ anuncio() }}</p>
        <!-- O PDF e a planilha confirmam no próprio botão; esta frase é para o leitor de tela. -->
        <p class="sr-only" aria-live="polite">{{ anuncioDoArquivo() }}</p>

        <!-- Um bloco por líder: ao passar, tudo começa do topo (e nada do anterior fica para trás). -->
        @for (x of [e]; track x.lider.id) {
          <div class="lider-corpo" [class.lider-trocou]="vindo() !== 0" [style.--vindo]="vindo()">
            <!-- O resumo: a situação e as ações; no computador, também os números do mês e as semanas. -->
            <div class="lider-resumo">
              <div class="rounded-[20px] bg-white p-4 ring-1 ring-linha/70 lg:p-5">
                <div class="flex flex-wrap items-center gap-2">
                  <p
                    class="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[13.5px] font-bold"
                    [style.background]="s.fundo"
                    [style.color]="s.texto"
                  >
                    <i
                      class="block size-2 rounded-full"
                      [style.background]="s.cor"
                      aria-hidden="true"
                    ></i>
                    {{ s.rotulo }}
                  </p>
                  @if (risco(); as r) {
                    @if (r.nivel !== 'baixo') {
                      <p
                        class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13.5px] font-bold"
                        [style.background]="riscos[r.nivel].fundo"
                        [style.color]="riscos[r.nivel].texto"
                      >
                        <app-icone-dev nome="risco" [tamanho]="14" [traco]="2.4" />
                        {{ r.nivel === 'alto' ? 'Pode parar' : 'Risco médio de parar' }}
                      </p>
                    }
                  }
                </div>
                <p class="mt-3 text-[15px] leading-snug lg:text-[16px]">{{ frase() }}</p>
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
                  <p
                    class="mt-2 flex items-center gap-1.5 text-[14px] font-semibold text-[#17714A]"
                  >
                    <app-icone-dev nome="conquista" [tamanho]="16" [traco]="2.2" />
                    Concluiu "{{ c.titulo.nome }}" {{ haQuanto(c.concluidoHa) }}
                  </p>
                }

                <!-- O painel age por todos os líderes: a ação que faz mais sentido agora, em destaque, e ao lado a segunda e o PDF. -->
                <button
                  type="button"
                  class="botao-primario mt-4 min-h-12 w-full text-[15.5px]"
                  (click)="acao.emit(principal().tipo)"
                >
                  {{ principal().rotulo }}
                </button>
                <!-- Duas ações (a segunda e o PDF) dividem a linha; sem a segunda, o PDF ocupa a linha inteira. -->
                <div class="mt-2 grid gap-2" [class.grid-cols-2]="secundarias().length === 1">
                  @for (a of secundarias(); track a.tipo) {
                    <button type="button" class="acao-rapida" (click)="acao.emit(a.tipo)">
                      <app-icone-dev [nome]="iconeDa(a.tipo)" [tamanho]="19" />
                      {{ a.rotulo }}
                    </button>
                  }
                  <button type="button" class="acao-rapida" [appAbreMenuDoPdf]="menuDaAcao">
                    <ng-container
                      [ngTemplateOutlet]="iconeDoPdf"
                      [ngTemplateOutletContext]="{ $implicit: 19 }"
                    />
                    {{
                      estadoDoPdf() === 'gerando'
                        ? 'Gerando…'
                        : estadoDoPdf() === 'baixado'
                          ? 'Baixado'
                          : 'Relatório PDF'
                    }}
                  </button>
                  <app-menu-do-pdf
                    #menuDaAcao
                    [rotulo]="'PDF do relatório de ' + primeiro()"
                    (abriu)="pdfDoRelatorio.preparar()"
                    (escolheu)="pdfDoRelatorio.escolher($event)"
                  />
                </div>
              </div>

              @if (largo() && x.contaHa !== null) {
                <ng-container [ngTemplateOutlet]="numeros" />
                <ng-container [ngTemplateOutlet]="atividade" />
              }
            </div>

            <!-- O detalhe, em abas. -->
            <div class="lider-detalhe">
              <div #antesDasAbas></div>
              <div
                class="abas-lider"
                role="tablist"
                [attr.aria-label]="'Sobre ' + primeiro()"
                (keydown)="teclaNasAbas($event)"
              >
                @for (a of abas(); track a.id) {
                  <button
                    type="button"
                    role="tab"
                    class="aba-lider"
                    [id]="'aba-lider-' + a.id"
                    [attr.aria-selected]="aba() === a.id"
                    [attr.aria-controls]="'painel-lider-' + a.id"
                    [attr.tabindex]="aba() === a.id ? 0 : -1"
                    (click)="escolherAba(a.id)"
                  >
                    @if (a.curto === a.nome) {
                      {{ a.nome }}
                    } @else {
                      <span class="xl:hidden">{{ a.curto }}</span><span class="hidden xl:inline">{{
                        a.nome
                      }}</span>
                    }
                  </button>
                }
              </div>

              <div
                role="tabpanel"
                class="pb-2"
                [id]="'painel-lider-' + aba()"
                [attr.aria-labelledby]="'aba-lider-' + aba()"
              >
                @switch (aba()) {
                  @case ('ficha') {
                    @if (dados.fichaDoLider(); as ficha) {
                      <ng-container
                        [ngTemplateOutlet]="ficha"
                        [ngTemplateOutletContext]="{ $implicit: x.lider }"
                      />
                    }
                  }
                  @case ('avaliacoes') {
                    <app-lider-avaliacoes-rh [evolucao]="x" />
                  }
                  @case ('ritmo') {
                    <app-lider-ritmo-rh [evolucao]="x" [largo]="largo()" />
                  }
                  @case ('conquistas') {
                    <app-lider-conquistas-rh [evolucao]="x" />
                  }
                  @default {
                    @if (x.contaHa === null) {
                      <p
                        class="mt-5 rounded-[20px] bg-white px-4 py-4 text-[15px] leading-snug text-abeto-2 ring-1 ring-linha/70"
                      >
                        Quando {{ primeiro() }} criar a conta, aparecem aqui os conteúdos e as horas
                        no portal.
                      </p>
                    } @else {
                      <!-- O relatório para decidir sobre o líder: o PDF num menu (imprimir, abrir, baixar) e a planilha baixa direto. -->
                      <section
                        class="mt-5 rounded-[20px] bg-white p-4 ring-1 ring-linha/70 lg:flex lg:items-center lg:gap-5 lg:px-5"
                        aria-labelledby="portal-relatorio"
                      >
                        <div class="min-w-0 lg:flex-1">
                          <h3 id="portal-relatorio" class="text-[15.5px] leading-snug font-bold">
                            Relatório de {{ primeiro() }}
                          </h3>
                          <p class="mt-0.5 text-[13.5px] leading-snug text-abeto-2">
                            Uso do portal, conteúdos, indicações e o que fazer agora, para a reunião
                            ou para guardar.
                          </p>
                        </div>
                        <div
                          class="mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 lg:mt-0 lg:flex lg:shrink-0"
                        >
                          <button
                            type="button"
                            class="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-nevoa-2 px-3 text-[14.5px] font-semibold whitespace-nowrap ring-1 ring-linha transition-colors hover:bg-white hover:ring-abeto-3 aria-expanded:bg-white aria-expanded:ring-abeto-3 lg:min-w-28"
                            [appAbreMenuDoPdf]="menuDoCartao"
                          >
                            <ng-container
                              [ngTemplateOutlet]="iconeDoPdf"
                              [ngTemplateOutletContext]="{ $implicit: 18 }"
                            />
                            @switch (estadoDoPdf()) {
                              @case ('gerando') {
                                Gerando…
                              }
                              @case ('baixado') {
                                Baixado
                              }
                              @default {
                                PDF
                                <app-icone-dev nome="baixo" [tamanho]="16" [traco]="2.4" />
                              }
                            }
                          </button>
                          <app-menu-do-pdf
                            #menuDoCartao
                            [rotulo]="'PDF do relatório de ' + primeiro()"
                            (abriu)="pdfDoRelatorio.preparar()"
                            (escolheu)="pdfDoRelatorio.escolher($event)"
                          />
                          <button
                            type="button"
                            class="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-nevoa-2 px-3 text-[14.5px] font-semibold whitespace-nowrap ring-1 ring-linha transition-colors hover:bg-white hover:ring-abeto-3"
                            (click)="baixarPlanilha()"
                          >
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

                      <!-- No celular e no tablet, os números e as semanas abrem a aba (no computador ficam no resumo). -->
                      @if (!largo()) {
                        <ng-container [ngTemplateOutlet]="numeros" />
                        <ng-container [ngTemplateOutlet]="atividade" />
                      }

                      <!-- Os conteúdos que começou, de qualquer categoria: os em andamento primeiro, depois os concluídos. -->
                      <section class="mt-6 lg:mt-5" aria-labelledby="portal-conteudos">
                        <h3 id="portal-conteudos" class="secao-titulo">{{ tituloDaLista() }}</h3>
                        @if (emAndamento().length || concluidos().length) {
                          <ul
                            class="mt-3 divide-y divide-linha/70 rounded-[20px] bg-white px-4 ring-1 ring-linha/70 lg:px-5"
                          >
                            @for (t of emAndamento(); track t.titulo.id) {
                              <li class="py-3.5">
                                <div class="flex gap-3 lg:gap-4">
                                  <img
                                    [ngSrc]="t.titulo.foto + '?ar=16:9'"
                                    width="88"
                                    height="50"
                                    alt=""
                                    class="mt-0.5 block shrink-0 self-start rounded-lg bg-abeto/10 object-cover"
                                  />
                                  <div class="min-w-0 flex-1">
                                    <p class="categoria-do-conteudo">{{ t.categoria.nome }}</p>
                                    <p
                                      class="text-[15px] leading-snug font-semibold lg:text-[16px]"
                                    >
                                      {{ t.titulo.nome }}
                                    </p>
                                    <p class="mt-0.5 text-[13px] text-abeto-2 lg:text-[13.5px]">
                                      {{ t.aula ? t.aula + ' ·' : 'Assistiu' }}
                                      <span class="whitespace-nowrap"
                                        >{{ t.aula ? 'última aula ' : ''
                                        }}{{ haQuanto(t.ultimaHa) }}</span
                                      >
                                    </p>
                                    <div class="mt-2 flex items-center gap-2">
                                      <div
                                        class="h-1.5 flex-1 overflow-hidden rounded-full bg-nevoa"
                                        aria-hidden="true"
                                      >
                                        <span
                                          class="block h-full rounded-full bg-acao"
                                          [style.width.%]="t.progresso * 100"
                                        ></span>
                                      </div>
                                      <span class="text-[13px] font-semibold tabular-nums">{{
                                        porcentagem(t.progresso)
                                      }}</span>
                                    </div>
                                  </div>
                                </div>
                              </li>
                            }
                            @for (t of concluidos(); track t.titulo.id) {
                              <li class="py-3.5">
                                <div class="flex items-center gap-3 lg:gap-4">
                                  <img
                                    [ngSrc]="t.titulo.foto + '?ar=16:9'"
                                    width="88"
                                    height="50"
                                    alt=""
                                    class="block shrink-0 rounded-lg bg-abeto/10 object-cover"
                                  />
                                  <div class="min-w-0 flex-1">
                                    <p class="categoria-do-conteudo">{{ t.categoria.nome }}</p>
                                    <p
                                      class="text-[15px] leading-snug font-semibold lg:text-[16px]"
                                    >
                                      {{ t.titulo.nome }}
                                    </p>
                                    <p
                                      class="mt-0.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#17714A]"
                                    >
                                      <app-icone-dev nome="check" [tamanho]="14" [traco]="2.6" />
                                      Concluído {{ haQuanto(t.concluidoHa)
                                      }}{{ t.certificado ? ' · certificado' : '' }}
                                    </p>
                                    <!-- Voltou ao conteúdo depois de concluir: continua concluído, com a data da primeira vez. -->
                                    @if (t.ultimaHa < (t.concluidoHa ?? 0)) {
                                      <p class="mt-0.5 text-[13px] text-abeto-2 lg:text-[13.5px]">
                                        Reviu {{ haQuanto(t.ultimaHa) }}
                                      </p>
                                    }
                                  </div>
                                </div>
                              </li>
                            }
                          </ul>
                        } @else {
                          <p
                            class="mt-3 rounded-[20px] bg-white px-4 py-4 text-[14.5px] leading-snug text-abeto-2 ring-1 ring-linha/70"
                          >
                            {{ primeiro() }} ainda não começou nenhum conteúdo.
                          </p>
                        }
                      </section>
                    }

                    <!-- O que a equipe indicou: o líder vê no portal. O X tira a indicação. -->
                    @if (indicadas().length) {
                      <section class="mt-6" aria-labelledby="portal-indicadas">
                        <h3 id="portal-indicadas" class="secao-titulo">Indicados pela equipe</h3>
                        <ul
                          class="mt-3 divide-y divide-linha/70 rounded-[20px] bg-white px-4 ring-1 ring-linha/70 lg:px-5"
                        >
                          @for (i of indicadas(); track i.titulo.id) {
                            <li class="flex min-h-14 items-center gap-3 py-2">
                              <span class="min-w-0 flex-1">
                                <span class="block text-[15px] leading-snug font-semibold">{{
                                  i.titulo.nome
                                }}</span>
                                <span class="block text-[13px] text-abeto-2"
                                  >Indicado {{ i.quando }} · {{ i.estado }}</span
                                >
                              </span>
                              <button
                                type="button"
                                class="grid size-12 shrink-0 place-items-center rounded-full text-abeto-2 hover:bg-nevoa-2 hover:text-abeto"
                                [attr.aria-label]="'Tirar a indicação de ' + i.titulo.nome"
                                (click)="removerIndicacao.emit(i.titulo.id)"
                              >
                                <app-icone-dev nome="fechar" [tamanho]="18" [traco]="2.2" />
                              </button>
                            </li>
                          }
                        </ul>
                      </section>
                    }

                    <!-- O plano personalizado: só a conta (os títulos entregariam o resultado). -->
                    @if (comDiagnostico && x.contaHa !== null) {
                      <section class="mt-6" aria-labelledby="portal-plano">
                        <h3 id="portal-plano" class="secao-titulo">
                          Plano indicado pelo diagnóstico
                          <span
                            class="ml-1 rounded-full bg-[#FBF0DC] px-2 py-0.5 align-middle text-[11px] font-bold tracking-[0.06em] text-[#855300]"
                            >exemplo</span
                          >
                        </h3>
                        <div class="mt-3 rounded-[20px] bg-white p-4 ring-1 ring-linha/70 lg:px-5">
                          <div class="flex items-baseline justify-between gap-3">
                            <p class="text-[15px]">
                              <strong class="text-[22px]">{{ x.plano.feitos }}</strong> de
                              {{ x.plano.total }} conteúdos feitos
                            </p>
                            <p class="text-[17px] font-bold">
                              {{ porcentagem(x.plano.feitos / x.plano.total) }}
                            </p>
                          </div>
                          <div
                            class="mt-2 h-2 overflow-hidden rounded-full bg-nevoa"
                            role="progressbar"
                            [attr.aria-valuenow]="
                              Math.round((x.plano.feitos / x.plano.total) * 100)
                            "
                            aria-valuemin="0"
                            aria-valuemax="100"
                            aria-label="Plano indicado pelo diagnóstico"
                          >
                            <span
                              class="block h-full rounded-full bg-acao transition-[width] duration-700"
                              [style.width.%]="(x.plano.feitos / x.plano.total) * 100"
                            ></span>
                          </div>
                          <p
                            class="mt-3 flex items-start gap-2 text-[13px] leading-snug text-abeto-2"
                          >
                            <app-icone-dev class="mt-0.5" nome="cadeado" [tamanho]="15" />
                            O plano sai do diagnóstico de {{ primeiro() }}: quais conteúdos estão
                            nele fica só com o líder.
                          </p>
                        </div>
                      </section>
                    }

                    <!-- O novo diagnóstico: só o fato. A evolução do grupo fica na seção Impacto. -->
                    @if (comDiagnostico) {
                      <section class="mt-6" aria-labelledby="portal-rediagnostico">
                        <h3 id="portal-rediagnostico" class="secao-titulo">
                          Novo diagnóstico
                          <span
                            class="ml-1 rounded-full bg-[#FBF0DC] px-2 py-0.5 align-middle text-[11px] font-bold tracking-[0.06em] text-[#855300]"
                            >exemplo</span
                          >
                        </h3>
                        <p
                          class="mt-3 flex items-start gap-3 rounded-[20px] bg-white px-4 py-3.5 text-[14px] leading-snug text-abeto-2 ring-1 ring-linha/70 lg:px-5"
                        >
                          <app-icone-dev class="mt-0.5" nome="cadeado" [tamanho]="17" />
                          @if (x.refezHa !== null) {
                            <span
                              >{{ primeiro() }} refez o diagnóstico {{ haQuanto(x.refezHa) }}. O
                              resultado fica com o líder; a evolução do grupo está na seção
                              Impacto.</span
                            >
                          } @else {
                            <span
                              >{{ primeiro() }} ainda não refez o diagnóstico. O convite para
                              refazer sai alguns meses depois do primeiro, para medir a evolução do
                              grupo.</span
                            >
                          }
                        </p>
                      </section>
                    }
                  }
                }
              </div>
            </div>
          </div>
        }

        <!-- No celular e no tablet, passar de líder fica embaixo, perto do polegar. -->
        @if (temAnterior() || temProximo()) {
          <nav class="lider-rodape" aria-label="Passar de líder">
            <button
              type="button"
              class="lider-passar"
              [disabled]="!temAnterior()"
              (click)="passar(-1)"
              aria-label="Líder anterior"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                aria-hidden="true"
              >
                <path d="M15 5l-7 7 7 7" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              Anterior
            </button>
            <span class="lider-posicao">{{ posicao() }}</span>
            <button
              type="button"
              class="lider-passar lider-passar-fim"
              [disabled]="!temProximo()"
              (click)="passar(1)"
              aria-label="Próximo líder"
            >
              Próximo
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
                aria-hidden="true"
              >
                <path d="M9 5l7 7-7 7" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>
          </nav>
        }
      </div>
      <app-aviso-da-aba onde="painel" />
    </dialog>

    <!-- Os números do mês: no resumo (computador) ou no começo da aba Conteúdos (celular e tablet). -->
    <ng-template #numeros>
      <section class="mt-5 lg:mt-6" aria-labelledby="portal-numeros">
        <h3 id="portal-numeros" class="secao-titulo">Nos últimos 30 dias</h3>
        <dl class="mt-3 grid grid-cols-2 gap-2">
          <div class="rounded-[18px] bg-white px-4 py-3 ring-1 ring-linha/70">
            <dt class="text-[13px] text-abeto-2">Horas assistidas</dt>
            <dd class="mt-0.5 text-[24px] leading-tight font-bold lg:text-[27px]">
              {{ horas(e.minutosMes) }}
            </dd>
            @if (variacaoMes(); as v) {
              <dd
                class="text-[12.5px] font-semibold"
                [class]="v.subiu ? 'text-[#17714A]' : 'text-[#A52B40]'"
              >
                {{ v.texto }}
              </dd>
            }
          </div>
          <div class="rounded-[18px] bg-white px-4 py-3 ring-1 ring-linha/70">
            <dt class="text-[13px] text-abeto-2">Dias no portal</dt>
            <dd class="mt-0.5 text-[24px] leading-tight font-bold lg:text-[27px]">
              {{ e.diasAtivos }} <span class="text-[15px] font-semibold text-abeto-2">de 30</span>
            </dd>
          </div>
          <div class="rounded-[18px] bg-white px-4 py-3 ring-1 ring-linha/70">
            <dt class="text-[13px] text-abeto-2">Semanas seguidas</dt>
            <dd class="mt-0.5 text-[24px] leading-tight font-bold lg:text-[27px]">
              {{ e.sequencia }}
            </dd>
          </div>
          <div class="rounded-[18px] bg-white px-4 py-3 ring-1 ring-linha/70">
            <dt class="text-[13px] text-abeto-2">Conteúdos concluídos</dt>
            <dd class="mt-0.5 text-[24px] leading-tight font-bold lg:text-[27px]">
              {{ concluidos().length }}
            </dd>
            @if (certificados(); as n) {
              <dd class="text-[12.5px] text-abeto-2">
                {{ n === 1 ? '1 certificado' : numero(n) + ' certificados' }}
              </dd>
            }
          </div>
        </dl>
        @if (horario(); as h) {
          <p
            class="mt-2 flex items-start gap-2 rounded-[16px] bg-white px-4 py-3 text-[14px] leading-snug ring-1 ring-linha/70"
          >
            <app-icone-dev
              class="mt-0.5 text-abeto-2"
              [nome]="h.celular >= 0.5 ? 'celular' : 'computador'"
              [tamanho]="17"
            />
            <span
              >Costuma estudar {{ h.texto }},
              {{ h.celular >= 0.5 ? 'mais no celular' : 'mais no computador' }}.</span
            >
          </p>
        }
      </section>
    </ng-template>

    <!-- As últimas 12 semanas. -->
    <ng-template #atividade>
      <section class="mt-6" aria-labelledby="portal-atividade">
        <h3 id="portal-atividade" class="secao-titulo">Atividade por semana</h3>
        <div class="mt-3 rounded-[20px] bg-white px-4 pt-6 pb-3 ring-1 ring-linha/70">
          <app-grafico-semanas
            [valores]="e.semanas"
            [formatar]="horas"
            [altura]="largo() ? 120 : 96"
            [cor]="s.cor"
            descricao="Tempo assistido por semana, nas últimas 12 semanas"
          />
        </div>
      </section>
    </ng-template>

    <!-- O ícone do botão do PDF: girando enquanto o servidor gera, o check logo depois de baixar. -->
    <ng-template #iconeDoPdf let-tamanho>
      @switch (estadoDoPdf()) {
        @case ('gerando') {
          <span
            class="inline-block shrink-0 animate-spin rounded-full border-2 border-linha border-t-abeto"
            [style.width.px]="tamanho - 2"
            [style.height.px]="tamanho - 2"
            aria-hidden="true"
          ></span>
        }
        @case ('baixado') {
          <app-icone-dev nome="check" [tamanho]="tamanho" [traco]="2.6" />
        }
        @default {
          <app-icone-dev nome="documento" [tamanho]="tamanho" />
        }
      }
    </ng-template>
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
  readonly removerIndicacao = output<string>();

  protected readonly dados = inject(DadosDaAba);
  private readonly documento = inject(DOCUMENT);
  private readonly impressao = inject(ImpressaoDoRelatorio);
  private readonly folha = viewChild.required<ElementRef<HTMLDialogElement>>('folha');
  private readonly antesDasAbas = viewChild<ElementRef<HTMLElement>>('antesDasAbas');

  protected readonly comDiagnostico = DIAGNOSTICO_INDIVIDUAL;
  protected readonly Math = Math;
  protected readonly horas = horas;
  protected readonly haQuanto = haQuanto;
  protected readonly porcentagem = porcentagem;
  protected readonly numero = numero;
  protected readonly iniciais = iniciais;
  protected readonly riscos = RISCOS;

  /** Computador (a partir de 1024 px): o painel em duas colunas, com o resumo sempre à vista. */
  protected readonly largo = telaDeComputador();
  /** De que lado veio o líder (−1 o anterior, 1 o próximo): o conteúdo entra deslizando de lá. */
  protected readonly vindo = signal<-1 | 0 | 1>(0);
  /** A planilha acabou de baixar: o botão confirma por alguns segundos (passar de líder zera). */
  protected readonly baixou = linkedSignal({
    source: () => this.evolucao().lider.id,
    computation: () => false,
  });
  private relogioDoDownload: ReturnType<typeof setTimeout> | undefined;
  /** O PDF do relatório (imprimir, abrir, baixar): o estado vai para os dois botões (passar de líder zera). */
  protected readonly pdfDoRelatorio = new PdfDoRelatorio<RelatorioDoLider>({
    lider: () => this.evolucao().lider.id,
    montar: () => this.relatorio(),
    chave: (r) => JSON.stringify({ ...r, geradoEm: '' }),
    imprimir: (r) => this.impressao.imprimir(impressoDoRelatorio(r)),
    gerar: (r) => this.impressao.gerarPdf(impressoDoRelatorio(r), this.dados.urlDoRelatorioPdf()),
    oQue: () => `o relatório de ${this.primeiro()}`,
    avisar: (texto) => this.dados.avisar(texto),
    janela: () => this.documento.defaultView,
  });
  protected readonly estadoDoPdf = this.pdfDoRelatorio.estado;

  /** A ficha só aparece quando o painel a manda. */
  protected readonly abas = computed(() =>
    ABAS.filter((a) => a.id !== 'ficha' || !!this.dados.fichaDoLider()),
  );
  protected readonly aba = this.dados.abaAtual;
  protected readonly anuncio = computed(() =>
    [this.evolucao().lider.nome, this.posicao()].filter(Boolean).join(', '),
  );
  protected readonly anuncioDoArquivo = computed(() => {
    const p = this.primeiro();
    const pdf = this.estadoDoPdf();
    if (pdf === 'gerando') return `Gerando o PDF do relatório de ${p}…`;
    if (pdf === 'baixado') return `Relatório de ${p} baixado em PDF.`;
    return this.baixou() ? `Relatório de ${p} baixado em Excel.` : '';
  });

  protected readonly completo = computed(
    () => this.dados.todos().find((l) => l.e.lider.id === this.evolucao().lider.id) ?? null,
  );
  protected readonly risco = computed(() => this.completo()?.x.risco ?? null);
  /** "na terça, das 12h às 14h". */
  protected readonly horario = computed(() => {
    const h = this.completo()?.x.horario;
    return h ? { celular: h.celular, texto: textoDoHorario(h) } : null;
  });

  protected readonly situacao = computed(() => SITUACOES[this.evolucao().situacao]);
  protected readonly frase = computed(() => fraseDaSituacao(this.evolucao()));
  protected readonly primeiro = computed(() => primeiroNome(this.evolucao().lider.nome));
  protected readonly conquista = computed(() => conquistaRecente(this.evolucao()));
  protected readonly variacaoMes = computed(() =>
    variacao(this.evolucao().minutosMes, this.evolucao().minutosMesAnterior),
  );
  protected readonly emAndamento = computed(() =>
    this.evolucao().conteudos.filter((t) => t.concluidoHa === null),
  );
  protected readonly concluidos = computed(() =>
    this.evolucao().conteudos.filter((t) => t.concluidoHa !== null),
  );
  /** Os concluídos que deram certificado (com avaliação, só com 7,0 em cada módulo). */
  protected readonly certificados = computed(
    () => this.concluidos().filter((t) => t.certificado).length,
  );
  /** O título da lista diz o que há nela (a aba já se chama Conteúdos): em andamento, concluídos ou os dois. */
  protected readonly tituloDaLista = computed(() => {
    const andamento = this.emAndamento().length > 0;
    const feitos = this.concluidos().length > 0;
    return andamento === feitos
      ? 'Em andamento e concluídos'
      : andamento
        ? 'Em andamento'
        : 'Concluídos';
  });

  /** A ação que faz mais sentido agora, em destaque; ao lado, a segunda (com o PDF). */
  protected readonly principal = computed<{ tipo: TipoDeMensagem; rotulo: string }>(() => {
    const e = this.evolucao();
    if (e.situacao === 'SEM_CONTA') return { tipo: 'convidar', rotulo: 'Convidar para o portal' };
    if (e.situacao === 'PAROU' || e.situacao === 'DESACELEROU' || this.risco()?.nivel === 'alto')
      return { tipo: 'lembrar', rotulo: `Lembrar ${this.primeiro()}` };
    if (this.conquista()) return { tipo: 'reconhecer', rotulo: `Parabenizar ${this.primeiro()}` };
    return { tipo: 'indicar', rotulo: 'Indicar um conteúdo' };
  });
  protected readonly secundarias = computed(() => {
    const todas: { tipo: TipoDeMensagem; rotulo: string }[] = [
      { tipo: 'indicar', rotulo: 'Indicar conteúdo' },
      { tipo: 'lembrar', rotulo: 'Lembrar' },
      ...(this.conquista() ? [{ tipo: 'reconhecer' as const, rotulo: 'Parabenizar' }] : []),
    ];
    return todas.filter((a) => a.tipo !== this.principal().tipo).slice(0, 1);
  });

  /** O que a equipe indicou e, pelo uso de verdade, se o líder começou ou concluiu. */
  protected readonly indicadas = computed(() => {
    const comecados = usoDe(this.evolucao())?.comecados ?? {};
    return this.indicacoes()
      .map((i) => ({ i, titulo: this.dados.tituloPorId(i.tituloId) }))
      .filter((x): x is { i: Indicacao; titulo: NonNullable<typeof x.titulo> } => x.titulo !== null)
      .map(({ i, titulo }) => {
        const feito = comecados[titulo.id];
        const estado = !feito
          ? 'ainda não começou'
          : feito.concluido
            ? 'concluiu'
            : `em andamento, ${porcentagem(feito.parte)}`;
        return {
          titulo,
          quando: haQuanto(Math.floor((Date.now() - i.quando) / 86_400_000)),
          estado,
        };
      });
  });

  constructor() {
    afterNextRender(() => this.folha().nativeElement.showModal());
    // Fechou o painel: o relatório que ficou guardado para a impressão (no celular) sai da página.
    inject(DestroyRef).onDestroy(() => {
      this.impressao.limpar();
      clearTimeout(this.relogioDoDownload);
      this.pdfDoRelatorio.parar();
    });
    // No celular a barra das abas rola de lado: a aba escolhida fica sempre inteira à vista.
    afterRenderEffect(() => {
      const botao = this.documento.getElementById(`aba-lider-${this.aba()}`);
      this.evolucao();
      const barra = botao?.parentElement;
      if (!botao || !barra || barra.scrollWidth <= barra.clientWidth) return;
      const inicio = botao.offsetLeft - 16;
      const fim = botao.offsetLeft + botao.offsetWidth + 16;
      if (inicio < barra.scrollLeft) barra.scrollLeft = inicio;
      else if (fim > barra.scrollLeft + barra.clientWidth)
        barra.scrollLeft = fim - barra.clientWidth;
    });
  }

  protected baixarPlanilha(): void {
    this.impressao.baixarPlanilha(this.relatorio());
    clearTimeout(this.relogioDoDownload);
    this.baixou.set(true);
    this.relogioDoDownload = setTimeout(() => this.baixou.set(false), 4000);
  }

  /** O relatório com o que a aba mostra agora (montado na hora do clique). */
  private relatorio(): RelatorioDoLider {
    return montarRelatorio(this.evolucao(), {
      hoje: this.dados.hoje(),
      agora: new Date(),
      risco: this.risco(),
      horario: this.completo()?.x.horario ?? null,
      indicacoes: this.indicacoes(),
      tituloPorId: this.dados.tituloPorId,
      categoriaDe: (t) => categoriaDoConteudo(t, this.dados.categorias()).nome,
    });
  }

  protected iconeDa(tipo: TipoDeMensagem): string {
    return ICONE_DA_ACAO[tipo];
  }

  protected passar(passo: -1 | 1): void {
    this.vindo.set(passo);
    if (passo < 0) this.anterior.emit();
    else this.proximo.emit();
  }

  /** Trocou de aba com a barra presa no alto: a aba nova começa do começo, e não no meio da anterior. */
  protected escolherAba(aba: AbaDoLider): void {
    this.dados.abaDoLider.set(aba);
    const ancora = this.antesDasAbas()?.nativeElement;
    const rolagem = ancora ? this.rolagemDe(ancora) : null;
    if (!ancora || !rolagem) return;
    const acima = ancora.getBoundingClientRect().top - rolagem.getBoundingClientRect().top;
    if (acima < 0) rolagem.scrollTop += acima;
  }

  /** As setas andam entre as abas (Início e Fim vão para a primeira e a última). */
  protected teclaNasAbas(evento: KeyboardEvent): void {
    const abas = this.abas();
    const i = abas.findIndex((a) => a.id === this.aba());
    const destino =
      evento.key === 'ArrowRight'
        ? (i + 1) % abas.length
        : evento.key === 'ArrowLeft'
          ? (i - 1 + abas.length) % abas.length
          : evento.key === 'Home'
            ? 0
            : evento.key === 'End'
              ? abas.length - 1
              : null;
    if (destino === null) return;
    evento.preventDefault();
    this.escolherAba(abas[destino].id);
    this.documento.getElementById(`aba-lider-${abas[destino].id}`)?.focus({ preventScroll: true });
  }

  protected cliqueFora(evento: MouseEvent): void {
    if (evento.target === this.folha().nativeElement) this.folha().nativeElement.close();
  }

  /**
   * ← e → passam de líder (fora dos campos e das abas, sem outra folha aberta por cima e sem Alt,
   * que com a seta é o voltar do navegador).
   */
  protected tecla(evento: KeyboardEvent): void {
    if (
      evento.defaultPrevented ||
      evento.altKey ||
      evento.ctrlKey ||
      evento.metaKey ||
      evento.shiftKey
    )
      return;
    const alvo = evento.target as HTMLElement | null;
    if (alvo?.closest('input, textarea, select, [contenteditable], [role="tablist"]')) return;
    if (this.documento.querySelector('dialog.folha-centro[open]')) return;
    if (evento.key === 'ArrowLeft' && this.temAnterior()) this.passar(-1);
    if (evento.key === 'ArrowRight' && this.temProximo()) this.passar(1);
  }

  /** O elemento que rola em volta: a coluna do detalhe no computador, o painel inteiro no celular. */
  private rolagemDe(elemento: HTMLElement): HTMLElement | null {
    for (let pai = elemento.parentElement; pai; pai = pai.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(pai).overflowY)) return pai;
    }
    return null;
  }
}
