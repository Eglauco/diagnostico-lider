import { computed, inject, Injectable, signal, Signal } from '@angular/core';

import { titulo as tituloPorId } from '../../portal/catalogo';
import { primeiroNome, PainelRh, ResultadoRh } from '../rh-api';
import { acoesDoCopiloto, ContextoDoCopiloto, FazDoCopiloto, FocoDaIndicacao, perguntasDoCopiloto, resumoDoCopiloto, Secao } from './copiloto';
import { dimensaoMaisFraca, EvolucaoDoLider, evolucaoDoGrupo, evolucaoDoLider, ORDEM_SITUACAO, resumoDoTime, SituacaoNoPortal, soma } from './dados-exemplo';
import { extrasDoLider, Mentoria, novoCheckIn, RISCOS, valeParaOLider } from './dados-lider';
import {
  agendaDoTime,
  avaliacoesDoTime,
  competenciasDoTime,
  dataPorExtenso,
  desafiosDoTime,
  horariosDoTime,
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
import { IndicacoesRh, PedidoDeMensagem, TipoDeMensagem } from './mensagens-portal';

export type Periodo = 7 | 30 | 90;
export const SEMANAS_DO_PERIODO: Record<Periodo, number> = { 7: 1, 30: 4, 90: 12 };

export type AbaDoLider = 'uso' | 'pdi' | 'competencias' | 'conquistas';

export type Filtro = 'todos' | 'atencao' | 'risco' | 'semConta' | 'ritmo' | 'acelerando';
export type Ordem = 'atencao' | 'horas' | 'pontos' | 'plano' | 'nome';

const NO_FILTRO: Record<Filtro, (l: LiderCompleto) => boolean> = {
  todos: () => true,
  atencao: (l) => l.e.situacao === 'PAROU' || l.e.situacao === 'DESACELEROU',
  risco: (l) => l.x.risco?.nivel === 'alto' || l.x.risco?.nivel === 'medio',
  semConta: (l) => l.e.situacao === 'SEM_CONTA',
  ritmo: (l) => l.e.situacao === 'EM_RITMO',
  acelerando: (l) => l.e.situacao === 'ACELERANDO',
};

const plano = (e: EvolucaoDoLider) => (e.contaHa === null ? -1 : e.plano.feitos / e.plano.total);

interface Fontes {
  painel: Signal<PainelRh>;
  resultado: Signal<ResultadoRh | undefined>;
  empresaId: Signal<number>;
}

/**
 * Tudo o que as seções da aba Desenvolvimento compartilham: os líderes com o uso de exemplo, o filtro
 * de período e cargo, os números de cada seção, as folhas abertas (mensagem, indicar, pauta, PDF) e
 * as escolhas do gestor. Uma instância por aba (fica nos providers do componente da aba).
 */
@Injectable()
export class DadosDaAba {
  private readonly escolhasRh = inject(EscolhasRh);
  readonly indicacoes = inject(IndicacoesRh);

  private readonly fontes = signal<Fontes | null>(null);

  ligar(fontes: Fontes): void {
    this.fontes.set(fontes);
  }

  readonly painel = computed(() => this.fontes()!.painel());
  readonly empresaId = computed(() => this.fontes()?.empresaId() ?? 0);
  private readonly dados = computed(() => this.fontes()?.resultado()?.dados ?? null);

  // ---------------------------------------------------------------- filtro do topo
  readonly periodo = signal<Periodo>(30);
  readonly semanas = computed(() => SEMANAS_DO_PERIODO[this.periodo()]);
  readonly cargo = signal<string | null>(null);

  // ---------------------------------------------------------------- os líderes
  readonly escolhas = this.escolhasRh.atual;
  readonly obrigatorias = computed(() => obrigatoriasAtivas(this.escolhas().obrigatorias));
  readonly metaMinutos = computed(() => this.escolhas().metaMinutos ?? 120);

  private readonly daEmpresa = computed(() => this.painel().participacao.grupos.flatMap((g) => g.lideres));

  /** Quem respondeu o diagnóstico (o portal libera para eles), com o uso e o resto de exemplo. */
  readonly todos = computed<LiderCompleto[]>(() => {
    const empresa = this.empresaId();
    const obrigatorias = this.obrigatorias();
    const escolhas = this.escolhas();
    return this.daEmpresa()
      .filter((l) => l.situacao === 'RESPONDEU')
      .map((lider) => {
        const valem = obrigatorias.filter((o) => !o.cargo || o.cargo === lider.cargo).map((o) => ({ titulo: o.titulo, desdeHa: o.desdeHa }));
        const e = evolucaoDoLider(empresa, lider, valem);
        return { e, x: extrasDoLider(empresa, e, obrigatorias, escolhas) };
      });
  });
  readonly cargos = computed(() =>
    [...new Set(this.todos().flatMap((l) => (l.e.lider.cargo ? [l.e.lider.cargo] : [])))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
  );
  /** Os líderes do cargo escolhido (todos, sem cargo escolhido). */
  readonly linhas = computed(() => {
    const cargo = this.cargo();
    return cargo === null ? this.todos() : this.todos().filter((l) => l.e.lider.cargo === cargo);
  });
  readonly evolucoes = computed(() => this.linhas().map((l) => l.e));
  private readonly semDiagnostico = computed(() => {
    const cargo = this.cargo();
    return this.daEmpresa().filter((l) => l.situacao !== 'RESPONDEU' && (cargo === null || l.cargo === cargo)).length;
  });

  readonly resumo = computed(() => resumoDoTime(this.evolucoes(), this.semDiagnostico()));
  readonly grupo = computed(() => evolucaoDoGrupo(this.empresaId(), this.resumo().refizeram, this.dados()));
  readonly dimensaoFraca = computed(() => dimensaoMaisFraca(this.dados()));
  readonly parteDaFraca = computed(() => this.resumo().porDimensao.find((d) => d.nome === this.dimensaoFraca())?.parte ?? 0);

  /** O período escolhido e o anterior (para comparar; não há anterior para 90 dias). */
  readonly noPeriodo = computed(() => {
    const k = this.semanas();
    const comAcesso = this.evolucoes().filter((e) => e.contaHa !== null);
    const minutos = (e: EvolucaoDoLider, desloc: number) => soma(e.semanas.slice(12 - k - desloc, 12 - desloc));
    return {
      comAcesso: comAcesso.length,
      ativos: comAcesso.filter((e) => minutos(e, 0) > 0).length,
      ativosAntes: k < 12 ? comAcesso.filter((e) => minutos(e, k) > 0).length : null,
      minutos: soma(comAcesso.map((e) => minutos(e, 0))),
      minutosAntes: k < 12 ? soma(comAcesso.map((e) => minutos(e, k))) : null,
      concluidas: soma(comAcesso.map((e) => e.trilhas.filter((t) => t.concluidaHa !== null && t.concluidaHa < k * 7).length)),
    };
  });
  readonly minutosNoPeriodo = (e: EvolucaoDoLider) => soma(e.semanas.slice(12 - this.semanas()));

  // ---------------------------------------------------------------- as seções
  readonly obrigatoriasDoTime = computed(() => obrigatoriasDoTime(this.linhas(), this.obrigatorias()));
  readonly meta = computed(() => metaDoMes(this.linhas(), this.metaMinutos()));
  readonly pdi = computed(() => pdiDoTime(this.linhas()));
  readonly competencias = computed(() => competenciasDoTime(this.linhas()));
  readonly lacunas = computed(() => maioresLacunas(this.competencias()));
  readonly ranking = computed(() => ranking(this.linhas(), this.semanas()));
  readonly niveis = computed(() => niveisDoTime(this.linhas()));
  readonly medalhas = computed(() => medalhasRecentes(this.linhas(), this.semanas() * 7));
  readonly agenda = computed(() => agendaDoTime(this.linhas()));
  readonly regras = computed(() => situacaoDasRegras(this.linhas(), this.obrigatoriasDoTime(), this.agenda()));
  readonly avaliacoes = computed(() => avaliacoesDoTime(this.linhas()));
  readonly desafios = computed(() => desafiosDoTime(this.linhas()));
  readonly pesquisa = computed(() => pesquisaDoTime(this.linhas(), this.empresaId()));
  readonly impacto = computed(() => impactoDoTime(this.linhas(), this.empresaId()));
  readonly trilhas = computed(() => ondeParam(this.linhas()));
  readonly horarios = computed(() => horariosDoTime(this.linhas(), this.semanas(), this.empresaId()));
  readonly podemParar = computed(() =>
    this.linhas()
      .flatMap((l) => (l.x.risco && l.x.risco.nivel !== 'baixo' ? [{ e: l.e, risco: l.x.risco }] : []))
      .sort((a, b) => b.risco.valor - a.risco.valor),
  );

  private readonly contexto = computed<ContextoDoCopiloto>(() => ({
    linhas: this.linhas(),
    resumo: this.resumo(),
    podemParar: this.podemParar(),
    desafios: this.desafios(),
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
    const opcoes: { valor: Filtro; texto: string; total: number }[] = [
      { valor: 'todos', texto: 'Todos', total: todos.length },
      { valor: 'atencao', texto: 'Precisam de atenção', total: conta('atencao') },
      { valor: 'risco', texto: 'Podem parar', total: conta('risco') },
      { valor: 'semConta', texto: 'Sem acesso', total: conta('semConta') },
      { valor: 'ritmo', texto: 'Em ritmo', total: conta('ritmo') },
      { valor: 'acelerando', texto: 'Acelerando', total: conta('acelerando') },
    ];
    return opcoes.filter((o) => o.valor === 'todos' || o.total > 0);
  });
  readonly lista = computed(() => {
    const termo = this.busca().trim().toLocaleLowerCase('pt-BR');
    const filtro = NO_FILTRO[this.filtro()];
    const ordem = this.ordem();
    const pontos = new Map(this.ranking().map((r) => [r.e.lider.id, r.pontos]));
    return this.linhas()
      .filter((l) => filtro(l) && (!termo || l.e.lider.nome.toLocaleLowerCase('pt-BR').includes(termo)))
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

  /** O sinal mais importante de um líder na linha da lista (um só, para não virar ruído). */
  sinalDe(l: LiderCompleto): { texto: string; fundo: string; cor: string } | null {
    if (l.x.risco?.nivel === 'alto') return { texto: 'Pode parar', fundo: RISCOS.alto.fundo, cor: RISCOS.alto.texto };
    if (l.x.obrigatorias.some((o) => o.estado === 'atrasado')) return { texto: 'Prazo atrasado', fundo: '#FBF0DC', cor: '#855300' };
    if (l.x.desafio?.estado === 'aguardando') return { texto: 'Desafio para validar', fundo: 'var(--color-nevoa)', cor: 'var(--color-abeto)' };
    if (l.x.pdi?.estado === 'atrasado') return { texto: 'PDI atrasado', fundo: '#FBF0DC', cor: '#855300' };
    return null;
  }

  // ---------------------------------------------------------------- o líder aberto
  readonly liderAberto = signal<number | null>(null);
  readonly aberto = computed(() => this.todos().find((l) => l.e.lider.id === this.liderAberto()) ?? null);
  readonly abaDoLider = signal<AbaDoLider>('uso');
  /** Passar de líder segue a lista que está na tela (ou todos, se o aberto saiu dela). */
  readonly sequencia = computed(() => {
    const id = this.liderAberto();
    const lista = this.lista();
    return lista.some((l) => l.e.lider.id === id) ? lista : this.todos();
  });
  readonly indiceAberto = computed(() => this.sequencia().findIndex((l) => l.e.lider.id === this.liderAberto()));

  // ---------------------------------------------------------------- folhas e avisos
  readonly pedido = signal<PedidoDeMensagem | null>(null);
  readonly indicando = signal<{ lideres: EvolucaoDoLider[]; foco: FocoDaIndicacao | null } | null>(null);
  readonly imprimindo = signal<{ lider: EvolucaoDoLider | null } | null>(null);
  private readonly pautaDe = signal<number | null>(null);
  readonly pauta = computed(() => this.todos().find((l) => l.e.lider.id === this.pautaDe()) ?? null);
  readonly novaObrigatoria = signal(false);
  readonly resumoSemanal = signal(false);
  readonly aviso = signal<{ texto: string; desfazer: (() => void) | null } | null>(null);
  private relogioDoAviso: ReturnType<typeof setTimeout> | undefined;

  /** Ligados pela aba: abrir um líder e trocar de seção mudam o endereço (o "voltar" funciona). */
  aoAbrirLider: (id: number) => void = () => undefined;
  aoIrPara: (secao: Secao, ancora?: string) => void = () => undefined;

  abrirLider(id: number, aba: AbaDoLider = 'uso'): void {
    this.abaDoLider.set(aba);
    if (this.liderAberto() !== id) this.aoAbrirLider(id);
  }

  irPara(secao: Secao, ancora?: string): void {
    this.aoIrPara(secao, ancora);
  }

  escrever(tipo: TipoDeMensagem, lideres: EvolucaoDoLider[], extra: Partial<PedidoDeMensagem> = {}): void {
    if (!lideres.length) return;
    if (tipo === 'indicar') this.indicar(lideres);
    else this.pedido.set({ ...extra, tipo, lideres });
  }

  indicar(lideres: EvolucaoDoLider[], foco: FocoDaIndicacao | null = null): void {
    if (lideres.length) this.indicando.set({ lideres, foco });
  }

  convidarParaMentoria(m: Mentoria, lideres: EvolucaoDoLider[]): void {
    this.escrever('mentoria', lideres, {
      mentoria: { titulo: m.titulo, mentor: m.mentor, quando: `${dataPorExtenso(m.emDias, true)}, às ${m.hora}`, resumo: m.resumo },
    });
  }

  fazer(f: FazDoCopiloto): void {
    if (f.tipo === 'secao') this.irPara(f.secao, f.ancora);
    else if (f.tipo === 'indicar') this.indicar(f.lideres, f.foco ?? null);
    else if (f.mensagem === 'mentoria' && f.mentoria) this.convidarParaMentoria(f.mentoria, f.lideres);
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
    return this.escolhas().regras?.[id] ?? (id === 'resumo' ? true : (REGRAS.find((r) => r.id === id)?.padrao ?? false));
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
    this.mudar((e) => ({ ...e, obrigatorias: [...atuais.filter((o) => o.tituloId !== tituloId), { tituloId, desde: isoEm(0), prazo, cargo }] }));
    this.avisar(`${tituloPorId(tituloId)?.nome ?? 'A trilha'} agora é obrigatória${cargo ? ` para ${cargo}` : ''}`, this.desfazendo(antes));
  }

  removerObrigatoria(tituloId: string): void {
    const antes = this.escolhas();
    const atuais = antes.obrigatorias ?? obrigatoriasDeExemplo();
    this.mudar((e) => ({ ...e, obrigatorias: atuais.filter((o) => o.tituloId !== tituloId) }));
    this.avisar(`${tituloPorId(tituloId)?.nome ?? 'A trilha'} deixou de ser obrigatória`, this.desfazendo(antes));
  }

  marcarAcao(id: string, feita: boolean): void {
    this.mudar((e) => ({ ...e, acoes: { ...e.acoes, [id]: feita } }));
  }

  registrarCheckIn(liderId: number, humor: Humor, nota: string): void {
    const antes = this.escolhas();
    this.mudar((e) => ({ ...e, checkins: { ...e.checkins, [liderId]: [...(e.checkins?.[liderId] ?? []), novoCheckIn(humor, nota)] } }));
    this.avisar('Check-in registrado. O próximo fica para daqui a 2 semanas.', this.desfazendo(antes));
  }

  decidirDesafio(l: LiderCompleto, estado: 'validado' | 'ajuste', comentario: string): void {
    if (!l.x.desafio) return;
    const antes = this.escolhas();
    const id = l.x.desafio.id;
    this.mudar((e) => ({ ...e, desafios: { ...e.desafios, [id]: { estado, quando: Date.now(), comentario } } }));
    const nome = primeiroNome(l.e.lider.nome);
    this.avisar(estado === 'validado' ? `Desafio de ${nome} validado: +100 pontos para ${nome}` : `Pedido de ajuste guardado para ${nome}`, this.desfazendo(antes));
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
