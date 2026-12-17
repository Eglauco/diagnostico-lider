import { HttpClient } from '@angular/common/http';
import { computed, DOCUMENT, inject, Injectable, signal, Signal, TemplateRef } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { disponivel, Titulo } from '../../portal/catalogo';
import { tituloDeExemplo } from '../../portal/catalogo-exemplo';
import { registrarExemplos, registrarImagens } from '../../portal/imagens';
import { API_RH, LiderRh, PainelRh, ResultadoRh } from '../rh-api';
import {
  acoesDoCopiloto,
  ContextoDoCopiloto,
  FazDoCopiloto,
  FocoDaIndicacao,
  perguntasDoCopiloto,
  resumoDoCopiloto,
  Secao,
} from './copiloto';
import {
  dimensaoMaisFraca,
  EvolucaoDoLider,
  evolucaoDoGrupo,
  evolucaoDoLider,
  ORDEM_SITUACAO,
  resumoDoTime,
  SituacaoNoPortal,
  soma,
} from './dados-exemplo';
import { extrasDoLider, Mentoria, novoCheckIn, RISCOS, valeParaOLider } from './dados-lider';
import {
  agendaDoTime,
  avaliacoesDoTime,
  competenciasDoTime,
  dataPorExtenso,
  IdRegra,
  impactoDoTime,
  isoEm,
  LiderCompleto,
  maioresLacunas,
  medalhasRecentes,
  metaDoMes,
  niveisDoTime,
  obrigatoriasAtivas,
  obrigatoriasDeExemplo,
  obrigatoriasDoTime,
  ondeParam,
  pdiDoTime,
  pesquisaDoTime,
  ranking,
  REGRAS,
  situacaoDasRegras,
} from './dados-time';
import { EscolhasDaEmpresa, EscolhasRh, Humor } from './escolhas-rh';
import { AvaliacoesDoServidor } from './avaliacoes-do-lider';
import { ConteudoDoServidor } from './conteudo-na-equipe';
import { HistoricoDoServidor } from './historico-do-lider';
import { IndicacoesRh, PedidoDeMensagem, TipoDeMensagem } from './mensagens-portal';
import { LojaDaEmpresa, RankingDoGrupo, RankingDoLider } from './ranking-e-store';
import {
  acessou,
  conteudosDoTime,
  evolucaoReal,
  horarioDe,
  minutosEntre,
  riscoPeloUso,
  UsoDaEmpresa,
} from './uso-real';

export type Periodo = 7 | 30 | 90;
export const SEMANAS_DO_PERIODO: Record<Periodo, number> = { 7: 1, 30: 4, 90: 12 };

/** As abas do painel de um líder. A ficha (contato, diagnóstico e portal de verdade) só existe no painel do administrador. */
export type AbaDoLider =
  'ficha' | 'conteudos' | 'avaliacoes' | 'ritmo' | 'pdi' | 'competencias' | 'conquistas';

/** As abas do painel de um conteúdo. A de avaliações só aparece no conteúdo que tem avaliação nos módulos. */
export type AbaDoConteudo = 'visao' | 'aulas' | 'lideres' | 'avaliacoes';

export type Filtro = 'todos' | 'atencao' | 'risco' | 'semConta' | 'ritmo' | 'acelerando';
export type Ordem = 'atencao' | 'horas' | 'pontos' | 'plano' | 'nome';

/** O nome de cada filtro da lista de líderes: os botões da tela e o PDF. */
export const NOMES_DOS_FILTROS: Record<Filtro, string> = {
  todos: 'Todos',
  atencao: 'Precisam de atenção',
  risco: 'Podem parar',
  semConta: 'Sem acesso',
  ritmo: 'Em ritmo',
  acelerando: 'Acelerando',
};

/** O nome de cada ordem da lista, como no seletor da tela (secao-lideres.html), para o PDF. */
export const NOMES_DAS_ORDENS: Record<Ordem, string> = {
  atencao: 'Atenção primeiro',
  horas: 'Mais tempo no portal',
  pontos: 'Mais pontos (exemplo)',
  plano: 'Mais plano feito (exemplo)',
  nome: 'Nome',
};

const NO_FILTRO: Record<Filtro, (l: LiderCompleto) => boolean> = {
  todos: () => true,
  atencao: (l) => l.e.situacao === 'PAROU' || l.e.situacao === 'DESACELEROU',
  // "Podem parar" é o risco alto, como o selo "Pode parar" da linha e o copiloto (o médio fica na ficha).
  risco: (l) => l.x.risco?.nivel === 'alto',
  semConta: (l) => l.e.situacao === 'SEM_CONTA',
  ritmo: (l) => l.e.situacao === 'EM_RITMO',
  acelerando: (l) => l.e.situacao === 'ACELERANDO',
};

const plano = (e: EvolucaoDoLider) => (e.contaHa === null ? -1 : e.plano.feitos / e.plano.total);

/**
 * A comunidade dos líderes da empresa no mês corrente, do dia 1º até agora (GET …/desenvolvimento/comunidade). Cada
 * número só vem com 5 ou mais; null quer dizer "menos de 5" (nunca zero). Nunca vêm textos, nomes ou denúncias.
 */
export interface ComunidadeDaEmpresa {
  /** "dezembro de 2026". */
  mes: string;
  /** Os líderes que entraram na comunidade (aceitaram os combinados). */
  lideres: number | null;
  /** Os que escreveram, responderam ou reagiram no mês. */
  ativos: number | null;
  /** Os posts do mês, sem a Pergunta de segunda. */
  conversas: number | null;
  /** Os posts do mês ligados a um conteúdo da plataforma. */
  sobreConteudos: number | null;
  /** As perguntas ao mentor que os líderes da empresa fizeram nas aulas no mês, e quantas já têm resposta. */
  perguntas: number | null;
  respondidas: number | null;
  /** Os 5 conteúdos mais conversados no mês, cada um com 5 conversas ou mais. */
  conteudos: { nome: string; conversas: number }[];
}

/** Quem abre a aba: o gestor (com as ações) ou o painel do administrador (só olha; cada líder ganha a ficha). */
export type ModoDaAba = 'gestor' | 'painel';

/** O que o painel do administrador mostra no topo do painel de cada líder (o líder vai no contexto). */
export type FichaDoPainel = TemplateRef<{ $implicit: LiderRh }>;

interface Fontes {
  painel: Signal<PainelRh>;
  resultado: Signal<ResultadoRh | undefined>;
  empresaId: Signal<number>;
  modo?: Signal<ModoDaAba>;
  fichaDoLider?: Signal<FichaDoPainel | null>;
}

/**
 * Tudo o que as seções da aba Desenvolvimento compartilham: os líderes com o uso de verdade, o filtro
 * de período e cargo, os números de cada seção, as folhas abertas (mensagem, indicar, pauta, PDF) e
 * as escolhas do gestor. Uma instância por aba (fica nos providers do componente da aba).
 */
@Injectable()
export class DadosDaAba {
  private readonly escolhasRh = inject(EscolhasRh);
  private readonly http = inject(HttpClient);
  private readonly documento = inject(DOCUMENT);
  readonly indicacoes = inject(IndicacoesRh);

  private readonly fontes = signal<Fontes | null>(null);

  ligar(fontes: Fontes): void {
    this.fontes.set(fontes);
  }

  readonly painel = computed(() => this.fontes()!.painel());
  readonly empresaId = computed(() => this.fontes()?.empresaId() ?? 0);
  /**
   * No painel do administrador, a aba só mostra: as ações do gestor (lembrar, indicar, validar,
   * PDI, regras e metas) somem, porque são dele e ficam no aparelho dele.
   */
  readonly doPainel = computed(() => this.fontes()?.modo?.() === 'painel');
  /** Onde o servidor gera o relatório de um líder em PDF (o do gestor ou o do painel). */
  readonly urlDoRelatorioPdf = computed(() => {
    const id = this.empresaId();
    return this.doPainel()
      ? `/api/admin/empresas/${id}/desenvolvimento/relatorio.pdf`
      : `${API_RH}/empresas/${id}/desenvolvimento/relatorio.pdf`;
  });
  readonly fichaDoLider = computed(() => this.fontes()?.fichaDoLider?.() ?? null);
  private readonly dados = computed(() => this.fontes()?.resultado()?.dados ?? null);

  // ---------------------------------------------------------------- o uso de verdade do portal
  /** O uso dos líderes no Portal do Líder (null enquanto a primeira leitura não chega). */
  readonly uso = signal<UsoDaEmpresa | null>(null);
  readonly carregando = signal(false);
  readonly falhou = signal(false);
  private leitura = 0;
  /** Hoje em Brasília, pelo servidor (as contas de "dias atrás" partem dele). */
  readonly hoje = computed(() => this.uso()?.hoje ?? isoEm(0));
  private readonly titulosPorId = computed(
    () => new Map((this.uso()?.catalogo.titulos ?? []).map((t) => [t.id, t])),
  );
  /** As categorias que têm conteúdo no portal, na ordem do painel (as regras dos pontos e o indicar usam). */
  readonly categorias = computed(() => {
    const titulos = this.uso()?.catalogo.titulos ?? [];
    return (this.uso()?.catalogo.categorias ?? []).filter((c) =>
      titulos.some((t) => t.categoria === c.id),
    );
  });
  /** Os títulos do portal que já dá para assistir (os mesmos que o líder vê). */
  readonly titulosDoPortal = computed(() =>
    (this.uso()?.catalogo.titulos ?? []).filter(disponivel),
  );
  readonly tituloPorId = (id: string): Titulo | null => this.titulosPorId().get(id) ?? null;
  /** O nome da dimensão do diagnóstico de cada tema (o painel liga os temas às dimensões). */
  private readonly dimensaoDoTema = computed(() => {
    const nomes = new Map((this.uso()?.dimensoes ?? []).map((d) => [d.codigo, d.nome]));
    return new Map(
      (this.uso()?.catalogo.temas ?? []).flatMap((t) =>
        t.dimensao && nomes.has(t.dimensao) ? [[t.nome, nomes.get(t.dimensao)!]] : [],
      ),
    );
  });
  /** A dimensão que um título trabalha (pelo primeiro tema dele ligado a uma dimensão). */
  readonly dimensaoDoTitulo = (t: Titulo): string | null => {
    const porTema = this.dimensaoDoTema();
    return t.temas.map((tema) => porTema.get(tema)).find((d) => !!d) ?? null;
  };

  // ---------------------------------------------------------------- o histórico de cada líder
  /**
   * O histórico de um líder (até 3 anos), lido quando o painel dele pede: um por líder, guardado por 2
   * minutos (passar de líder e voltar não lê de novo; o Portal do Gestor se atualiza a cada minuto).
   */
  private readonly historicos = new Map<
    number,
    { quando: number; leitura: Promise<HistoricoDoServidor> }
  >();

  historicoDe(liderId: number): Promise<HistoricoDoServidor> {
    const guardado = this.historicos.get(liderId);
    if (guardado && Date.now() - guardado.quando < 2 * 60_000) return guardado.leitura;
    const id = this.empresaId();
    const base = this.doPainel() ? `/api/admin/empresas/${id}` : `${API_RH}/empresas/${id}`;
    const leitura = firstValueFrom(
      this.http.get<HistoricoDoServidor>(`${base}/desenvolvimento/lideres/${liderId}/historico`),
    );
    const novo = { quando: Date.now(), leitura };
    this.historicos.set(liderId, novo);
    // Falhou: a próxima vez tenta de novo.
    leitura.catch(() => this.historicos.get(liderId) === novo && this.historicos.delete(liderId));
    return leitura;
  }

  /**
   * As tentativas das avaliações dos módulos de um líder, lidas quando a aba Avaliações abre: guardadas
   * por 2 minutos, como o histórico. O gestor recebe só as notas; o painel do administrador, também as
   * respostas, pergunta a pergunta.
   */
  private readonly tentativas = new Map<
    number,
    { quando: number; leitura: Promise<AvaliacoesDoServidor> }
  >();

  avaliacoesDe(liderId: number): Promise<AvaliacoesDoServidor> {
    const guardado = this.tentativas.get(liderId);
    if (guardado && Date.now() - guardado.quando < 2 * 60_000) return guardado.leitura;
    const id = this.empresaId();
    const base = this.doPainel() ? `/api/admin/empresas/${id}` : `${API_RH}/empresas/${id}`;
    const leitura = firstValueFrom(
      this.http.get<AvaliacoesDoServidor>(`${base}/desenvolvimento/lideres/${liderId}/avaliacoes`),
    );
    const novo = { quando: Date.now(), leitura };
    this.tentativas.set(liderId, novo);
    leitura.catch(() => this.tentativas.get(liderId) === novo && this.tentativas.delete(liderId));
    return leitura;
  }

  /**
   * Um conteúdo na equipe, lido quando o painel dele abre: quando cada líder começou, o tempo em cada
   * aula desde sempre e as notas das avaliações (no painel do administrador, também as respostas da 1ª
   * tentativa e as perguntas com o gabarito). Guardado por 2 minutos, como o histórico.
   */
  private readonly detalhes = new Map<
    string,
    { quando: number; leitura: Promise<ConteudoDoServidor> }
  >();

  detalheDoConteudo(conteudo: string): Promise<ConteudoDoServidor> {
    const guardado = this.detalhes.get(conteudo);
    if (guardado && Date.now() - guardado.quando < 2 * 60_000) return guardado.leitura;
    const id = this.empresaId();
    const base = this.doPainel() ? `/api/admin/empresas/${id}` : `${API_RH}/empresas/${id}`;
    const leitura = firstValueFrom(
      this.http.get<ConteudoDoServidor>(
        `${base}/desenvolvimento/conteudos/${encodeURIComponent(conteudo)}`,
      ),
    );
    const novo = { quando: Date.now(), leitura };
    this.detalhes.set(conteudo, novo);
    leitura.catch(() => this.detalhes.get(conteudo) === novo && this.detalhes.delete(conteudo));
    return leitura;
  }

  // ---------------------------------------------------------------- o ranking e a Store de verdade
  /** O endereço da empresa na API: o do Portal do Gestor ou o do painel do administrador. */
  readonly baseDaEmpresa = computed(() => {
    const id = this.empresaId();
    return this.doPainel() ? `/api/admin/empresas/${id}` : `${API_RH}/empresas/${id}`;
  });
  /**
   * O mês que a seção Ranking mostra (null: o atual). Quem abre um líder dali vê a aba Conquistas no
   * mesmo mês; a seção volta para null quando sai da tela.
   */
  readonly mesDoRanking = signal<string | null>(null);
  /** As leituras do ranking e da Store, guardadas por 1 minuto (trocar de mês e voltar não lê de novo). */
  private readonly doRanking = new Map<string, { quando: number; leitura: Promise<unknown> }>();

  private lerGuardado<T>(caminho: string): Promise<T> {
    const url = `${this.baseDaEmpresa()}/desenvolvimento/${caminho}`;
    const guardado = this.doRanking.get(url);
    if (guardado && Date.now() - guardado.quando < 60_000) return guardado.leitura as Promise<T>;
    const leitura = firstValueFrom(this.http.get<T>(url));
    const novo = { quando: Date.now(), leitura };
    this.doRanking.set(url, novo);
    // Falhou: a próxima vez tenta de novo.
    leitura.catch(() => this.doRanking.get(url) === novo && this.doRanking.delete(url));
    return leitura;
  }

  /** O ranking da empresa num mês (null: o atual), com o nome de todos. */
  rankingDoGrupo(mes: string | null): Promise<RankingDoGrupo> {
    return this.lerGuardado<RankingDoGrupo>(
      `ranking${mes ? `?mes=${encodeURIComponent(mes)}` : ''}`,
    );
  }

  /** Um líder no ranking num mês (null: o atual): o dia a dia, o histórico, os créditos e as trocas. */
  rankingDoLider(liderId: number, mes: string | null): Promise<RankingDoLider> {
    return this.lerGuardado<RankingDoLider>(
      `ranking/lideres/${liderId}${mes ? `?mes=${encodeURIComponent(mes)}` : ''}`,
    );
  }

  /** A Store na empresa: os créditos, os itens mais trocados, cada líder e as trocas. */
  lojaDaEmpresa(): Promise<LojaDaEmpresa> {
    return this.lerGuardado<LojaDaEmpresa>('store');
  }

  /** A comunidade dos líderes da empresa no mês corrente: só números de grupos com 5 ou mais. */
  comunidadeDaEmpresa(): Promise<ComunidadeDaEmpresa> {
    return this.lerGuardado<ComunidadeDaEmpresa>('comunidade');
  }

  /** Lê (ou relê) o uso: o gestor pela página dele; o painel do administrador, pelo /api/admin. */
  async carregarUso(): Promise<void> {
    const id = this.empresaId();
    if (!id) return;
    const leitura = ++this.leitura;
    this.carregando.set(true);
    this.falhou.set(false);
    const url = this.doPainel()
      ? `/api/admin/empresas/${id}/desenvolvimento/uso`
      : `${API_RH}/empresas/${id}/desenvolvimento`;
    try {
      const uso = await firstValueFrom(this.http.get<UsoDaEmpresa>(url));
      if (leitura !== this.leitura) return;
      registrarImagens(uso.catalogo.imagens ?? [], this.documento);
      registrarExemplos(uso.catalogo.titulos ?? []);
      this.indicacoes.usar(this.doPainel() ? null : `${API_RH}/empresas/${id}`, uso.lideres);
      this.uso.set(uso);
    } catch {
      if (leitura === this.leitura) this.falhou.set(true);
    } finally {
      if (leitura === this.leitura) this.carregando.set(false);
    }
  }

  // ---------------------------------------------------------------- filtro do topo
  readonly periodo = signal<Periodo>(30);
  readonly semanas = computed(() => SEMANAS_DO_PERIODO[this.periodo()]);
  readonly cargo = signal<string | null>(null);

  // ---------------------------------------------------------------- os líderes
  readonly escolhas = this.escolhasRh.atual;
  readonly obrigatorias = computed(() => obrigatoriasAtivas(this.escolhas().obrigatorias));
  readonly metaMinutos = computed(() => this.escolhas().metaMinutos ?? 120);

  private readonly daEmpresa = computed(() =>
    this.painel().participacao.grupos.flatMap((g) => g.lideres),
  );

  /**
   * Quem respondeu o diagnóstico (o portal libera para eles): o uso de verdade (e), e os blocos que
   * ainda não medem (PDI, competências, pontos, medalhas, avaliações) do exemplo de sempre
   * (x), com o horário e o risco de parar já pelo uso de verdade.
   */
  readonly todos = computed<LiderCompleto[]>(() => {
    const empresa = this.empresaId();
    const obrigatorias = this.obrigatorias();
    const escolhas = this.escolhas();
    const uso = this.uso();
    const hoje = this.hoje();
    const porId = new Map((uso?.lideres ?? []).map((l) => [l.id, l]));
    return this.daEmpresa()
      .filter((l) => l.situacao === 'RESPONDEU')
      .map((lider) => {
        const valem = obrigatorias
          .filter((o) => !o.cargo || o.cargo === lider.cargo)
          .map((o) => ({ titulo: o.titulo, desdeHa: o.desdeHa }));
        const exemplo = evolucaoDoLider(empresa, lider, valem);
        const e = evolucaoReal(
          lider,
          porId.get(lider.id),
          hoje,
          uso?.conteudos ?? [],
          this.tituloPorId,
          uso?.catalogo.categorias ?? [],
          exemplo,
        );
        const x = {
          ...extrasDoLider(empresa, exemplo, obrigatorias, escolhas),
          horario: horarioDe(e, hoje),
          risco: riscoPeloUso(e),
        };
        return { e, x };
      });
  });
  readonly cargos = computed(() =>
    [...new Set(this.todos().flatMap((l) => (l.e.lider.cargo ? [l.e.lider.cargo] : [])))].sort(
      (a, b) => a.localeCompare(b, 'pt-BR'),
    ),
  );
  /** Os líderes do cargo escolhido (todos, sem cargo escolhido). */
  readonly linhas = computed(() => {
    const cargo = this.cargo();
    return cargo === null ? this.todos() : this.todos().filter((l) => l.e.lider.cargo === cargo);
  });
  readonly evolucoes = computed(() => this.linhas().map((l) => l.e));
  private readonly semDiagnostico = computed(() => {
    const cargo = this.cargo();
    return this.daEmpresa().filter(
      (l) => l.situacao !== 'RESPONDEU' && (cargo === null || l.cargo === cargo),
    ).length;
  });

  /** O que o time assistiu no período: os mais vistos, as dimensões, os horários e os aparelhos. */
  readonly conteudosDoTime = computed(() =>
    conteudosDoTime(
      this.evolucoes(),
      this.periodo(),
      this.hoje(),
      this.tituloPorId,
      this.dimensaoDoTitulo,
      (this.uso()?.dimensoes ?? []).map((d) => d.nome),
    ),
  );
  readonly resumo = computed(() =>
    resumoDoTime(this.evolucoes(), this.semDiagnostico(), this.conteudosDoTime()),
  );
  readonly grupo = computed(() =>
    evolucaoDoGrupo(this.empresaId(), this.resumo().refizeram, this.dados()),
  );
  readonly dimensaoFraca = computed(() => dimensaoMaisFraca(this.dados()));
  readonly parteDaFraca = computed(
    () => this.resumo().porDimensao.find((d) => d.nome === this.dimensaoFraca())?.parte ?? 0,
  );

  /**
   * O período escolhido (os dias exatos: 7, 30 ou 90) e o anterior, do mesmo tamanho, para comparar
   * (não há anterior para 90 dias: o servidor manda 91). Ativo: esteve no portal no período.
   */
  readonly noPeriodo = computed(() => {
    const dias = this.periodo();
    const comAnterior = dias < 90;
    const comAcesso = this.evolucoes().filter((e) => e.contaHa !== null);
    return {
      comAcesso: comAcesso.length,
      ativos: comAcesso.filter((e) => acessou(e, 0, dias)).length,
      ativosAntes: comAnterior ? comAcesso.filter((e) => acessou(e, dias, 2 * dias)).length : null,
      minutos: Math.round(soma(comAcesso.map((e) => minutosEntre(e, 0, dias)))),
      minutosAntes: comAnterior
        ? Math.round(soma(comAcesso.map((e) => minutosEntre(e, dias, 2 * dias))))
        : null,
      concluidas: soma(
        comAcesso.map(
          (e) => e.conteudos.filter((t) => t.concluidoHa !== null && t.concluidoHa < dias).length,
        ),
      ),
    };
  });
  readonly minutosNoPeriodo = (e: EvolucaoDoLider) =>
    Math.round(minutosEntre(e, 0, this.periodo()));

  // ---------------------------------------------------------------- as seções
  readonly obrigatoriasDoTime = computed(() =>
    obrigatoriasDoTime(this.linhas(), this.obrigatorias()),
  );
  readonly meta = computed(() => metaDoMes(this.linhas(), this.metaMinutos()));
  readonly pdi = computed(() => pdiDoTime(this.linhas()));
  readonly competencias = computed(() => competenciasDoTime(this.linhas()));
  readonly lacunas = computed(() => maioresLacunas(this.competencias()));
  readonly ranking = computed(() => ranking(this.linhas(), this.semanas()));
  readonly niveis = computed(() => niveisDoTime(this.linhas()));
  readonly medalhas = computed(() => medalhasRecentes(this.linhas(), this.semanas() * 7));
  readonly agenda = computed(() => agendaDoTime(this.linhas()));
  readonly regras = computed(() =>
    situacaoDasRegras(this.linhas(), this.obrigatoriasDoTime(), this.agenda()),
  );
  readonly avaliacoes = computed(() => avaliacoesDoTime(this.linhas()));
  readonly pesquisa = computed(() => pesquisaDoTime(this.linhas(), this.empresaId()));
  readonly impacto = computed(() => impactoDoTime(this.linhas(), this.empresaId()));
  readonly conteudos = computed(() => ondeParam(this.linhas()));
  readonly horarios = computed(() => this.conteudosDoTime().horarios);
  readonly podemParar = computed(() =>
    this.linhas()
      .flatMap((l) =>
        l.x.risco && l.x.risco.nivel !== 'baixo' ? [{ e: l.e, risco: l.x.risco }] : [],
      )
      .sort((a, b) => b.risco.valor - a.risco.valor),
  );

  private readonly contexto = computed<ContextoDoCopiloto>(() => ({
    linhas: this.linhas(),
    resumo: this.resumo(),
    podemParar: this.podemParar(),
    obrigatorias: this.obrigatoriasDoTime(),
    pdi: this.pdi(),
    agenda: this.agenda(),
    lacunas: this.lacunas(),
    avaliacoes: this.avaliacoes(),
    pesquisa: this.pesquisa(),
    impacto: this.impacto(),
    dimensaoFraca: this.dimensaoFraca(),
    parteDaFraca: this.parteDaFraca(),
  }));
  readonly acoesDoCopiloto = computed(() => acoesDoCopiloto(this.contexto()));
  readonly resumoDoCopiloto = computed(() => resumoDoCopiloto(this.contexto()));
  readonly perguntas = computed(() => perguntasDoCopiloto(this.contexto()));

  // ---------------------------------------------------------------- a lista de líderes
  readonly filtro = signal<Filtro>('todos');
  readonly busca = signal('');
  readonly ordem = signal<Ordem>('atencao');
  readonly filtros = computed(() => {
    const todos = this.linhas();
    const conta = (f: Filtro) => todos.filter(NO_FILTRO[f]).length;
    const valores: Filtro[] = ['todos', 'atencao', 'risco', 'semConta', 'ritmo', 'acelerando'];
    return valores
      .map((valor) => ({
        valor,
        texto: NOMES_DOS_FILTROS[valor],
        total: valor === 'todos' ? todos.length : conta(valor),
      }))
      .filter((o) => o.valor === 'todos' || o.total > 0);
  });
  readonly lista = computed(() => {
    const termo = this.busca().trim().toLocaleLowerCase('pt-BR');
    const filtro = NO_FILTRO[this.filtro()];
    const ordem = this.ordem();
    const pontos = new Map(this.ranking().map((r) => [r.e.lider.id, r.pontos]));
    return this.linhas()
      .filter(
        (l) => filtro(l) && (!termo || l.e.lider.nome.toLocaleLowerCase('pt-BR').includes(termo)),
      )
      .sort((a, b) => {
        switch (ordem) {
          case 'horas':
            return this.minutosNoPeriodo(b.e) - this.minutosNoPeriodo(a.e);
          case 'pontos':
            return (pontos.get(b.e.lider.id) ?? -1) - (pontos.get(a.e.lider.id) ?? -1);
          case 'plano':
            return plano(b.e) - plano(a.e);
          case 'nome':
            return a.e.lider.nome.localeCompare(b.e.lider.nome, 'pt-BR');
          default:
            return (
              ORDEM_SITUACAO.indexOf(a.e.situacao) - ORDEM_SITUACAO.indexOf(b.e.situacao) ||
              (b.x.risco?.valor ?? 0) - (a.x.risco?.valor ?? 0) ||
              (b.e.ultimoAcessoHa ?? 0) - (a.e.ultimoAcessoHa ?? 0) ||
              a.e.lider.nome.localeCompare(b.e.lider.nome, 'pt-BR')
            );
        }
      });
  });

  /** O sinal mais importante de um líder na linha da lista: só o do uso de verdade (o risco de parar). */
  sinalDe(l: LiderCompleto): { texto: string; fundo: string; cor: string } | null {
    return l.x.risco?.nivel === 'alto'
      ? { texto: 'Pode parar', fundo: RISCOS.alto.fundo, cor: RISCOS.alto.texto }
      : null;
  }

  // ---------------------------------------------------------------- o líder aberto
  readonly liderAberto = signal<number | null>(null);
  readonly aberto = computed(
    () => this.todos().find((l) => l.e.lider.id === this.liderAberto()) ?? null,
  );
  /** A aba escolhida no painel do líder; sem escolha, a primeira (a ficha no painel do administrador, os conteúdos no do gestor). */
  readonly abaDoLider = signal<AbaDoLider | null>(null);
  readonly abaAtual = computed<AbaDoLider>(() => {
    const aba = this.abaDoLider();
    const temFicha = !!this.fichaDoLider();
    return aba === null || (aba === 'ficha' && !temFicha)
      ? temFicha
        ? 'ficha'
        : 'conteudos'
      : aba;
  });
  /**
   * Quem abre o líder pode pedir outra ordem para passar: o painel de um conteúdo pede a lista dele.
   * Vale enquanto o líder aberto estiver nela.
   */
  readonly ordemPedida = signal<readonly number[] | null>(null);
  /** Passar de líder segue a lista que está na tela (ou todos, se o aberto saiu dela). */
  readonly sequencia = computed(() => {
    const id = this.liderAberto();
    const pedida = this.ordemPedida();
    if (id !== null && pedida?.includes(id)) {
      const porId = new Map(this.todos().map((l) => [l.e.lider.id, l]));
      return pedida.flatMap((i) => porId.get(i) ?? []);
    }
    const lista = this.lista();
    return lista.some((l) => l.e.lider.id === id) ? lista : this.todos();
  });
  readonly indiceAberto = computed(() =>
    this.sequencia().findIndex((l) => l.e.lider.id === this.liderAberto()),
  );

  // ---------------------------------------------------------------- o conteúdo aberto
  readonly conteudoAberto = signal<string | null>(null);
  /** O título do conteúdo aberto (null: nenhum, ou o endereço pede um que não está no portal). */
  readonly tituloAberto = computed(() => {
    const id = this.conteudoAberto();
    return id ? this.tituloPorId(id) : null;
  });
  readonly abaDoConteudo = signal<AbaDoConteudo>('visao');
  /** Passar de conteúdo segue os cartões da seção (os que o time começou); fora deles, o aberto fica sozinho. */
  readonly sequenciaDeConteudos = computed(() => {
    const ids = this.conteudos().map((c) => c.titulo.id);
    const id = this.conteudoAberto();
    return id && !ids.includes(id) ? [id] : ids;
  });
  readonly indiceDoConteudo = computed(() =>
    this.sequenciaDeConteudos().indexOf(this.conteudoAberto() ?? ''),
  );

  // ---------------------------------------------------------------- folhas e avisos
  readonly pedido = signal<PedidoDeMensagem | null>(null);
  readonly indicando = signal<{ lideres: EvolucaoDoLider[]; foco: FocoDaIndicacao | null } | null>(
    null,
  );
  private readonly pautaDe = signal<number | null>(null);
  readonly pauta = computed(
    () => this.todos().find((l) => l.e.lider.id === this.pautaDe()) ?? null,
  );
  readonly novaObrigatoria = signal(false);
  readonly resumoSemanal = signal(false);
  readonly aviso = signal<{ texto: string; desfazer: (() => void) | null } | null>(null);
  private relogioDoAviso: ReturnType<typeof setTimeout> | undefined;
  /**
   * Onde o aviso aparece (app-aviso-da-aba): a página tem um lugar e cada folha aberta tem outro. A folha
   * deixa a página por baixo e sem toque, então vale o último lugar aberto, o da folha de cima.
   */
  private readonly lugaresDoAviso = signal<readonly object[]>([]);
  readonly lugarDoAviso = computed(() => this.lugaresDoAviso().at(-1) ?? null);

  /** Ligados pela aba: abrir um líder ou um conteúdo e trocar de seção mudam o endereço (o "voltar" funciona). */
  aoAbrirLider: (id: number) => void = () => undefined;
  aoAbrirConteudo: (id: string) => void = () => undefined;
  aoIrPara: (secao: Secao, ancora?: string) => void = () => undefined;

  abrirLider(id: number, aba: AbaDoLider | null = null): void {
    this.abaDoLider.set(aba);
    if (this.liderAberto() !== id) this.aoAbrirLider(id);
  }

  abrirConteudo(id: string, aba: AbaDoConteudo = 'visao'): void {
    this.abaDoConteudo.set(aba);
    if (this.conteudoAberto() !== id) this.aoAbrirConteudo(id);
  }

  irPara(secao: Secao, ancora?: string): void {
    this.aoIrPara(secao, ancora);
  }

  escrever(
    tipo: TipoDeMensagem,
    lideres: EvolucaoDoLider[],
    extra: Partial<PedidoDeMensagem> = {},
  ): void {
    if (!lideres.length) return;
    if (tipo === 'indicar') this.indicar(lideres);
    else this.pedido.set({ ...extra, tipo, lideres });
  }

  indicar(lideres: EvolucaoDoLider[], foco: FocoDaIndicacao | null = null): void {
    if (lideres.length) this.indicando.set({ lideres, foco });
  }

  convidarParaMentoria(m: Mentoria, lideres: EvolucaoDoLider[]): void {
    this.escrever('mentoria', lideres, {
      mentoria: {
        titulo: m.titulo,
        mentor: m.mentor,
        quando: `${dataPorExtenso(m.emDias, true)}, às ${m.hora}`,
        resumo: m.resumo,
      },
    });
  }

  fazer(f: FazDoCopiloto): void {
    if (f.tipo === 'secao') this.irPara(f.secao, f.ancora);
    else if (f.tipo === 'indicar') this.indicar(f.lideres, f.foco ?? null);
    else if (f.mensagem === 'mentoria' && f.mentoria)
      this.convidarParaMentoria(f.mentoria, f.lideres);
    else this.escrever(f.mensagem, f.lideres, { titulo: f.titulo, prazo: f.prazo });
  }

  abrirPauta(id: number): void {
    this.pautaDe.set(id);
  }

  fecharPauta(): void {
    this.pautaDe.set(null);
  }

  avisar(texto: string, desfazer: (() => void) | null = null): void {
    clearTimeout(this.relogioDoAviso);
    this.aviso.set({ texto, desfazer });
    this.relogioDoAviso = setTimeout(() => this.aviso.set(null), 6000);
  }

  /** Abre um lugar para o aviso; o da página fica sempre por baixo das folhas. Devolve o que fecha. */
  abrirLugarDoAviso(lugar: object, daPagina: boolean): () => void {
    this.lugaresDoAviso.update((l) => (daPagina ? [lugar, ...l] : [...l, lugar]));
    return () => this.lugaresDoAviso.update((l) => l.filter((x) => x !== lugar));
  }

  // ---------------------------------------------------------------- as escolhas do gestor
  private mudar(mudanca: (atual: EscolhasDaEmpresa) => EscolhasDaEmpresa): void {
    this.escolhasRh.mudar(mudanca);
  }

  private desfazendo(antes: EscolhasDaEmpresa): () => void {
    return () => {
      this.mudar(() => antes);
      this.aviso.set(null);
    };
  }

  regraLigada(id: IdRegra | 'resumo'): boolean {
    return (
      this.escolhas().regras?.[id] ??
      (id === 'resumo' ? true : (REGRAS.find((r) => r.id === id)?.padrao ?? false))
    );
  }

  alternarRegra(id: IdRegra | 'resumo'): void {
    const ligada = !this.regraLigada(id);
    this.mudar((e) => ({ ...e, regras: { ...e.regras, [id]: ligada } }));
  }

  mudarMeta(minutos: number): void {
    this.mudar((e) => ({ ...e, metaMinutos: minutos }));
  }

  adicionarObrigatoria(tituloId: string, prazo: string, cargo: string | null): void {
    const antes = this.escolhas();
    const atuais = antes.obrigatorias ?? obrigatoriasDeExemplo();
    this.mudar((e) => ({
      ...e,
      obrigatorias: [
        ...atuais.filter((o) => o.tituloId !== tituloId),
        { tituloId, desde: isoEm(0), prazo, cargo },
      ],
    }));
    this.avisar(
      `${tituloDeExemplo(tituloId)?.nome ?? 'O conteúdo'} entrou nos conteúdos obrigatórios${cargo ? ` para ${cargo}` : ''}`,
      this.desfazendo(antes),
    );
  }

  removerObrigatoria(tituloId: string): void {
    const antes = this.escolhas();
    const atuais = antes.obrigatorias ?? obrigatoriasDeExemplo();
    this.mudar((e) => ({ ...e, obrigatorias: atuais.filter((o) => o.tituloId !== tituloId) }));
    this.avisar(
      `${tituloDeExemplo(tituloId)?.nome ?? 'O conteúdo'} saiu dos conteúdos obrigatórios`,
      this.desfazendo(antes),
    );
  }

  marcarAcao(id: string, feita: boolean): void {
    this.mudar((e) => ({ ...e, acoes: { ...e.acoes, [id]: feita } }));
  }

  registrarCheckIn(liderId: number, humor: Humor, nota: string): void {
    const antes = this.escolhas();
    this.mudar((e) => ({
      ...e,
      checkins: {
        ...e.checkins,
        [liderId]: [...(e.checkins?.[liderId] ?? []), novoCheckIn(humor, nota)],
      },
    }));
    this.avisar(
      'Check-in registrado. O próximo fica para daqui a 2 semanas.',
      this.desfazendo(antes),
    );
  }

  montarPdi(liderId: number, objetivo: number): void {
    const antes = this.escolhas();
    this.mudar((e) => ({ ...e, pdis: { ...e.pdis, [liderId]: { objetivo, quando: Date.now() } } }));
    this.avisar('PDI montado. Combine as datas no próximo 1:1.', this.desfazendo(antes));
  }

  alternarRankingParaLideres(): void {
    this.mudar((e) => ({ ...e, rankingParaLideres: !e.rankingParaLideres }));
  }

  /** As obrigatórias que valem para um líder (para o painel dele). */
  obrigatoriasDe(e: EvolucaoDoLider) {
    return this.obrigatorias().filter((o) => valeParaOLider(o, e));
  }

  situacaoNaLista(s: SituacaoNoPortal): number {
    return ORDEM_SITUACAO.indexOf(s);
  }
}
