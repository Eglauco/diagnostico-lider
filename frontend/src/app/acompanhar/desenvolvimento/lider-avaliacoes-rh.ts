import {
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  input,
  linkedSignal,
  resource,
} from '@angular/core';

import { salvarBlob } from '../../compartilhado/download';
import { numero } from '../../compartilhado/formatos';
import { primeiroNome } from '../rh-api';
import {
  AvaliacaoDoModulo,
  AvaliacoesDoLider,
  comoLerAsAvaliacoes,
  diaDa,
  duracaoDe,
  montarAvaliacoes,
  ordinal,
  quandoFoi,
  resumoDasRespostas,
  rotuloDaSituacao,
  SITUACOES_DA_AVALIACAO,
  Tentativa,
  textoDaNota,
  TipoDoPonto,
} from './avaliacoes-do-lider';
import { impressoDasAvaliacoes } from './avaliacoes-impresso';
import { DadosDaAba } from './dados-da-aba';
import { empresaDoLider } from './origens-dos-lideres';
import { categoriaDoConteudo, EvolucaoDoLider } from './dados-exemplo';
import { IconeDev } from './icone-dev';
import { ImpressaoDoRelatorio } from './impressao-do-relatorio';
import { AbreMenuDoPdf, MenuDoPdf } from './menu-do-pdf';
import { PdfDoRelatorio } from './pdf-do-relatorio';
import { PerguntasDoModulo } from './perguntas-do-modulo';
import { nomeDaPlanilhaDasAvaliacoes, planilhaDasAvaliacoes } from './planilha-das-avaliacoes';

/** Quantos módulos de cada ponto de atenção aparecem antes do "Ver os outros". */
const MODULOS_POR_PONTO = 3;

const ICONE_DO_PONTO: Record<TipoDoPonto, string> = {
  abaixo: 'risco',
  tentativas: 'parou',
  'sem-avaliacao': 'documento',
  custou: 'subiu',
  rapida: 'prazo',
};
const ICONE_DA_SITUACAO = {
  'de-primeira': 'check',
  depois: 'check',
  abaixo: 'risco',
  'nao-feita': 'prazo',
} as const;

/** A trilha das tentativas: a nota (0 a 10) de baixo para cima, numa caixa de 100 × 40 (a direita fica para o "7,0"). */
const yDaNota = (nota: number) => 36 - nota * 3.2;
const xDaTentativa = (i: number, n: number) => (n <= 1 ? 44 : 4 + (i * 80) / (n - 1));

/**
 * A aba Avaliações do painel do líder: as notas das avaliações dos módulos, tentativa a tentativa. Em
 * cima, o relatório (PDF e Excel); depois o resumo (a frase e os números), os pontos de atenção (convites
 * para conversar) e, conteúdo a conteúdo, cada módulo com a nota da 1ª tentativa ao lado da melhor, a
 * trilha das tentativas e, ao tocar, cada tentativa com a data, o tempo e o aparelho. Cada módulo ganha
 * também o "Pergunta a pergunta", com as respostas (no PDF e no Excel também): só o painel do
 * administrador (o dono da plataforma) as vê. As tentativas chegam do servidor quando a aba abre.
 */
@Component({
  selector: 'app-lider-avaliacoes-rh',
  imports: [AbreMenuDoPdf, IconeDev, MenuDoPdf, PerguntasDoModulo],
  styleUrls: ['./lider-ritmo.css', './lider-avaliacoes.css'],
  template: `
    @let e = evolucao();
    @if (e.contaHa === null) {
      <p
        class="mt-5 rounded-[20px] bg-white px-4 py-4 text-[15px] leading-snug text-abeto-2 ring-1 ring-linha/70"
      >
        Quando {{ primeiro() }} criar o acesso, aparecem aqui as notas das avaliações dos módulos,
        tentativa a tentativa.
      </p>
    } @else {
      <!-- O relatório: o PDF (imprimir, abrir, baixar) e o Excel, com todas as tentativas. -->
      <section
        class="mt-5 rounded-[20px] bg-white p-4 ring-1 ring-linha/70 lg:flex lg:items-center lg:gap-5 lg:px-5"
        aria-labelledby="avaliacoes-relatorio"
      >
        <div class="min-w-0 lg:flex-1">
          <h3 id="avaliacoes-relatorio" class="text-[15.5px] leading-snug font-bold">
            Avaliações de {{ primeiro() }}
          </h3>
          <p class="mt-0.5 text-[13.5px] leading-snug text-abeto-2">
            As notas e as respostas de cada tentativa, pergunta a pergunta, com o gabarito: só o
            painel do administrador vê.
          </p>
        </div>
        <div
          class="mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 lg:mt-0 lg:flex lg:shrink-0"
        >
          <button
            type="button"
            class="botao-arquivo lg:min-w-28"
            [disabled]="!avaliacoes()"
            [appAbreMenuDoPdf]="menuDasAvaliacoes"
          >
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
          <app-menu-do-pdf
            #menuDasAvaliacoes
            [rotulo]="'PDF das avaliações de ' + primeiro()"
            (abriu)="pdf.preparar()"
            (escolheu)="pdf.escolher($event)"
          />
          <button
            type="button"
            class="botao-arquivo"
            [disabled]="!avaliacoes()"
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
      <p class="sr-only" aria-live="polite">{{ anuncio() }}</p>

      @if (doServidor.error()) {
        <div class="cartao mt-3 text-center">
          <p class="text-[15px] leading-snug">
            Não deu para carregar as avaliações de {{ primeiro() }}. Confira a conexão e tente de
            novo.
          </p>
          <button
            type="button"
            class="botao-arquivo mx-auto mt-3 px-5"
            (click)="doServidor.reload()"
          >
            Tentar de novo
          </button>
        </div>
      } @else if (avaliacoes(); as a) {
        @let n = a.numeros;
        <!-- O resumo: a frase e os números (a 1ª tentativa em destaque, a melhor ao lado). -->
        <section class="cartao mt-3" aria-label="Resumo das avaliações">
          <p class="text-[15px] leading-snug lg:text-[16px]">{{ a.frase }}</p>
          @if (n.feitas) {
            <dl class="numeros mt-3">
              <div class="numero">
                <dt>Média na 1ª tentativa</dt>
                <dd class="valor" [class.baixa]="(n.mediaDaPrimeira ?? 10) < 7">
                  {{ nota(n.mediaDaPrimeira) }}
                </dd>
                <dd class="detalhe">na melhor, {{ nota(n.mediaDaMelhor) }}</dd>
              </div>
              <div class="numero">
                <dt>Passou de primeira</dt>
                <dd class="valor">
                  {{ numero(n.dePrimeira) }} <span>de {{ numero(n.feitas) }}</span>
                </dd>
                <dd class="detalhe">
                  {{ porcento(n.dePrimeira / n.feitas) }} das avaliações feitas
                </dd>
              </div>
              <div class="numero">
                <dt>Avaliações feitas</dt>
                <dd class="valor">{{ numero(n.feitas) }}</dd>
                <dd class="detalhe">
                  {{
                    n.pendentes
                      ? plural(
                          n.pendentes,
                          'módulo assistido sem fazer',
                          'módulos assistidos sem fazer'
                        )
                      : 'nenhum módulo assistido sem fazer'
                  }}
                </dd>
              </div>
              <div class="numero">
                <dt>Tentativas</dt>
                <dd class="valor">{{ numero(n.tentativas) }}</dd>
                <dd class="detalhe">{{ textoDoTempo() }}</dd>
              </div>
            </dl>
          }
        </section>

        <!-- Os pontos de atenção, por tipo (o que está em aberto primeiro): a ideia para a conversa e os módulos. -->
        @if (a.grupos.length) {
          <section class="mt-5" aria-labelledby="avaliacoes-pontos">
            <h3 id="avaliacoes-pontos" class="titulo-da-secao">
              Pontos de atenção <span class="conta">{{ numero(a.totalDePontos) }}</span>
            </h3>
            <ul class="pontos mt-2">
              @for (g of a.grupos; track g.tipo) {
                @let aberto = abertos().has(g.tipo);
                <li class="grupo" [attr.data-tipo]="g.tipo">
                  <div class="grupo-topo">
                    <span class="ponto-icone" aria-hidden="true"
                      ><app-icone-dev [nome]="iconeDoPonto[g.tipo]" [tamanho]="18" [traco]="2.2"
                    /></span>
                    <div class="min-w-0">
                      <h4 class="grupo-titulo">{{ g.titulo }}</h4>
                      <p class="grupo-conta">{{ plural(g.pontos.length, 'módulo', 'módulos') }}</p>
                    </div>
                  </div>
                  <p class="ponto-conversa"><strong>Para a conversa:</strong> {{ g.conversa }}</p>
                  <ul class="grupo-modulos" [id]="'pontos-' + g.tipo">
                    @for (
                      p of aberto ? g.pontos : g.pontos.slice(0, modulosPorPonto);
                      track p.chave
                    ) {
                      <li>
                        <p class="ponto-onde">{{ p.onde }}</p>
                        <p class="ponto-texto">{{ p.texto }}</p>
                      </li>
                    }
                  </ul>
                  @if (g.pontos.length > modulosPorPonto) {
                    <button
                      type="button"
                      class="ver-mais"
                      [attr.aria-expanded]="aberto"
                      [attr.aria-controls]="'pontos-' + g.tipo"
                      (click)="alternar(g.tipo)"
                    >
                      {{
                        aberto
                          ? 'Ver menos'
                          : 'Ver ' +
                            (g.pontos.length - modulosPorPonto === 1
                              ? 'o outro'
                              : 'os outros ' + numero(g.pontos.length - modulosPorPonto))
                      }}
                    </button>
                  }
                </li>
              }
            </ul>
          </section>
        } @else if (n.feitas) {
          <p class="tudo-certo mt-3">
            <app-icone-dev nome="check" [tamanho]="18" [traco]="2.6" />
            Nenhum ponto de atenção nas avaliações agora.
          </p>
        }

        <!-- Conteúdo a conteúdo: cada módulo com a 1ª tentativa, a melhor e a trilha das tentativas. -->
        @for (c of a.conteudos; track c.id) {
          <section class="mt-6" [attr.aria-labelledby]="'avaliacoes-' + c.id">
            @if (c.categoria) {
              <p class="categoria">{{ c.categoria }}</p>
            }
            <div class="flex items-baseline justify-between gap-3">
              <h3
                [id]="'avaliacoes-' + c.id"
                class="display min-w-0 text-[18px] leading-tight font-bold"
              >
                {{ c.nome }}
              </h3>
              <p class="shrink-0 text-[13px] text-abeto-2 tabular-nums">
                {{ numero(c.aprovados) }} de {{ numero(c.comAvaliacao) }}
                {{ c.comAvaliacao === 1 ? 'aprovada' : 'aprovadas' }}
              </p>
            </div>
            <ul class="modulos mt-2">
              @for (m of c.modulos; track m.chave) {
                @let s = situacoes[m.situacao];
                <li class="modulo">
                  <div class="modulo-topo">
                    <div class="min-w-0">
                      <p class="modulo-rotulo">{{ m.rotulo }}</p>
                      @if (m.nomeDoModulo) {
                        <p class="modulo-nome">{{ m.nomeDoModulo }}</p>
                      }
                    </div>
                    <p class="chip" [attr.data-tom]="s.tom">
                      <app-icone-dev
                        [nome]="iconeDaSituacao[m.situacao]"
                        [tamanho]="14"
                        [traco]="2.6"
                      />
                      {{ rotuloDaSituacao(m) }}
                    </p>
                  </div>
                  @if (m.primeira; as p) {
                    @let melhor = m.melhor ?? p;
                    @let ultima = m.ultima ?? p;
                    @if (m.tentativas.length === 1) {
                      <dl class="notas">
                        <div>
                          <dt>Nota</dt>
                          <dd [class.baixa]="!p.passou">{{ nota(p.nota) }}</dd>
                        </div>
                      </dl>
                    } @else {
                      <dl class="notas">
                        <div>
                          <dt>1ª tentativa</dt>
                          <dd [class.baixa]="!p.passou">{{ nota(p.nota) }}</dd>
                        </div>
                        <div>
                          <dt>Melhor</dt>
                          <dd [class.baixa]="!melhor.passou">{{ nota(melhor.nota) }}</dd>
                        </div>
                        <div>
                          <dt>Última</dt>
                          <dd [class.baixa]="!ultima.passou">{{ nota(ultima.nota) }}</dd>
                        </div>
                      </dl>
                      <!-- A trilha: a linha e o 7,0 esticam com o cartão; as bolinhas ficam redondas. -->
                      <div class="trilha" role="img" [attr.aria-label]="descricaoDaTrilha(m)">
                        <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
                          <line
                            class="trilha-corte"
                            x1="0"
                            x2="100"
                            [attr.y1]="y(7)"
                            [attr.y2]="y(7)"
                            vector-effect="non-scaling-stroke"
                          />
                          <polyline
                            class="trilha-linha"
                            [attr.points]="pontosDaTrilha(m)"
                            vector-effect="non-scaling-stroke"
                          />
                        </svg>
                        @for (t of m.tentativas; track t.numero; let i = $index) {
                          <span
                            class="trilha-ponto"
                            [class.passou]="t.passou"
                            [style.left.%]="x(i, m.tentativas.length)"
                            [style.top.%]="y(t.nota) * 2.5"
                            [attr.title]="ordinal(t.numero) + ' tentativa: ' + nota(t.nota)"
                          ></span>
                        }
                        <span class="trilha-sete" [style.top.%]="y(7) * 2.5" aria-hidden="true"
                          >7,0</span
                        >
                      </div>
                    }
                    <!-- Só no painel do administrador: cada pergunta, a certa e o que o líder marcou em cada tentativa. -->
                    @if (m.perguntasNoDetalhe) {
                      <details class="tentativas">
                        <summary>
                          <span class="shrink-0">Pergunta a pergunta</span>
                          <span class="quando">{{ resumoDasRespostas(m) }}</span>
                        </summary>
                        <app-perguntas-do-modulo [modulo]="m" />
                      </details>
                    }
                    <details class="tentativas">
                      <summary>
                        <span class="shrink-0">{{
                          m.tentativas.length === 1
                            ? 'Ver a tentativa'
                            : 'Ver as ' + numero(m.tentativas.length) + ' tentativas'
                        }}</span>
                        <span class="quando"
                          >{{ m.tentativas.length === 1 ? 'em ' : 'a última em '
                          }}{{ dia(ultima.em) }}</span
                        >
                      </summary>
                      <ol>
                        @for (t of maisRecentes(m); track t.numero) {
                          <li class="tentativa">
                            <span class="tentativa-numero">{{ ordinal(t.numero) }}</span>
                            <span class="tentativa-nota" [class.baixa]="!t.passou">{{
                              nota(t.nota)
                            }}</span>
                            <span class="tentativa-info">
                              {{ t.acertos }} de {{ t.total }} · {{ quando(t.em) }} ·
                              {{ duracao(t.duracao) }} ·
                              <app-icone-dev
                                [nome]="t.celular ? 'celular' : 'computador'"
                                [tamanho]="14"
                              />
                              {{ t.celular ? 'celular' : 'computador' }}
                            </span>
                          </li>
                        }
                      </ol>
                    </details>
                  } @else {
                    <p class="modulo-falta">
                      Assistiu às aulas e ainda não fez a avaliação{{
                        m.perguntas
                          ? ' (' + plural(m.perguntas, 'pergunta', 'perguntas') + ')'
                          : ''
                      }}.
                    </p>
                  }
                </li>
              }
            </ul>
          </section>
        } @empty {
          <p class="cartao mt-3 text-[15px] leading-snug text-abeto-2">
            Quando {{ primeiro() }} fizer a avaliação de um módulo, a nota aparece aqui, com cada
            tentativa.
          </p>
        }

        <details class="como-ler mt-6">
          <summary>Como ler esta aba</summary>
          <ul>
            @for (t of comoLer; track t) {
              <li>{{ t }}</li>
            }
          </ul>
        </details>
      } @else {
        <div class="mt-3 grid gap-3" aria-busy="true" aria-label="Carregando as avaliações">
          <div class="esqueleto h-[150px]"></div>
          <div class="esqueleto h-[96px]"></div>
          <div class="esqueleto h-[132px]"></div>
        </div>
      }
    }
  `,
})
export class LiderAvaliacoesRh {
  readonly evolucao = input.required<EvolucaoDoLider>();

  protected readonly dados = inject(DadosDaAba);
  private readonly impressao = inject(ImpressaoDoRelatorio);
  private readonly documento = inject(DOCUMENT);

  protected readonly numero = numero;
  protected readonly nota = textoDaNota;
  protected readonly quando = quandoFoi;
  protected readonly dia = diaDa;
  protected readonly duracao = duracaoDe;
  protected readonly ordinal = ordinal;
  protected readonly rotuloDaSituacao = rotuloDaSituacao;
  protected readonly situacoes = SITUACOES_DA_AVALIACAO;
  protected readonly iconeDoPonto = ICONE_DO_PONTO;
  protected readonly iconeDaSituacao = ICONE_DA_SITUACAO;
  protected readonly comoLer = comoLerAsAvaliacoes();
  protected readonly resumoDasRespostas = resumoDasRespostas;
  protected readonly modulosPorPonto = MODULOS_POR_PONTO;
  protected readonly y = yDaNota;
  protected readonly x = xDaTentativa;

  protected readonly primeiro = computed(() => primeiroNome(this.evolucao().lider.nome));

  /** As tentativas do líder: só de quem criou o acesso, guardadas por 2 minutos. */
  protected readonly doServidor = resource({
    params: () => (this.evolucao().contaHa === null ? undefined : this.evolucao().lider.id),
    loader: ({ params }) => this.dados.avaliacoesDe(params),
  });

  protected readonly avaliacoes = computed<AvaliacoesDoLider | null>(() => {
    if (!this.doServidor.hasValue()) return null;
    const e = this.evolucao();
    return montarAvaliacoes(this.doServidor.value(), e, {
      empresa: empresaDoLider(e.lider),
      tituloPorId: this.dados.tituloPorId,
      categoriaDe: (t) => categoriaDoConteudo(t, this.dados.categorias()).nome,
      progresso: this.dados.uso()?.lideres.find((l) => l.id === e.lider.id)?.progresso ?? {},
    });
  });

  /** Os pontos de atenção com todos os módulos à mostra (volta a fechar ao trocar de líder). */
  protected readonly abertos = linkedSignal<number, ReadonlySet<TipoDoPonto>>({
    source: () => this.evolucao().lider.id,
    computation: () => new Set(),
  });

  protected alternar(tipo: TipoDoPonto): void {
    this.abertos.update((atual) => {
      const novos = new Set(atual);
      if (!novos.delete(tipo)) novos.add(tipo);
      return novos;
    });
  }

  /** "4 min cada, em média · 7 no celular". */
  protected readonly textoDoTempo = computed(() => {
    const n = this.avaliacoes()?.numeros;
    if (!n || !n.tentativas) return '';
    const partes = n.tempoMedio === null ? [] : [`${duracaoDe(n.tempoMedio)} cada, em média`];
    partes.push(
      n.noCelular === n.tentativas
        ? 'todas no celular'
        : n.noCelular
          ? `${numero(n.noCelular)} no celular`
          : 'todas no computador',
    );
    return partes.join(' · ');
  });

  /** O PDF das avaliações (imprimir, abrir, baixar). */
  protected readonly pdf = new PdfDoRelatorio<AvaliacoesDoLider>({
    lider: () => this.evolucao().lider.id,
    montar: () => this.avaliacoes() as AvaliacoesDoLider,
    chave: (a) => JSON.stringify(a),
    imprimir: (a) => this.impressao.imprimir(impressoDasAvaliacoes(a, new Date())),
    gerar: (a) =>
      this.impressao.gerarPdf(impressoDasAvaliacoes(a, new Date()), this.dados.urlDoRelatorioPdf()),
    oQue: () => `as avaliações de ${this.primeiro()}`,
    avisar: (texto) => this.dados.avisar(texto),
    janela: () => this.documento.defaultView,
  });

  /** A planilha acabou de baixar: o botão confirma por alguns segundos. */
  protected readonly baixou = linkedSignal({
    source: () => this.evolucao().lider.id,
    computation: () => false,
  });
  private relogioDoDownload: ReturnType<typeof setTimeout> | undefined;

  protected readonly anuncio = computed(() => {
    const p = this.primeiro();
    const estado = this.pdf.estado();
    if (estado === 'gerando') return `Gerando o PDF das avaliações de ${p}…`;
    if (estado === 'baixado') return `Avaliações de ${p} baixadas em PDF.`;
    return this.baixou() ? `Avaliações de ${p} baixadas em Excel.` : '';
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.pdf.parar();
      clearTimeout(this.relogioDoDownload);
    });
  }

  protected plural(n: number, um: string, varios: string): string {
    return `${numero(n)} ${n === 1 ? um : varios}`;
  }

  protected porcento(parte: number): string {
    return `${Math.round(parte * 100)}%`;
  }

  /** A mais recente primeiro. */
  protected maisRecentes(m: AvaliacaoDoModulo): Tentativa[] {
    return [...m.tentativas].reverse();
  }

  protected pontosDaTrilha(m: AvaliacaoDoModulo): string {
    const n = m.tentativas.length;
    return m.tentativas.map((t, i) => `${xDaTentativa(i, n)},${yDaNota(t.nota)}`).join(' ');
  }

  /** Para o leitor de tela: "Notas das tentativas: 6,0, 6,7 e 9,0. Passa com 7,0." */
  protected descricaoDaTrilha(m: AvaliacaoDoModulo): string {
    const notas = m.tentativas.map((t) => textoDaNota(t.nota));
    const lista =
      notas.length > 1 ? `${notas.slice(0, -1).join(', ')} e ${notas.at(-1)}` : (notas[0] ?? '');
    return `Notas das tentativas, da primeira à última: ${lista}. Passa com 7,0.`;
  }

  protected baixarPlanilha(): void {
    const a = this.avaliacoes();
    if (!a) return;
    salvarBlob(planilhaDasAvaliacoes(a), nomeDaPlanilhaDasAvaliacoes(a));
    clearTimeout(this.relogioDoDownload);
    this.baixou.set(true);
    this.relogioDoDownload = setTimeout(() => this.baixou.set(false), 4000);
  }
}
