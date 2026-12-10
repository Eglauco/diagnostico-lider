import { numero } from '../../compartilhado/formatos';
import { Titulo } from '../../portal/catalogo';
import { primeiroNome } from '../rh-api';
import { EvolucaoDoLider, SituacaoNoPortal } from './dados-exemplo';
import { DIAS_DA_SEMANA } from './dados-lider';
import {
  acessoHa,
  Comparacao,
  comparar,
  conteudosEntre,
  DIAS_DO_HISTORICO,
  DiaDoHistorico,
  diasDoHistorico,
  Granularidade,
  HistoricoDoServidor,
  horariosEntre,
  HorariosDoPeriodo,
  nomeDoMes,
  PeriodoDoHistorico,
  periodos,
  sequencias,
  Sequencias,
  tempo,
} from './historico-do-lider';
import { SITUACOES } from './situacoes';
import { dataDiasAtras, diasAtras, DIAS_DE_USO, UsoDaEmpresa } from './uso-real';

/**
 * O ritmo de estudo de um líder (a aba Ritmo do painel dele): o período escolhido (a semana, o mês, o
 * semestre ou o ano) com os números, a comparação com o período anterior e com a mediana da empresa, o
 * dia a dia num calendário, os horários e o que assistiu; a constância e a tendência valem para o
 * histórico inteiro. A tela, o PDF e a planilha saem destas mesmas contas.
 */

/** Os nomes de cada jeito de ver: no seletor, no título do gráfico e na média. */
export const GRANULARIDADES: { id: Granularidade; nome: string; serie: string }[] = [
  { id: 'semana', nome: 'Semana', serie: 'Semana a semana' },
  { id: 'mes', nome: 'Mês', serie: 'Mês a mês' },
  { id: 'semestre', nome: 'Semestre', serie: 'Semestre a semestre' },
  { id: 'ano', nome: 'Ano', serie: 'Ano a ano' },
];

/** Quantos períodos o gráfico mostra de uma vez (o resto fica nas setas e na planilha). */
const NA_SERIE: Record<Granularidade, number> = { semana: 12, mes: 12, semestre: 6, ano: 4 };

/** Os dias de um mês médio (para a média por mês). */
const DIAS_NO_MES = 365.25 / 12;

/**
 * As faixas fixas de minutos por dia do calendário. Fixas de propósito: o mesmo verde quer dizer o mesmo
 * tempo em qualquer período (a cor não muda conforme o que está na tela).
 */
export const FAIXAS_DO_DIA = ['Nada', 'Até 15 min', '15 a 30 min', '30 min a 1 h', '1 h ou mais'];

/** A cor de cada faixa: um verde só, do claro ao escuro (no mais escuro, o número do dia vai em branco). */
export const COR_DA_FAIXA = [
  '#F5F8F6',
  'color-mix(in oklab, #1F8A5B 24%, #F5F8F6)',
  'color-mix(in oklab, #1F8A5B 48%, #F5F8F6)',
  'color-mix(in oklab, #1F8A5B 76%, #F5F8F6)',
  '#17714A',
];

export function faixaDoDia(minutos: number): number {
  if (minutos <= 0) return 0;
  if (minutos < 15) return 1;
  if (minutos < 30) return 2;
  if (minutos < 60) return 3;
  return 4;
}

/** Os horários: um verde só, do claro ao escuro pela parte do maior (os períodos têm tamanhos diferentes). */
export function corDoHorario(minutos: number, maximo: number): string {
  if (minutos <= 0) return '#F5F8F6';
  const parte = Math.min(1, minutos / Math.max(1, maximo));
  return `color-mix(in oklab, #1F8A5B ${Math.round(16 + parte * 84)}%, #F5F8F6)`;
}

// ---------------------------------------------------------------- tipos

export interface DiaDoCalendario {
  /** AAAA-MM-DD. */
  data: string;
  dia: number;
  /** 0: segunda … 6: domingo. */
  diaDaSemana: number;
  /** Antes de criar o acesso ou depois de hoje: fica apagado. */
  fora: boolean;
  hoje: boolean;
  minutos: number;
  faixa: number;
  visitas: number;
  /** Entrou e não assistiu nada (nenhuma visita com vídeo). */
  soOlhou: boolean;
  /** A parte do tempo no celular (null: nada assistido). */
  celular: number | null;
}

export interface MesDoCalendario {
  /** "2026-12". */
  chave: string;
  /** "dezembro". */
  nome: string;
  ano: string;
  /** As casas vazias antes do dia 1 (a semana começa na segunda). */
  antes: number;
  dias: DiaDoCalendario[];
  minutos: number;
  diasComVideo: number;
  /** O mês inteiro fora do acesso (antes de criar ou depois de hoje). */
  fora: boolean;
  /** O mês de hoje (ainda não acabou). */
  atual: boolean;
}

export interface NumerosDoPeriodo {
  minutos: number;
  /** Os dias que contam (do começo do acesso ou do período até hoje ou o fim dele). */
  dias: number;
  diasComAcesso: number;
  diasComVideo: number;
  /** As semanas do calendário (de segunda a domingo) com algum vídeo e quantas o período tem. */
  semanasComVideo: number;
  semanas: number;
  /** A média por dia (na semana), por semana (no mês) ou por mês (no semestre e no ano). */
  media: { minutos: number; por: 'dia' | 'semana' | 'mês' };
  visitas: number;
  /** A visita média, em minutos com o portal aberto (null: nenhuma visita). */
  visitaMedia: number | null;
  /** As visitas em que não assistiu nada: entrou e não achou o que ver (ou só olhou a lista). */
  semVideo: number;
  celular: number | null;
  concluidos: { nome: string; data: string }[];
}

/** Onde o líder fica entre os líderes da empresa no mesmo período (só com 5 ou mais na conta). */
export interface NaEmpresa {
  lideres: number;
  mediana: number;
  q1: number;
  q3: number;
  /** "Entre os 25% que mais assistiram", "Acima da mediana"… */
  texto: string;
  tom: 'bom' | 'neutro' | 'ruim';
}

export interface ConteudoNoPeriodo {
  id: string;
  nome: string;
  categoria: string;
  minutos: number;
  /** A parte do tempo do período (0 a 1). */
  parte: number;
}

export interface Tendencia {
  /** Minutos por mês nos últimos 90 dias e no último ano (ou desde o começo, se menos de um ano). */
  recente: number;
  noAno: number;
  /** +12 ou −30 (null: nada no ano para comparar). */
  variacao: number | null;
}

export interface RitmoDoLider {
  /** Hoje em Brasília (AAAA-MM-DD). */
  hoje: string;
  empresa: string;
  lider: { id: number; nome: string; primeiroNome: string; cargo: string | null; email: string };
  situacao: { codigo: SituacaoNoPortal; rotulo: string };
  /** Quando criou o acesso (AAAA-MM-DD). */
  desde: string;
  /** O acesso é mais antigo que os 3 anos que o painel mostra: o começo ficou de fora. */
  cortado: boolean;
  granularidade: Granularidade;
  periodo: PeriodoDoHistorico;
  /** O índice do período escolhido na série inteira e quantos períodos há (para as setas). */
  indice: number;
  total: number;
  comparacao: Comparacao | null;
  numeros: NumerosDoPeriodo;
  empresaNoPeriodo: NaEmpresa | null;
  /** Os períodos do gráfico (até 12, com o escolhido), do mais antigo para o mais novo. */
  serie: PeriodoDoHistorico[];
  /** A posição do escolhido na série do gráfico. */
  naSerie: number;
  /** A semana: os 7 dias; o mês, o semestre e o ano: os meses do calendário. */
  calendario: { dias: DiaDoCalendario[] | null; meses: MesDoCalendario[] };
  diaDeMaisTempo: { data: string; minutos: number } | null;
  mesDeMaisTempo: { nome: string; minutos: number } | null;
  horarios: HorariosDoPeriodo;
  conteudos: ConteudoNoPeriodo[];
  constancia: Sequencias;
  /** Só com 6 meses de acesso ou mais. */
  tendencia: Tendencia | null;
}

export interface ContextoDoRitmo {
  empresa: string;
  usoDaEmpresa: UsoDaEmpresa | null;
  tituloPorId: (id: string) => Titulo | null;
  categoriaDe: (t: Titulo) => string;
}

// ---------------------------------------------------------------- textos

const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
const soma = (valores: number[]) => valores.reduce((t, v) => t + v, 0);

/** "terça, 3 de dezembro" (com o ano quando não é o de hoje). */
export function diaPorExtenso(iso: string, hoje: string): string {
  const semana = DIAS_DA_SEMANA[diaDaSemanaDe(iso)].toLocaleLowerCase('pt-BR');
  const ano = iso.slice(0, 4) === hoje.slice(0, 4) ? '' : ` de ${iso.slice(0, 4)}`;
  return `${semana}, ${Number(iso.slice(8, 10))} de ${nomeDoMes(iso)}${ano}`;
}

/** "1 a 7 de dezembro", "28 de novembro a 4 de dezembro", "1º de jan. a 7 de dez. de 2026"… o intervalo do período. */
export function intervalo(p: PeriodoDoHistorico): string {
  const [a, b] = [p.inicio, p.fim];
  const dia = (iso: string) => (Number(iso.slice(8, 10)) === 1 ? '1º' : String(Number(iso.slice(8, 10))));
  if (a === b) return `${dia(a)} de ${nomeDoMes(a)} de ${a.slice(0, 4)}`;
  if (a.slice(0, 7) === b.slice(0, 7)) return `${dia(a)} a ${dia(b)} de ${nomeDoMes(b)} de ${b.slice(0, 4)}`;
  if (a.slice(0, 4) === b.slice(0, 4)) return `${dia(a)} de ${nomeDoMes(a)} a ${dia(b)} de ${nomeDoMes(b)} de ${b.slice(0, 4)}`;
  return `${dia(a)} de ${nomeDoMes(a)} de ${a.slice(0, 4)} a ${dia(b)} de ${nomeDoMes(b)} de ${b.slice(0, 4)}`;
}

/** "nesta semana", "na semana de 13/10 a 19/10", "em dezembro de 2026", "no 2º semestre de 2026", "em 2026". */
export function noPeriodo(p: PeriodoDoHistorico, g: Granularidade): string {
  const curta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  if (g === 'semana') return p.chave === 's0' ? 'nesta semana' : p.chave === 's1' ? 'na semana passada' : `na semana de ${curta(p.inicio)} a ${curta(p.fim)}`;
  if (g === 'semestre') return `no ${p.nome}`;
  if (g === 'mes') return `em ${p.nome.charAt(0).toLocaleLowerCase('pt-BR')}${p.nome.slice(1)}`;
  return `em ${p.nome}`;
}

/** "por semana" etc. */
export const textoDaMedia = (m: NumerosDoPeriodo['media']) => `${tempo(m.minutos)} por ${m.por}`;

/** "+35%" ou "−20%" (null: sem base). */
export const variacaoCurta = (v: number | null) => (v === null ? null : v === 0 ? 'igual' : `${v > 0 ? '+' : '−'}${Math.abs(v)}%`);

// ---------------------------------------------------------------- datas

const diaDe = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000;
const isoDoDia = (dia: number) => new Date(dia * 86_400_000).toISOString().slice(0, 10);
/** 0: segunda … 6: domingo. */
const diaDaSemanaDe = (iso: string) => (new Date(diaDe(iso) * 86_400_000).getUTCDay() + 6) % 7;
const diasNoMes = (chave: string) => new Date(Date.UTC(Number(chave.slice(0, 4)), Number(chave.slice(5, 7)), 0)).getUTCDate();

/** Os meses do calendário de um período do calendário (o mês, o semestre ou o ano). */
function mesesDe(p: PeriodoDoHistorico, g: Exclude<Granularidade, 'semana'>): string[] {
  const ano = p.chave.slice(0, 4);
  if (g === 'mes') return [p.chave];
  const de = g === 'ano' ? 1 : p.chave.endsWith('-2') ? 7 : 1;
  const n = g === 'ano' ? 12 : 6;
  return Array.from({ length: n }, (_, i) => `${ano}-${String(de + i).padStart(2, '0')}`);
}

// ---------------------------------------------------------------- a montagem

/** Os dias do histórico com as visitas em que não assistiu nada (para o calendário e a planilha). */
export interface DiasComOlhadas {
  dias: DiaDoHistorico[];
  /** Visitas sem vídeo por dias atrás. */
  semVideo: Map<number, number>;
}

export function diasComOlhadas(h: HistoricoDoServidor): DiasComOlhadas {
  const semVideo = new Map<number, number>();
  for (const [atras, , , assistidos] of h.visitas) if (!(assistidos > 0)) semVideo.set(atras, (semVideo.get(atras) ?? 0) + 1);
  return { dias: diasDoHistorico(h), semVideo };
}

/** O período que contém esta data (null: o atual); fora do histórico, o mais perto dela. */
export function indiceDaData(lista: PeriodoDoHistorico[], data: string | null): number {
  if (!lista.length) return -1;
  if (!data) return lista.length - 1;
  const i = lista.findIndex((p) => p.inicio <= data && data <= p.fim);
  if (i >= 0) return i;
  return data < lista[0].inicio ? 0 : lista.length - 1;
}

/**
 * O ritmo de um líder no período que contém a data escolhida (null: o período atual). O líder precisa
 * ter criado o acesso (o histórico vem com `desde`).
 */
export function montarRitmo(
  h: HistoricoDoServidor,
  e: EvolucaoDoLider,
  c: ContextoDoRitmo,
  g: Granularidade,
  data: string | null,
  base: DiasComOlhadas = diasComOlhadas(h),
): RitmoDoLider | null {
  const { dias, semVideo } = base;
  const ha = acessoHa(h);
  if (ha === null || !dias.length || !h.desde) return null;
  const lista = periodos(dias, g);
  const indice = indiceDaData(lista, data);
  const p = lista[indice];

  const n = NA_SERIE[g];
  const inicioDaSerie = Math.max(0, Math.min(lista.length - n, indice));
  const serie = lista.slice(inicioDaSerie, inicioDaSerie + n);

  const horarios = horariosEntre(h, p.de, p.ate);
  const conteudos = conteudosEntre(h, p.de, p.ate).map((x): ConteudoNoPeriodo => {
    const t = c.tituloPorId(x.id);
    return { id: x.id, nome: t?.nome ?? 'Conteúdo que saiu do portal', categoria: t ? c.categoriaDe(t) : '—', minutos: x.minutos, parte: p.minutos > 0 ? x.minutos / p.minutos : 0 };
  });

  const calendario = calendarioDe(h, dias, semVideo, p, g);
  const doPeriodo = dias.slice(p.de, p.ate);
  const maior = doPeriodo.reduce<DiaDoHistorico | null>((m, d) => (d.segundos > (m?.segundos ?? 0) ? d : m), null);
  const mesMaior = calendario.meses.length > 1 ? calendario.meses.reduce<MesDoCalendario | null>((m, x) => (x.minutos > (m?.minutos ?? 0) ? x : m), null) : null;

  return {
    hoje: h.hoje,
    empresa: c.empresa,
    lider: { id: e.lider.id, nome: e.lider.nome, primeiroNome: primeiroNome(e.lider.nome), cargo: e.lider.cargo, email: e.lider.email },
    situacao: { codigo: e.situacao, rotulo: SITUACOES[e.situacao].rotulo },
    desde: dataDiasAtras(h.hoje, ha),
    cortado: ha >= DIAS_DO_HISTORICO,
    granularidade: g,
    periodo: p,
    indice,
    total: lista.length,
    comparacao: comparar(lista, indice, g, dias),
    numeros: numerosDe(p, g, doPeriodo, semVideo, e, h.hoje),
    empresaNoPeriodo: naEmpresa(c.usoDaEmpresa, e.lider.id, p),
    serie,
    naSerie: indice - inicioDaSerie,
    calendario,
    diaDeMaisTempo: maior ? { data: maior.data, minutos: maior.segundos / 60 } : null,
    mesDeMaisTempo: mesMaior ? { nome: `${maiuscula(mesMaior.nome)} de ${mesMaior.ano}`, minutos: mesMaior.minutos } : null,
    horarios,
    conteudos,
    constancia: sequencias(dias),
    tendencia: tendenciaDe(dias, ha),
  };
}

function numerosDe(p: PeriodoDoHistorico, g: Granularidade, doPeriodo: DiaDoHistorico[], semVideo: Map<number, number>, e: EvolucaoDoLider, hoje: string): NumerosDoPeriodo {
  // As semanas do calendário (de segunda a domingo) que o período toca, e as que tiveram vídeo.
  const semanas = new Map<number, boolean>();
  for (const d of doPeriodo) {
    const segunda = diaDe(d.data) - d.diaDaSemana;
    semanas.set(segunda, (semanas.get(segunda) ?? false) || d.segundos > 0);
  }
  const por: NumerosDoPeriodo['media']['por'] = g === 'semana' ? 'dia' : g === 'mes' ? 'semana' : 'mês';
  const unidades = por === 'dia' ? p.dias : por === 'semana' ? p.dias / 7 : p.dias / DIAS_NO_MES;
  let olhadas = 0;
  for (let atras = p.de; atras < p.ate; atras++) olhadas += semVideo.get(atras) ?? 0;

  const dentro = (ha: number | null | undefined) => ha !== null && ha !== undefined && ha >= p.de && ha < p.ate;
  const concluidos = e.conteudos
    .filter((t) => dentro(t.concluidoHa))
    .sort((a, b) => (b.concluidoHa ?? 0) - (a.concluidoHa ?? 0))
    .map((t) => ({ nome: t.titulo.nome, data: dataDiasAtras(hoje, t.concluidoHa ?? 0) }));

  return {
    minutos: p.minutos,
    dias: p.dias,
    diasComAcesso: p.diasComAcesso,
    diasComVideo: p.diasAssistindo,
    semanasComVideo: [...semanas.values()].filter(Boolean).length,
    semanas: semanas.size,
    media: { minutos: unidades > 0 ? p.minutos / Math.max(1, unidades) : 0, por },
    visitas: p.visitas,
    visitaMedia: p.visitas ? Math.max(1, Math.round(p.minutosAberto / p.visitas)) : null,
    semVideo: olhadas,
    celular: p.celular,
    concluidos,
  };
}

function calendarioDe(h: HistoricoDoServidor, dias: DiaDoHistorico[], semVideo: Map<number, number>, p: PeriodoDoHistorico, g: Granularidade): RitmoDoLider['calendario'] {
  const porData = new Map(dias.map((d) => [d.data, d]));
  const diaDoCalendario = (data: string): DiaDoCalendario => {
    const d = porData.get(data);
    const minutos = d ? d.segundos / 60 : 0;
    return {
      data,
      dia: Number(data.slice(8, 10)),
      diaDaSemana: diaDaSemanaDe(data),
      fora: !d,
      hoje: data === h.hoje,
      minutos,
      faixa: faixaDoDia(minutos),
      visitas: d?.visitas ?? 0,
      soOlhou: !!d && d.segundos <= 0 && (semVideo.get(d.atras) ?? 0) > 0,
      celular: d && d.segundos > 0 ? d.noCelular / d.segundos : null,
    };
  };
  if (g === 'semana') {
    // Os 7 dias da semana, que termina no fim do período (a atual termina hoje; antes do acesso, apagados).
    const fim = diaDe(p.fim);
    const semana = Array.from({ length: 7 }, (_, i) => diaDoCalendario(isoDoDia(fim - 6 + i)));
    return { dias: semana, meses: [] };
  }
  const meses = mesesDe(p, g).map((chave): MesDoCalendario => {
    const n = diasNoMes(chave);
    const ds = Array.from({ length: n }, (_, i) => diaDoCalendario(`${chave}-${String(i + 1).padStart(2, '0')}`));
    return {
      chave,
      nome: nomeDoMes(`${chave}-01`),
      ano: chave.slice(0, 4),
      antes: diaDaSemanaDe(`${chave}-01`),
      dias: ds,
      minutos: soma(ds.map((d) => d.minutos)),
      diasComVideo: ds.filter((d) => d.minutos > 0).length,
      fora: ds.every((d) => d.fora),
      atual: h.hoje.slice(0, 7) === chave,
    };
  });
  return { dias: null, meses };
}

/** Os últimos 90 dias contra o último ano, por mês (só com 6 meses de acesso ou mais). */
function tendenciaDe(dias: DiaDoHistorico[], ha: number): Tendencia | null {
  if (ha < 180) return null;
  const minutos = (n: number) => soma(dias.slice(0, n).map((d) => d.segundos)) / 60;
  const noAnoDias = Math.min(365, dias.length);
  const recente = minutos(90) / (90 / DIAS_NO_MES);
  const noAno = minutos(noAnoDias) / (noAnoDias / DIAS_NO_MES);
  return { recente, noAno, variacao: noAno > 0 ? Math.round(((recente - noAno) / noAno) * 100) : null };
}

// ---------------------------------------------------------------- a empresa

function quartil(ordenados: number[], q: number): number {
  const pos = (ordenados.length - 1) * q;
  const a = Math.floor(pos);
  const b = Math.ceil(pos);
  return ordenados[a] + (ordenados[b] - ordenados[a]) * (pos - a);
}

/**
 * O líder entre os líderes da empresa no mesmo período: a mediana e os quartis do tempo assistido de
 * quem já tinha o acesso no período inteiro. Só quando o período cabe nos 91 dias que o painel tem da
 * empresa e com pelo menos 5 líderes na conta (assim ninguém fica identificável); sem ranking.
 */
export function naEmpresa(uso: UsoDaEmpresa | null, liderId: number, p: PeriodoDoHistorico): NaEmpresa | null {
  if (!uso || !p.inteiro || p.ate > DIAS_DE_USO) return null;
  const minutosDe = new Map<number, number>();
  for (const l of uso.lideres) {
    if (!l.conta || diasAtras(l.conta.desde, uso.hoje) < p.ate - 1) continue;
    let segundos = 0;
    for (const [atras, , s] of l.horas) if (atras >= p.de && atras < p.ate && s > 0) segundos += s;
    minutosDe.set(l.id, segundos / 60);
  }
  const dele = minutosDe.get(liderId);
  if (dele === undefined || minutosDe.size < 5) return null;
  const ordenados = [...minutosDe.values()].sort((a, b) => a - b);
  const mediana = quartil(ordenados, 0.5);
  const q1 = quartil(ordenados, 0.25);
  const q3 = quartil(ordenados, 0.75);
  const [texto, tom]: [string, NaEmpresa['tom']] =
    dele > q3
      ? ['Entre os 25% que mais assistiram', 'bom']
      : dele > mediana
        ? ['Acima da mediana da empresa', 'bom']
        : Math.abs(dele - mediana) < 0.5
          ? ['Na mediana da empresa', 'neutro']
          : dele >= q1
            ? ['Abaixo da mediana da empresa', 'neutro']
            : ['Entre os 25% que menos assistiram', 'ruim'];
  return { lideres: minutosDe.size, mediana, q1, q3, texto, tom };
}

// ---------------------------------------------------------------- para a planilha

export interface ConteudoNoHistorico {
  id: string;
  nome: string;
  categoria: string;
  minutos: number;
  dias: number;
  primeiro: string;
  ultimo: string;
}

/** Todo o histórico, para a planilha: os períodos de cada jeito, os horários e cada conteúdo. */
export interface HistoricoInteiro {
  semanas: PeriodoDoHistorico[];
  meses: PeriodoDoHistorico[];
  semestres: PeriodoDoHistorico[];
  anos: PeriodoDoHistorico[];
  dias: DiaDoHistorico[];
  semVideo: Map<number, number>;
  horarios: HorariosDoPeriodo;
  conteudos: ConteudoNoHistorico[];
}

export function historicoInteiro(h: HistoricoDoServidor, c: ContextoDoRitmo, base: DiasComOlhadas = diasComOlhadas(h)): HistoricoInteiro {
  const { dias, semVideo } = base;
  const porConteudo = new Map<string, { segundos: number; dias: Set<number> }>();
  for (const [atras, , segundos, , indice] of h.horas) {
    if (!(segundos > 0)) continue;
    const id = h.conteudos[indice] ?? '';
    const x = porConteudo.get(id) ?? { segundos: 0, dias: new Set<number>() };
    x.segundos += segundos;
    x.dias.add(atras);
    porConteudo.set(id, x);
  }
  const data = (atras: number) => dias[atras]?.data ?? '';
  const conteudos = [...porConteudo.entries()]
    .map(([id, x]): ConteudoNoHistorico => {
      const t = c.tituloPorId(id);
      return {
        id,
        nome: t?.nome ?? 'Conteúdo que saiu do portal',
        categoria: t ? c.categoriaDe(t) : '—',
        minutos: x.segundos / 60,
        dias: x.dias.size,
        primeiro: data(Math.max(...x.dias)),
        ultimo: data(Math.min(...x.dias)),
      };
    })
    .sort((a, b) => b.minutos - a.minutos);
  return {
    semanas: periodos(dias, 'semana'),
    meses: periodos(dias, 'mes'),
    semestres: periodos(dias, 'semestre'),
    anos: periodos(dias, 'ano'),
    dias,
    semVideo,
    horarios: horariosEntre(h, 0, DIAS_DO_HISTORICO),
    conteudos,
  };
}

// ---------------------------------------------------------------- arquivos

function slug(nome: string): string {
  return (
    nome
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'lider'
  );
}

/** "ritmo-raquel-siqueira-2026-12.pdf" (o mês), "-2026-2o-semestre", "-2026" ou "-semana-2026-12-01". */
export function nomeDoPdfDoRitmo(r: RitmoDoLider): string {
  const p = r.periodo;
  const periodo =
    r.granularidade === 'semana'
      ? `semana-${p.inicio}`
      : r.granularidade === 'semestre'
        ? `${p.chave.slice(0, 4)}-${p.chave.slice(5)}o-semestre`
        : p.chave;
  return `ritmo-${slug(r.lider.nome)}-${periodo}.pdf`;
}

/** "ritmo-raquel-siqueira-2026-12-07.xlsx" (a planilha tem o histórico inteiro: vai a data de hoje). */
export function nomeDaPlanilhaDoRitmo(r: RitmoDoLider): string {
  return `ritmo-${slug(r.lider.nome)}-${r.hoje}.xlsx`;
}

/** Como ler os números do ritmo (a tela, o fim do PDF e o fim do Resumo da planilha). */
export const COMO_LER_O_RITMO = [
  'Tempo assistido: minutos de vídeo tocando no Portal do Líder (avançar o vídeo não conta). Visita: cada vez que abriu o portal, assistindo ou não.',
  'As semanas têm 7 dias e terminam hoje; o mês, o semestre e o ano seguem o calendário. O período de hoje é comparado com o anterior até o mesmo ponto.',
  'O calendário usa faixas fixas de minutos por dia, iguais em qualquer período. Os horários vão em faixas, no horário de Brasília.',
  'A mediana da empresa só aparece nos últimos 3 meses e com 5 líderes ou mais no mesmo período, sem ranking.',
  'Use estes números para combinar a rotina de estudo com o líder, não para avaliar o desempenho dele.',
];

/** "2 de 7 dias" etc. */
export const dePara = (a: number, b: number, coisa: string) => `${numero(a)} de ${numero(b)} ${coisa}`;
