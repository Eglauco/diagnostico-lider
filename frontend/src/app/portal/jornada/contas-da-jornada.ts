import { numero } from '../../compartilhado/formatos';
import { Aula, aulasDe, emAlta, Modulo, Titulo } from '../catalogo';
import { META_PADRAO, MetaDaSemana, Pausa, Progresso, revendo } from '../portal-estado';
import { JornadaDoServidor, NotaDoServidor } from './dados-da-jornada';

/**
 * As contas da Minha jornada, puras (a tela e os testes usam as mesmas): os dias e as semanas de
 * estudo, a meta da semana, os horários, as notas módulo a módulo e o próximo passo. O tempo de estudo
 * é o tempo assistindo às aulas somado ao das avaliações. As semanas são as do calendário, de segunda
 * a domingo, no horário de Brasília.
 */

// ---------------------------------------------------------------- datas (Brasília)

const DIA = 86_400_000;
const FUSO = 'America/Sao_Paulo';
const DATA_EM_BRASILIA = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const HORA_EM_BRASILIA = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSO,
  hour: '2-digit',
  hourCycle: 'h23',
});

/** Os dias de AAAA-MM-DD (meio-dia UTC: sem horário de verão no caminho). */
const diaDe = (iso: string) =>
  Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DIA;

/** A data (AAAA-MM-DD) de tantos dias antes de hoje (negativo: depois). */
export const dataDiasAtras = (hoje: string, dias: number) =>
  new Date((diaDe(hoje) - dias) * DIA).toISOString().slice(0, 10);

/** Quantos dias de uma data a outra (AAAA-MM-DD). */
export const diasEntre = (de: string, ate: string) => Math.round(diaDe(ate) - diaDe(de));

/** Quantos dias antes de hoje (em Brasília) foi este instante. Nunca negativo. */
export function diasAtras(instante: string | number, hoje: string): number {
  return Math.max(0, Math.round(diaDe(hoje) - diaDe(DATA_EM_BRASILIA.format(new Date(instante)))));
}

/** O dia da semana (0: segunda … 6: domingo) de tantos dias atrás. */
export const diaDaSemana = (atras: number, hoje: string) =>
  (new Date((diaDe(hoje) - atras) * DIA).getUTCDay() + 6) % 7;

const horaEmBrasilia = (instante: string) =>
  Number(HORA_EM_BRASILIA.format(new Date(instante))) % 24;

// ---------------------------------------------------------------- nomes e formatos

export const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
export const LETRAS_DOS_DIAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const DIAS_NO_PLURAL = [
  'às segundas',
  'às terças',
  'às quartas',
  'às quintas',
  'às sextas',
  'aos sábados',
  'aos domingos',
];

/** Os blocos do dia: os mesmos do mapa de horários que a empresa vê. */
export const BLOCOS = ['0h–6h', '6h–9h', '9h–12h', '12h–14h', '14h–18h', '18h–21h', '21h–24h'];
const PERIODOS = [
  'de madrugada',
  'cedo, antes das 9h',
  'de manhã',
  'na hora do almoço',
  'à tarde',
  'no começo da noite',
  'à noite',
];
export const blocoDaHora = (h: number) =>
  h < 6 ? 0 : h < 9 ? 1 : h < 12 ? 2 : h < 14 ? 3 : h < 18 ? 4 : h < 21 ? 5 : 6;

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

/** "9 de dezembro" (com o ano se for outro: "9 de dezembro de 2025"). */
export function dataPorExtenso(iso: string, hoje: string): string {
  const dia = Number(iso.slice(8, 10));
  const texto = `${dia === 1 ? '1º' : dia} de ${MESES[Number(iso.slice(5, 7)) - 1]}`;
  return iso.slice(0, 4) === hoje.slice(0, 4) ? texto : `${texto} de ${iso.slice(0, 4)}`;
}

/** "setembro de 2026". */
export const mesEAno = (iso: string) =>
  `${MESES[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;

/** "9/12". */
export const diaEMes = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

/** A data de um instante em Brasília (AAAA-MM-DD). */
export const dataDe = (instante: string | number) => DATA_EM_BRASILIA.format(new Date(instante));

/** "45 min", "1 h 20 min", "12 h" (de 10 horas em diante, sem os minutos). */
export function tempo(minutos: number): string {
  const m = Math.round(minutos);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const resto = m % 60;
  if (h >= 10 || !resto) return `${numero(h)} h`;
  return `${h} h ${resto} min`;
}

/** Para o leitor de tela: "1 hora e 20 minutos", "45 minutos", "nenhum minuto". */
export function tempoPorExtenso(minutos: number): string {
  const m = Math.round(minutos);
  if (m === 0) return 'nenhum minuto';
  const h = Math.floor(m / 60);
  const resto = m % 60;
  const horas = h ? `${numero(h)} ${h === 1 ? 'hora' : 'horas'}` : '';
  const mins = resto ? `${resto} ${resto === 1 ? 'minuto' : 'minutos'}` : '';
  return [horas, mins].filter(Boolean).join(' e ');
}

/** "falta" para uma unidade só ("falta 1 para 1 mês"), "faltam" para as outras quantidades. */
export const faltaOuFaltam = (quantidade: number) => (quantidade === 1 ? 'falta' : 'faltam');

/**
 * O tempo que falta, com o verbo concordando: "falta 1 min", "faltam 15 min", "falta 1 h", "faltam 1 h
 * 20 min". Com maiuscula, para abrir a frase: "Falta 1 min".
 */
export function faltaTempo(minutos: number, maiuscula = false): string {
  const m = Math.round(minutos);
  const verbo = m === 1 || m === 60 ? 'falta' : 'faltam';
  return `${maiuscula ? verbo[0].toUpperCase() + verbo.slice(1) : verbo} ${tempo(m)}`;
}

// ---------------------------------------------------------------- os dias

export interface DiaDaJornada {
  /** Dias atrás (0: hoje). */
  atras: number;
  data: string;
  /** 0: segunda … 6: domingo. */
  semana: number;
  /** O tempo de estudo do dia: as aulas e as avaliações. */
  minutos: number;
}

/** Os dias desde que a conta existe (ou da primeira atividade, se veio antes), de hoje para trás: o índice é "dias atrás". */
export function diasDaJornada(j: JornadaDoServidor): DiaDaJornada[] {
  let maisAntigo = j.desde ? diasAtras(j.desde, j.hoje) : 0;
  for (const h of j.horas) maisAntigo = Math.max(maisAntigo, h[0]);
  for (const n of j.notas) maisAntigo = Math.max(maisAntigo, diasAtras(n.em, j.hoje));
  const total = Math.min(1096, maisAntigo + 1);
  const dias: DiaDaJornada[] = Array.from({ length: total }, (_, atras) => ({
    atras,
    data: dataDiasAtras(j.hoje, atras),
    semana: diaDaSemana(atras, j.hoje),
    minutos: 0,
  }));
  for (const [atras, , segundos] of j.horas)
    if (dias[atras] && segundos > 0) dias[atras].minutos += segundos / 60;
  for (const n of j.notas) {
    const d = dias[diasAtras(n.em, j.hoje)];
    if (d) d.minutos += Math.max(0, n.segundos) / 60;
  }
  return dias;
}

/** Há quantos dias estudou pela última vez (null: nunca). */
export function diasSemEstudar(dias: DiaDaJornada[]): number | null {
  const d = dias.find((x) => x.minutos >= 0.5);
  return d ? d.atras : null;
}

// ---------------------------------------------------------------- as semanas e a meta

export type SituacaoDaSemana = 'no-ritmo' | 'abaixo' | 'pausa' | 'em-curso';

export interface SemanaDaJornada {
  /** 0: esta semana, 1: a passada… */
  k: number;
  segunda: string;
  domingo: string;
  minutos: number;
  meta: number;
  situacao: SituacaoDaSemana;
}

/** A meta que valia na semana desta segunda-feira. */
export function metaDa(metas: MetaDaSemana[], segunda: string): number {
  let meta = META_PADRAO;
  for (const m of metas) if (m.desde <= segunda) meta = m.minutos;
  return meta;
}

/** A pausa de hoje (null: sem pausa). */
export const pausaDe = (pausas: Pausa[], hoje: string) =>
  pausas.find((p) => p.de <= hoje && hoje <= p.ate) ?? null;

const tocaNaPausa = (pausas: Pausa[], de: string, ate: string) =>
  pausas.some((p) => p.de <= ate && p.ate >= de);

/** A meta conta pelo que a tela mostra: 29,6 minutos aparecem como 30 e já cumprem a meta de 30. */
export const cumpriu = (minutos: number, meta: number) => Math.round(minutos) >= meta;

/** As semanas do calendário desde a conta, da mais antiga para esta. Sem cumprir a meta, a semana em pausa não conta contra. */
export function semanasDaJornada(
  dias: DiaDaJornada[],
  hoje: string,
  metas: MetaDaSemana[],
  pausas: Pausa[],
): SemanaDaJornada[] {
  const w = diaDaSemana(0, hoje);
  const quantas = Math.max(1, Math.floor((dias.length - 1 - w + 6) / 7) + 1);
  const semanas: SemanaDaJornada[] = [];
  for (let k = quantas - 1; k >= 0; k--) {
    const daSegunda = w + 7 * k;
    let minutos = 0;
    for (let a = Math.max(0, daSegunda - 6); a <= daSegunda; a++) minutos += dias[a]?.minutos ?? 0;
    const segunda = dataDiasAtras(hoje, daSegunda);
    const domingo = dataDiasAtras(hoje, daSegunda - 6);
    const meta = metaDa(metas, segunda);
    const pausa = tocaNaPausa(pausas, segunda, domingo);
    const situacao: SituacaoDaSemana = cumpriu(minutos, meta)
      ? 'no-ritmo'
      : pausa
        ? 'pausa'
        : k === 0
          ? 'em-curso'
          : 'abaixo';
    semanas.push({ k, segunda, domingo, minutos, meta, situacao });
  }
  return semanas;
}

/** Os marcos das semanas no ritmo: um mês, um trimestre, um semestre, um ano, dois anos. */
export const MARCOS = [4, 12, 26, 52, 104];

export interface Constancia {
  /** As semanas em que cumpriu a meta (nunca zera: a semana que falta só não soma). */
  noRitmo: number;
  /** As semanas que já terminaram e contam (sem as de pausa). */
  contadas: number;
  proximoMarco: number | null;
  ultimoMarco: number | null;
}

export function constancia(semanas: SemanaDaJornada[]): Constancia {
  const noRitmo = semanas.filter((s) => s.situacao === 'no-ritmo').length;
  return {
    noRitmo,
    contadas: semanas.filter((s) => s.situacao === 'no-ritmo' || s.situacao === 'abaixo').length,
    proximoMarco: MARCOS.find((m) => m > noRitmo) ?? null,
    ultimoMarco: [...MARCOS].reverse().find((m) => m <= noRitmo) ?? null,
  };
}

export interface DiaDaSemanaAtual {
  letra: string;
  nome: string;
  data: string;
  minutos: number;
  hoje: boolean;
  futuro: boolean;
}

export interface SemanaAtual {
  dias: DiaDaSemanaAtual[];
  minutos: number;
  meta: number;
  cumprida: boolean;
  faltam: number;
  /** De 0 a 1, para a barra. */
  fracao: number;
  /** Os dias que ainda faltam, contando hoje (domingo: 1). */
  diasQueFaltam: number;
  pausa: Pausa | null;
}

export function semanaAtual(
  dias: DiaDaJornada[],
  hoje: string,
  metas: MetaDaSemana[],
  pausas: Pausa[],
): SemanaAtual {
  const w = diaDaSemana(0, hoje);
  const lista: DiaDaSemanaAtual[] = DIAS.map((nome, i) => {
    const atras = w - i;
    return {
      letra: LETRAS_DOS_DIAS[i],
      nome,
      data: dataDiasAtras(hoje, atras),
      minutos: atras >= 0 ? (dias[atras]?.minutos ?? 0) : 0,
      hoje: atras === 0,
      futuro: atras < 0,
    };
  });
  const minutos = lista.reduce((t, d) => t + d.minutos, 0);
  const meta = metaDa(metas, dataDiasAtras(hoje, w));
  return {
    dias: lista,
    minutos,
    meta,
    cumprida: cumpriu(minutos, meta),
    faltam: Math.max(0, meta - Math.round(minutos)),
    fracao: Math.min(1, minutos / meta),
    diasQueFaltam: 7 - w,
    pausa: pausaDe(pausas, hoje),
  };
}

// ---------------------------------------------------------------- os horários

export interface Horarios {
  /** Minutos por bloco do dia (linhas, BLOCOS) e dia da semana (colunas, de segunda a domingo). */
  minutos: number[][];
  maximo: number;
  total: number;
  pico: { dia: number; bloco: number } | null;
  /** A hora cheia em que mais estudou no dia do pico (para sugerir o horário). */
  horaDoPico: number | null;
  /** Os dias em que estudou dentro do período. */
  diasComEstudo: number;
}

/** Quando estudou nos últimos `periodo` dias (contando hoje), pelo horário de Brasília. */
export function horariosDaJornada(
  j: JornadaDoServidor,
  dias: DiaDaJornada[],
  periodo = 84,
): Horarios {
  const minutos = BLOCOS.map(() => Array<number>(7).fill(0));
  const porHora = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const somar = (atras: number, hora: number, m: number) => {
    if (atras < 0 || atras >= periodo || !(m > 0)) return;
    const dia = diaDaSemana(atras, j.hoje);
    minutos[blocoDaHora(hora)][dia] += m;
    porHora[dia][hora] += m;
  };
  for (const [atras, hora, segundos] of j.horas) somar(atras, hora, segundos / 60);
  for (const n of j.notas) somar(diasAtras(n.em, j.hoje), horaEmBrasilia(n.em), n.segundos / 60);
  let pico: { dia: number; bloco: number } | null = null;
  minutos.forEach((linha, bloco) =>
    linha.forEach((m, dia) => {
      if (m > 0 && (!pico || m > minutos[pico.bloco][pico.dia])) pico = { dia, bloco };
    }),
  );
  const achado = pico as { dia: number; bloco: number } | null;
  let horaDoPico: number | null = null;
  if (achado) {
    const horas = porHora[achado.dia];
    horas.forEach((m, h) => {
      if (
        blocoDaHora(h) === achado.bloco &&
        m > 0 &&
        (horaDoPico === null || m > horas[horaDoPico])
      )
        horaDoPico = h;
    });
  }
  const todos = minutos.flat();
  return {
    minutos,
    maximo: Math.max(1, ...todos),
    total: todos.reduce((t, m) => t + m, 0),
    pico: achado,
    horaDoPico,
    diasComEstudo: dias.slice(0, periodo).filter((d) => d.minutos >= 0.5).length,
  };
}

/** "Você estuda mais às terças, de manhã" (null: ainda pouco para dizer). */
export function fraseDoRitmo(h: Horarios): string | null {
  if (!h.pico || h.total < 45 || h.diasComEstudo < 3) return null;
  return `Você estuda mais ${DIAS_NO_PLURAL[h.pico.dia]}, ${PERIODOS[h.pico.bloco]}`;
}

/** "na terça, das 9h às 12h" (o dia e o bloco). */
export function textoDoBloco(dia: number, bloco: number): string {
  const [de, ate] = BLOCOS[bloco].split('–');
  return `${dia >= 5 ? 'no' : 'na'} ${DIAS[dia].toLocaleLowerCase('pt-BR')}, das ${de} às ${ate}`;
}

/** O nível de 0 a 4 de uma célula do mapa (0: nada; 1: até 15 min; 2: até 30; 3: até 1 h; 4: mais). */
export function nivelDoHorario(minutos: number): number {
  return minutos < 0.5 ? 0 : minutos <= 15 ? 1 : minutos <= 30 ? 2 : minutos <= 60 ? 3 : 4;
}

export const NIVEIS_DO_MAPA = ['Nada', 'Até 15 min', '15 a 30 min', '30 min a 1 h', 'Mais de 1 h'];

// ---------------------------------------------------------------- as notas

export const NOTA_PARA_PASSAR = 7;
const NOTA = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** De 0 a 10, com uma casa. */
export const notaDe = (acertos: number, total: number) =>
  total > 0 ? Math.round((acertos * 100) / total) / 10 : 0;
export const textoDaNota = (nota: number) => NOTA.format(nota);

export interface ModuloAvaliado {
  titulo: Titulo;
  modulo: Modulo;
  tentativas: NotaDoServidor[];
  primeira: number;
  melhor: number;
  ultima: number;
  melhorEm: string;
  ultimaEm: string;
  passou: boolean;
}

export interface ModuloSemNota {
  titulo: Titulo;
  modulo: Modulo;
}

export interface AvaliacoesDaJornada {
  /** Os módulos com nota, o de tentativa mais recente primeiro. */
  modulos: ModuloAvaliado[];
  /** Abaixo de 7,0 na melhor tentativa, a menor nota primeiro. */
  paraRever: ModuloAvaliado[];
  /** Assistiu ao módulo inteiro e ainda não fez a avaliação. */
  semNota: ModuloSemNota[];
  passaram: number;
}

/** Os módulos que a pessoa já assistiu inteiros (no concluído, todos). */
export function modulosAssistidos(t: Titulo, p: Progresso | null): Modulo[] {
  const modulos = t.modulos ?? [];
  if (!p) return [];
  if (p.concluido) return modulos;
  const aulas = aulasDe(t);
  const i = aulas.findIndex((a) => a.id === p.aula);
  if (i < 0) return [];
  const vistas = new Set(aulas.slice(0, i).map((a) => a.id));
  if (p.duracao > 0 && p.segundos >= p.duracao - 1) vistas.add(aulas[i].id);
  return modulos.filter((m) => m.aulas.length > 0 && m.aulas.every((a) => vistas.has(a.id)));
}

export function avaliacoesDaJornada(
  notas: NotaDoServidor[],
  tituloDe: (id: string) => Titulo | null,
  progresso: Record<string, Progresso>,
): AvaliacoesDaJornada {
  const porModulo = new Map<string, NotaDoServidor[]>();
  for (const n of notas) {
    const chave = `${n.conteudo}:${n.modulo}`;
    porModulo.set(chave, [...(porModulo.get(chave) ?? []), n]);
  }
  const modulos: ModuloAvaliado[] = [];
  for (const [chave, tentativas] of porModulo) {
    const [conteudo, numeroDoModulo] = chave.split(':');
    const titulo = tituloDe(conteudo);
    const modulo = titulo?.modulos?.find((m) => m.numero === Number(numeroDoModulo));
    if (!titulo || !modulo) continue;
    const ordem = [...tentativas].sort((a, b) => a.em.localeCompare(b.em));
    const notasDoModulo = ordem.map((t) => notaDe(t.acertos, t.total));
    const melhor = Math.max(...notasDoModulo);
    const indiceDaMelhor = notasDoModulo.indexOf(melhor);
    modulos.push({
      titulo,
      modulo,
      tentativas: ordem,
      primeira: notasDoModulo[0],
      melhor,
      ultima: notasDoModulo[notasDoModulo.length - 1],
      melhorEm: ordem[indiceDaMelhor].em,
      ultimaEm: ordem[ordem.length - 1].em,
      passou: melhor >= NOTA_PARA_PASSAR,
    });
  }
  modulos.sort((a, b) => b.ultimaEm.localeCompare(a.ultimaEm));
  const semNota: ModuloSemNota[] = [];
  for (const [id, p] of Object.entries(progresso)) {
    const titulo = tituloDe(id);
    if (!titulo) continue;
    for (const modulo of modulosAssistidos(titulo, p)) {
      if (modulo.perguntas?.length && !porModulo.has(`${id}:${modulo.numero}`))
        semNota.push({ titulo, modulo });
    }
  }
  return {
    modulos,
    paraRever: modulos.filter((m) => !m.passou).sort((a, b) => a.melhor - b.melhor),
    semNota,
    passaram: modulos.filter((m) => m.passou).length,
  };
}

// ---------------------------------------------------------------- o próximo passo

export type ProximoPasso =
  | {
      tipo: 'continuar';
      titulo: Titulo;
      aula: Aula | null;
      fracao: number;
      faltam: number;
      revendo: boolean;
    }
  | { tipo: 'avaliacao'; titulo: Titulo; modulo: Modulo; melhor: number | null }
  | { tipo: 'indicado'; titulo: Titulo; em: string }
  | { tipo: 'diagnostico'; titulo: Titulo; dimensao: string }
  | { tipo: 'sugestao'; titulo: Titulo };

const duracaoDaAula = (a: Aula) => a.segundos ?? a.minutos * 60;

/** Quanto falta de um título (minutos) e a parte já vista (0 a 1), pelo ponto em que a pessoa parou. */
export function quantoFalta(
  t: Titulo,
  p: Progresso | null,
): { faltam: number; fracao: number; aula: Aula | null } {
  const aulas = aulasDe(t);
  const total = aulas.reduce((s, a) => s + duracaoDaAula(a), 0);
  if (!p || !aulas.length || total <= 0)
    return { faltam: Math.round(total / 60), fracao: 0, aula: aulas[0] ?? null };
  const i = Math.max(
    0,
    aulas.findIndex((a) => a.id === p.aula),
  );
  const daAtual = Math.min(duracaoDaAula(aulas[i]), Math.max(0, p.segundos));
  const antes = aulas.slice(0, i).reduce((s, a) => s + duracaoDaAula(a), 0);
  const visto = antes + daAtual;
  return {
    faltam: Math.max(1, Math.round((total - visto) / 60)),
    fracao: Math.min(1, visto / total),
    aula: aulas[i],
  };
}

export interface EntradaDoPasso {
  continuar: Titulo[];
  progresso: Record<string, Progresso>;
  avaliacoes: AvaliacoesDaJornada;
  indicacoes: { titulo: Titulo; em: string }[];
  /** Os títulos dos temas da dimensão mais fraca do diagnóstico (vazio: sem diagnóstico). */
  daDimensao: Titulo[];
  dimensao: string | null;
  disponiveis: Titulo[];
}

/**
 * O próximo passo e os dois de depois, nesta ordem: o conteúdo em andamento mais recente; a avaliação
 * de um módulo já assistido (sem nota ou abaixo de 7,0); o que o gestor indicou; o que o diagnóstico
 * pede (a dimensão mais fraca); o mais visto do portal. Nunca o mesmo título duas vezes.
 */
export function proximosPassos(e: EntradaDoPasso): ProximoPasso[] {
  const passos: ProximoPasso[] = [];
  const usados = new Set<string>();
  const comecou = (t: Titulo) => !!e.progresso[t.id];
  const juntar = (p: ProximoPasso) => {
    if (usados.has(p.titulo.id) || passos.length >= 3) return;
    usados.add(p.titulo.id);
    passos.push(p);
  };
  for (const t of e.continuar.slice(0, 1)) {
    const p = e.progresso[t.id] ?? null;
    juntar({ tipo: 'continuar', titulo: t, ...quantoFalta(t, p), revendo: !!p && revendo(p) });
  }
  for (const s of e.avaliacoes.semNota)
    juntar({ tipo: 'avaliacao', titulo: s.titulo, modulo: s.modulo, melhor: null });
  for (const r of e.avaliacoes.paraRever)
    juntar({ tipo: 'avaliacao', titulo: r.titulo, modulo: r.modulo, melhor: r.melhor });
  for (const i of e.indicacoes)
    if (!comecou(i.titulo)) juntar({ tipo: 'indicado', titulo: i.titulo, em: i.em });
  if (e.dimensao) {
    for (const t of emAlta(
      e.daDimensao.filter((x) => !comecou(x)),
      3,
    ))
      juntar({ tipo: 'diagnostico', titulo: t, dimensao: e.dimensao });
  }
  for (const t of emAlta(
    e.disponiveis.filter((x) => !comecou(x)),
    3,
  ))
    juntar({ tipo: 'sugestao', titulo: t });
  return passos;
}

// ---------------------------------------------------------------- a curva

/** As cores das faixas no fundo escuro (texto com contraste AA sobre a superfície do portal). */
export const FAIXA_NO_ESCURO: Record<string, { cor: string; nome: string }> = {
  TRAVADA: { cor: '#F27C8C', nome: 'Travada' },
  PLATO: { cor: '#E8A53D', nome: 'Platô' },
  ASCENSAO: { cor: '#45D38F', nome: 'Ascensão' },
};

/** De quanto em quanto tempo refazer o diagnóstico para ver a evolução (3 meses). */
export const DIAS_PARA_MEDIR_DE_NOVO = 90;
