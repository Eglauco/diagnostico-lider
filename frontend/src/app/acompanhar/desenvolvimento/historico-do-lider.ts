import { numero } from '../../compartilhado/formatos';
import { BLOCOS_DO_DIA, DIAS_DA_SEMANA } from './dados-lider';
import { blocoDaHora, dataDiasAtras, diaDaSemana, diasAtras } from './uso-real';

/**
 * O histórico de um líder no Portal do Líder, para ver o uso por dia, semana, mês, semestre e ano: o
 * servidor manda as horas assistidas e as visitas desde que o líder criou o acesso (até 3 anos) e aqui
 * viram os dias, os períodos do calendário (o mês, o semestre e o ano de Brasília), as comparações com
 * o período anterior, os horários, os aparelhos e as sequências. Contas puras: a tela, o PDF e a
 * planilha usam as mesmas.
 */

/** Até onde o servidor manda (UsoDosLideres.DIAS_DO_HISTORICO): 3 anos, contando hoje. */
export const DIAS_DO_HISTORICO = 1096;

/** O que GET .../desenvolvimento/lideres/{id}/historico entrega (numa empresa e nos líderes sem empresa). */
export interface HistoricoDoServidor {
  /** Hoje em Brasília (AAAA-MM-DD). */
  hoje: string;
  /** Quando criou o acesso (null: ainda não criou). */
  desde: string | null;
  /** Os conteúdos das horas, na posição do índice delas. */
  conteudos: string[];
  /** [dias atrás, hora (0 a 23), segundos assistidos, 1 no celular ou 0 no computador, índice do conteúdo]. */
  horas: number[][];
  /** [dias atrás, hora em que começou, duração em segundos, segundos assistidos nela, 1 no celular ou 0 no computador]. */
  visitas: number[][];
}

export interface DiaDoHistorico {
  /** Dias atrás (0: hoje). */
  atras: number;
  /** AAAA-MM-DD. */
  data: string;
  /** 0: segunda … 6: domingo. */
  diaDaSemana: number;
  /** Segundos de vídeo assistidos. */
  segundos: number;
  noCelular: number;
  visitas: number;
  /** O tempo com o portal aberto (a soma das visitas), em segundos. */
  aberto: number;
  /** Os segundos assistidos dentro das visitas (o aproveitamento do tempo aberto). */
  assistidoNasVisitas: number;
  /** Esteve no portal: assistiu ou abriu. */
  acessou: boolean;
}

export type Granularidade = 'semana' | 'mes' | 'semestre' | 'ano';

export interface PeriodoDoHistorico {
  /** "2026-12", "2026-2", "2026" ou "s3" (a semana de 3 semanas atrás). */
  chave: string;
  /** "Dezembro de 2026", "2º semestre de 2026", "2026", "Esta semana". */
  nome: string;
  /** Embaixo da coluna do gráfico: "dez", "2º sem 26", "2026", "13/11". */
  curto: string;
  /** O primeiro e o último dia do período que contam (dentro do acesso e até hoje), AAAA-MM-DD. */
  inicio: string;
  fim: string;
  /** Os dias atrás do período: de `de` (o mais novo, inclusive) a `ate` (exclusive). */
  de: number;
  ate: number;
  /** Os dias que contam (do começo do acesso ou do período até hoje ou o fim dele). */
  dias: number;
  /** Os dias que o período tem no calendário (31 em dezembro, 7 na semana). */
  diasNoCalendario: number;
  /** O período de hoje (ainda não acabou). */
  atual: boolean;
  /** Começou com o acesso já criado: dá para comparar com o anterior. */
  inteiro: boolean;
  minutos: number;
  diasComAcesso: number;
  diasAssistindo: number;
  visitas: number;
  minutosAberto: number;
  /** A parte do tempo assistido no celular (null: nada assistido). */
  celular: number | null;
}

// ---------------------------------------------------------------- formatos

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
const soma = (valores: number[]) => valores.reduce((t, v) => t + v, 0);

/** "dezembro" (o mês de AAAA-MM-DD). */
export const nomeDoMes = (iso: string) => MESES[Number(iso.slice(5, 7)) - 1];

/** "45 min", "2 h 10 min", "12 h" (de 10 horas em diante, sem os minutos). */
export function tempo(minutos: number): string {
  const m = Math.round(minutos);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const resto = m % 60;
  if (h >= 10 || !resto) return `${numero(h)} h`;
  return `${h} h ${resto} min`;
}

/** "07/12/2026". */
export const dataCurta = (iso: string | null) =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—';

/** "7/12" (dia e mês, para os eixos). */
const diaEMes = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

// ---------------------------------------------------------------- os dias

/** Há quantos dias criou o acesso (null: ainda não criou). */
export function acessoHa(h: HistoricoDoServidor): number | null {
  return h.desde ? diasAtras(h.desde, h.hoje) : null;
}

/** Os dias desde que criou o acesso (até 3 anos), de hoje para trás: o tempo assistido, as visitas e se esteve no portal. */
export function diasDoHistorico(h: HistoricoDoServidor): DiaDoHistorico[] {
  const ha = acessoHa(h);
  if (ha === null) return [];
  const n = Math.min(DIAS_DO_HISTORICO, ha + 1);
  const dias: DiaDoHistorico[] = Array.from({ length: n }, (_, atras) => ({
    atras,
    data: dataDiasAtras(h.hoje, atras),
    diaDaSemana: diaDaSemana(atras, h.hoje),
    segundos: 0,
    noCelular: 0,
    visitas: 0,
    aberto: 0,
    assistidoNasVisitas: 0,
    acessou: false,
  }));
  for (const [atras, , segundos, celular] of h.horas) {
    const d = dias[atras];
    if (!d || !(segundos > 0)) continue;
    d.segundos += segundos;
    if (celular === 1) d.noCelular += segundos;
    d.acessou = true;
  }
  for (const [atras, , duracao, assistidos] of h.visitas) {
    const d = dias[atras];
    if (!d) continue;
    d.visitas++;
    d.aberto += Math.max(0, duracao);
    d.assistidoNasVisitas += Math.max(0, Math.min(assistidos, duracao));
    d.acessou = true;
  }
  return dias;
}

// ---------------------------------------------------------------- os períodos

interface Grupo {
  chave: string;
  dias: DiaDoHistorico[];
  /** O primeiro dia do período no calendário (AAAA-MM-DD) e quantos dias ele tem. */
  comeco: string;
  diasNoCalendario: number;
}

const diasDoMes = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
const bissexto = (ano: number) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;

/** A chave do período de um dia, o primeiro dia dele no calendário e quantos dias ele tem. */
function doCalendario(d: DiaDoHistorico, g: Exclude<Granularidade, 'semana'>): Omit<Grupo, 'dias'> {
  const ano = Number(d.data.slice(0, 4));
  const mes = Number(d.data.slice(5, 7));
  if (g === 'mes')
    return {
      chave: d.data.slice(0, 7),
      comeco: `${d.data.slice(0, 7)}-01`,
      diasNoCalendario: diasDoMes(ano, mes),
    };
  if (g === 'semestre') {
    const s = mes <= 6 ? 1 : 2;
    const dias = s === 1 ? 181 + (bissexto(ano) ? 1 : 0) : 184;
    return {
      chave: `${ano}-${s}`,
      comeco: `${ano}-${s === 1 ? '01' : '07'}-01`,
      diasNoCalendario: dias,
    };
  }
  return {
    chave: String(ano),
    comeco: `${ano}-01-01`,
    diasNoCalendario: bissexto(ano) ? 366 : 365,
  };
}

function nomes(g: Granularidade, chave: string, inicio: string): { nome: string; curto: string } {
  if (g === 'semana') {
    const k = Number(chave.slice(1));
    return {
      nome: k === 0 ? 'Esta semana' : k === 1 ? 'Semana passada' : `Há ${k} semanas`,
      curto: diaEMes(inicio),
    };
  }
  const ano = chave.slice(0, 4);
  if (g === 'mes') {
    const mes = nomeDoMes(inicio);
    return { nome: `${maiuscula(mes)} de ${ano}`, curto: mes.slice(0, 3) };
  }
  if (g === 'semestre') {
    const s = chave.slice(5);
    return { nome: `${s}º semestre de ${ano}`, curto: `${s}º sem ${ano.slice(2)}` };
  }
  return { nome: ano, curto: ano };
}

/**
 * Os períodos desde que criou o acesso, do mais antigo para o atual: as semanas (de 7 dias, terminando
 * hoje, como no resto da aba) ou o mês, o semestre e o ano do calendário de Brasília. O primeiro pode
 * ser só um pedaço (começou com o acesso) e o atual vai até hoje.
 */
export function periodos(dias: DiaDoHistorico[], g: Granularidade): PeriodoDoHistorico[] {
  const grupos: Grupo[] = [];
  for (let i = dias.length - 1; i >= 0; i--) {
    const d = dias[i];
    const cal: Omit<Grupo, 'dias'> =
      g === 'semana'
        ? {
            chave: `s${Math.floor(d.atras / 7)}`,
            comeco: dataDiasAtras(dias[0].data, Math.floor(d.atras / 7) * 7 + 6),
            diasNoCalendario: 7,
          }
        : doCalendario(d, g);
    const ultimo = grupos.at(-1);
    if (ultimo?.chave === cal.chave) ultimo.dias.push(d);
    else grupos.push({ ...cal, dias: [d] });
  }
  return grupos.map((grupo) => {
    const ds = grupo.dias;
    const segundos = soma(ds.map((d) => d.segundos));
    const noCelular = soma(ds.map((d) => d.noCelular));
    const inicio = ds[0].data;
    return {
      chave: grupo.chave,
      ...nomes(g, grupo.chave, g === 'semana' ? grupo.comeco : inicio),
      inicio,
      fim: ds[ds.length - 1].data,
      de: ds[ds.length - 1].atras,
      ate: ds[0].atras + 1,
      dias: ds.length,
      diasNoCalendario: grupo.diasNoCalendario,
      atual: ds[ds.length - 1].atras === 0,
      inteiro: inicio === grupo.comeco,
      minutos: segundos / 60,
      diasComAcesso: ds.filter((d) => d.acessou).length,
      diasAssistindo: ds.filter((d) => d.segundos > 0).length,
      visitas: soma(ds.map((d) => d.visitas)),
      minutosAberto: soma(ds.map((d) => d.aberto)) / 60,
      celular: segundos > 0 ? noCelular / segundos : null,
    };
  });
}

export interface Comparacao {
  /** Os minutos do período e os do anterior (no período atual, só até o mesmo ponto). */
  minutos: number;
  antes: number;
  /** +35 ou −20 (null: nada antes para comparar). */
  variacao: number | null;
  /** "contra novembro", "contra o 1º semestre de 2026, até o mesmo ponto". */
  contra: string;
}

/** O período anterior, depois de "contra" (o ano só aparece no mês quando muda). */
const CONTRA: Record<
  Granularidade,
  (anterior: PeriodoDoHistorico, atual: PeriodoDoHistorico) => string
> = {
  semana: (a) => (a.chave === 's1' ? 'a semana passada' : `a semana de ${diaEMes(a.inicio)}`),
  mes: (a, p) =>
    nomeDoMes(a.inicio) +
    (a.chave.slice(0, 4) !== p.chave.slice(0, 4) ? ` de ${a.chave.slice(0, 4)}` : ''),
  semestre: (a) => `o ${a.nome}`,
  ano: (a) => a.nome,
};

/**
 * O período contra o anterior: inteiros, os totais; o atual, só até o mesmo ponto do anterior (os
 * primeiros 7 dias de dezembro contra os 7 primeiros de novembro). Sem o anterior inteiro (o acesso
 * começou no meio dele), não compara.
 */
export function comparar(
  lista: PeriodoDoHistorico[],
  i: number,
  g: Granularidade,
  dias: DiaDoHistorico[],
): Comparacao | null {
  const p = lista[i];
  const anterior = lista[i - 1];
  if (!p || !anterior || !anterior.inteiro || !p.inteiro) return null;
  let antes = anterior.minutos;
  if (p.atual && g !== 'semana') {
    const doAnterior = dias.slice(anterior.de, anterior.ate).reverse().slice(0, p.dias);
    antes = soma(doAnterior.map((d) => d.segundos)) / 60;
  }
  const variacao = antes > 0 ? Math.round(((p.minutos - antes) / antes) * 100) : null;
  const contra = `contra ${CONTRA[g](anterior, p)}${p.atual && g !== 'semana' ? ', até o mesmo ponto' : ''}`;
  return { minutos: p.minutos, antes, variacao, contra };
}

/** "+35%", "−20%" ou "igual". */
export const textoDaVariacao = (v: number) =>
  v === 0 ? 'igual' : `${v > 0 ? '+' : '−'}${Math.abs(v)}%`;

// ---------------------------------------------------------------- dentro de um período

export interface HorariosDoPeriodo {
  /** Minutos por dia da semana (linhas, de segunda a domingo) e bloco do dia (colunas, BLOCOS_DO_DIA). */
  minutos: number[][];
  maximo: number;
  /** O dia e o bloco de mais tempo (null: nada assistido). */
  pico: { dia: number; bloco: number } | null;
  /** Minutos por dia da semana. */
  porDia: number[];
}

/** Quando assistiu entre estes dias atrás (de, inclusive, até, exclusive), pelo horário de Brasília. */
export function horariosEntre(h: HistoricoDoServidor, de: number, ate: number): HorariosDoPeriodo {
  const minutos = Array.from({ length: 7 }, () => Array<number>(BLOCOS_DO_DIA.length).fill(0));
  for (const [atras, hora, segundos] of h.horas) {
    if (atras < de || atras >= ate || !(segundos > 0)) continue;
    minutos[diaDaSemana(atras, h.hoje)][blocoDaHora(hora)] += segundos / 60;
  }
  let pico: { dia: number; bloco: number } | null = null;
  minutos.forEach((linha, dia) =>
    linha.forEach((m, bloco) => {
      if (m > 0 && (!pico || m > minutos[pico.dia][pico.bloco])) pico = { dia, bloco };
    }),
  );
  return { minutos, maximo: Math.max(1, ...minutos.flat()), pico, porDia: minutos.map(soma) };
}

/** Os conteúdos assistidos entre estes dias atrás, do de mais tempo para o de menos (minutos). */
export function conteudosEntre(
  h: HistoricoDoServidor,
  de: number,
  ate: number,
): { id: string; minutos: number }[] {
  const porConteudo = new Map<string, number>();
  for (const [atras, , segundos, , indice] of h.horas) {
    if (atras < de || atras >= ate || !(segundos > 0)) continue;
    const id = h.conteudos[indice] ?? '';
    porConteudo.set(id, (porConteudo.get(id) ?? 0) + segundos / 60);
  }
  return [...porConteudo.entries()]
    .map(([id, minutos]) => ({ id, minutos }))
    .sort((a, b) => b.minutos - a.minutos);
}

/** A hora em que mais começa as visitas entre estes dias atrás (null: nenhuma visita). */
export function horaDasVisitas(h: HistoricoDoServidor, de: number, ate: number): number | null {
  const porHora = Array<number>(24).fill(0);
  for (const [atras, hora] of h.visitas)
    if (atras >= de && atras < ate && hora >= 0 && hora < 24) porHora[hora]++;
  const maior = Math.max(...porHora);
  return maior > 0 ? porHora.indexOf(maior) : null;
}

// ---------------------------------------------------------------- constância

export interface Sequencias {
  /** Semanas seguidas assistindo, contando da atual para trás (a atual sem vídeo zera). */
  semanas: number;
  /** A maior sequência de semanas desde o começo. */
  maiorDeSemanas: number;
  /** Dias seguidos assistindo até hoje (ou até ontem, se hoje ainda não assistiu). */
  dias: number;
  maiorDeDias: number;
}

function maiorSequencia(valores: boolean[]): number {
  let maior = 0;
  let atual = 0;
  for (const v of valores) {
    atual = v ? atual + 1 : 0;
    maior = Math.max(maior, atual);
  }
  return maior;
}

/** As sequências de semanas (de 7 dias, terminando hoje) e de dias assistindo. */
export function sequencias(dias: DiaDoHistorico[]): Sequencias {
  const semanas = periodos(dias, 'semana').map((p) => p.minutos > 0);
  const assistiu = [...dias].reverse().map((d) => d.segundos > 0);
  let seguidasSemanas = 0;
  for (let i = semanas.length - 1; i >= 0 && semanas[i]; i--) seguidasSemanas++;
  let seguidosDias = 0;
  const desde = dias[0]?.segundos > 0 ? 0 : 1;
  for (let i = desde; i < dias.length && dias[i].segundos > 0; i++) seguidosDias++;
  return {
    semanas: seguidasSemanas,
    maiorDeSemanas: maiorSequencia(semanas),
    dias: seguidosDias,
    maiorDeDias: maiorSequencia(assistiu),
  };
}

/** "na quinta, das 14h às 18h" (o dia e o bloco do dia). */
export function textoDoPico(p: { dia: number; bloco: number }): string {
  const [de, ate] = BLOCOS_DO_DIA[p.bloco].split('–');
  return `${p.dia >= 5 ? 'no' : 'na'} ${DIAS_DA_SEMANA[p.dia].toLocaleLowerCase('pt-BR')}, das ${de} às ${ate}`;
}
