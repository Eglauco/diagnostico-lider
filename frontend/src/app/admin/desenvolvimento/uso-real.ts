import { vistasDe } from '../../portal/aulas-vistas';
import { aulasDe, Categoria, TemaDoPortal, Titulo, umVideoSo } from '../../portal/catalogo';
import type { ImagemDoCatalogo } from '../../portal/imagens';
import { LiderRh } from '../dados-rh';
import {
  categoriaDoConteudo,
  ConteudoDoLider,
  EvolucaoDoLider,
  SituacaoNoPortal,
  soma,
} from './dados-exemplo';
import { NivelDeRisco, Risco } from './dados-lider';

/**
 * O uso de verdade do Portal do Líder, como a aba Desenvolvimento mostra: o servidor manda as horas
 * assistidas e as visitas dos últimos 91 dias de cada líder (o player avisa a cada 30 segundos de
 * vídeo tocando; pular para a frente não conta) e aqui viram a situação, as semanas, os horários e
 * os conteúdos do time. As contas ficam no aparelho para o filtro de período e de cargo responder na hora.
 */

/** Os dias que o servidor manda: hoje e os 90 antes (o maior período da aba é 90 dias). */
export const DIAS_DE_USO = 91;

/** O que GET .../desenvolvimento/uso entrega (no Desenvolvimento do painel). */
export interface UsoDaEmpresa {
  /** Hoje em Brasília (AAAA-MM-DD): os "dias atrás" contam a partir dele. */
  hoje: string;
  /** Os conteúdos das horas, na posição do índice delas. */
  conteudos: string[];
  lideres: UsoDoLider[];
  catalogo: {
    titulos: Titulo[];
    imagens: ImagemDoCatalogo[];
    temas?: TemaDoPortal[];
    categorias?: Categoria[];
  };
  dimensoes: { codigo: string; nome: string }[];
}

export interface ProgressoNoPortal {
  aula: string | null;
  segundos: number | null;
  duracao: number | null;
  /** A última vez que assistiu, em milissegundos (rever um concluído também conta). */
  quando: number | null;
  /** As aulas já vistas. Os registros de antes não têm: valem as anteriores à em que está. */
  vistas?: string[] | null;
  /** Rever um concluído não tira a conclusão. */
  concluido: boolean | null;
  /** Quando concluiu pela primeira vez, em milissegundos. Os registros de antes não têm: vale o quando. */
  concluidoEm?: number | null;
}

export interface UsoDoLider {
  /** O id do líder na participação (o mesmo da lista de líderes). */
  id: number;
  /** null: ainda não criou o acesso ao portal. */
  conta: { desde: string; ultimoAcesso: string | null } | null;
  /** [dias atrás, hora (0 a 23), segundos assistidos, 1 no celular ou 0 no computador, índice do conteúdo]. */
  horas: number[][];
  /** [dias atrás, duração em segundos]. */
  visitas: number[][];
  segundosNoTotal: number;
  progresso: Record<string, ProgressoNoPortal>;
  avaliacoes: Record<string, string>;
  /** Os conteúdos que a equipe indicou, a indicação mais recente primeiro. */
  indicacoes: { conteudo: string; em: string }[];
  /** Os conteúdos que deram certificado (concluiu e, se o conteúdo tem avaliações, passou com 7,0). */
  certificados: string[];
}

/** Uma hora de vídeo de um líder, já com o conteúdo pelo endereço. */
export interface HoraAssistida {
  /** Dias atrás (0: hoje). */
  dia: number;
  hora: number;
  segundos: number;
  celular: boolean;
  conteudo: string;
}

/** O que só o uso de verdade tem (os blocos de exemplo não usam). */
export interface UsoNoPortalDoLider {
  /** Minutos assistidos em cada um dos 91 dias (0: hoje). */
  dias: number[];
  /** Os dias (dos mesmos 91) em que esteve no portal: assistiu ou abriu. */
  acessos: boolean[];
  horas: HoraAssistida[];
  /** As visitas dos 91 dias: [dias atrás, duração em segundos]. */
  visitas: number[][];
  /** "gostei", "amei" ou "nao", por conteúdo. */
  avaliacoes: Record<string, string>;
  /** O andamento em cada conteúdo que começou: a parte feita e se concluiu. */
  comecados: Record<string, { parte: number; concluido: boolean }>;
}

// ---------------------------------------------------------------- datas em Brasília

const DIA = 86_400_000;
const DATA_EM_BRASILIA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Os dias de AAAA-MM-DD, para a conta de diferença (meio-dia UTC: sem horário de verão no caminho). */
const diaDe = (iso: string) =>
  Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / DIA;

/** Quantos dias antes de hoje (em Brasília) foi este instante (ISO ou milissegundos). Nunca negativo. */
export function diasAtras(instante: string | number, hoje: string): number {
  const data = DATA_EM_BRASILIA.format(new Date(instante));
  return Math.max(0, Math.round(diaDe(hoje) - diaDe(data)));
}

/** A data (AAAA-MM-DD) de tantos dias antes de hoje. */
export function dataDiasAtras(hoje: string, dias: number): string {
  return new Date((diaDe(hoje) - dias) * DIA).toISOString().slice(0, 10);
}

/** O dia da semana (0: segunda … 6: domingo) de tantos dias atrás. */
export function diaDaSemana(diasAtrasDeHoje: number, hoje: string): number {
  const d = new Date((diaDe(hoje) - diasAtrasDeHoje) * DIA);
  return (d.getUTCDay() + 6) % 7;
}

/** O bloco do dia de uma hora, na ordem de BLOCOS_DO_DIA (0h–6h, 6h–9h, 9h–12h, 12h–14h, 14h–18h, 18h–21h, 21h–24h). */
export function blocoDaHora(hora: number): number {
  return hora < 6
    ? 0
    : hora < 9
      ? 1
      : hora < 12
        ? 2
        : hora < 14
          ? 3
          : hora < 18
            ? 4
            : hora < 21
              ? 5
              : 6;
}

// ---------------------------------------------------------------- um líder

/** "Módulo 2 · Aula 3" (ou só "Aula 3" quando o conteúdo tem um módulo; null no conteúdo de um vídeo só). */
function rotuloDaAula(t: Titulo, indice: number): string | null {
  if (umVideoSo(t)) return null;
  const aula = aulasDe(t)[indice];
  if (!aula) return null;
  const modulo = t.modulos?.find((m) => m.aulas.includes(aula));
  return modulo && (t.modulos?.length ?? 0) > 1
    ? `Módulo ${modulo.numero} · Aula ${aula.numero}`
    : `Aula ${aula.numero}`;
}

/** As aulas vistas contam inteiras e a atual pela parte assistida (como a ficha do painel). */
function parteFeita(
  t: Titulo,
  p: ProgressoNoPortal,
): { parte: number; indice: number; vistas: ReadonlySet<string> } {
  const aulas = aulasDe(t);
  const n = Math.max(1, aulas.length);
  const vistas = vistasDe(t, p);
  if (p.concluido) return { parte: 1, indice: n - 1, vistas };
  const indice = Math.max(
    0,
    aulas.findIndex((a) => a.id === p.aula),
  );
  const naAula =
    p.duracao && p.duracao > 0 && !vistas.has(p.aula ?? '')
      ? Math.min(1, Math.max(0, (p.segundos ?? 0) / p.duracao))
      : 0;
  return { parte: Math.min(0.99, (vistas.size + naAula) / n), indice, vistas };
}

/**
 * A situação no portal, pelas regras do painel:
 * sem acesso: não criou a conta; não começou: criou a conta e ainda não assistiu (quem chegou hoje
 * não "parou"); parou: 21 dias ou mais sem assistir; desacelerou: as 2 últimas semanas abaixo da metade do ritmo das 6 anteriores;
 * acelerando: as 2 últimas semanas 30% acima desse ritmo, com pelo menos 1 hora; em ritmo: o resto.
 */
export function situacaoPeloUso(
  temConta: boolean,
  minutosTotal: number,
  dias: number[],
): SituacaoNoPortal {
  if (!temConta) return 'SEM_CONTA';
  if (minutosTotal < 1) return 'NAO_COMECOU';
  const ultimo = dias.findIndex((m) => m > 0);
  if (ultimo < 0 || ultimo >= 21) return 'PAROU';
  const ultimas = soma(dias.slice(0, 14));
  const ritmoRecente = ultimas / 2;
  const ritmoAntes = soma(dias.slice(14, 56)) / 6;
  if (ritmoAntes > 0 && ritmoRecente < ritmoAntes / 2) return 'DESACELEROU';
  if (ritmoRecente >= ritmoAntes * 1.3 && ultimas >= 60) return 'ACELERANDO';
  return 'EM_RITMO';
}

/** O que vem do exemplo nos blocos que ainda não medem (o plano do diagnóstico e o novo diagnóstico). */
export interface DoExemplo {
  plano: { feitos: number; total: number };
  refezHa: number | null;
}

/**
 * A evolução de verdade de um líder (o mesmo formato que a aba já desenhava), com o uso que só o
 * real tem. Sem o uso no servidor, é quem ainda não criou o acesso. Os conteúdos começados entram
 * todos, de qualquer categoria; concluir é ver todas as aulas (o de um vídeo só, até o fim).
 */
export function evolucaoReal(
  lider: LiderRh,
  uso: UsoDoLider | undefined,
  hoje: string,
  conteudosDasHoras: string[],
  titulo: (id: string) => Titulo | null,
  categorias: readonly Categoria[],
  exemplo: DoExemplo,
): EvolucaoDoLider & UsoNoPortalDoLider {
  const dias = Array<number>(DIAS_DE_USO).fill(0);
  const acessos = Array<boolean>(DIAS_DE_USO).fill(false);
  const horas: HoraAssistida[] = [];
  for (const [dia, hora, segundos, celular, conteudo] of uso?.horas ?? []) {
    if (dia < 0 || dia >= DIAS_DE_USO || !(segundos > 0)) continue;
    dias[dia] += segundos / 60;
    acessos[dia] = true;
    horas.push({
      dia,
      hora,
      segundos,
      celular: celular === 1,
      conteudo: conteudosDasHoras[conteudo] ?? '',
    });
  }
  const visitas = (uso?.visitas ?? []).filter(([dia]) => dia >= 0 && dia < DIAS_DE_USO);
  for (const [dia] of visitas) acessos[dia] = true;

  const conta = uso?.conta ?? null;
  const contaHa = conta ? diasAtras(conta.desde, hoje) : null;
  const minutosTotal = Math.round((uso?.segundosNoTotal ?? 0) / 60);
  const ultimos = [
    conta?.ultimoAcesso ? diasAtras(conta.ultimoAcesso, hoje) : null,
    acessos.indexOf(true) >= 0 ? acessos.indexOf(true) : null,
  ].filter((d): d is number => d !== null);
  const ultimoAcessoHa = conta ? (ultimos.length ? Math.min(...ultimos) : contaHa) : null;

  const semanas = Array.from({ length: 12 }, (_, i) =>
    Math.round(soma(dias.slice((11 - i) * 7, (11 - i) * 7 + 7))),
  );
  let sequencia = 0;
  for (let i = 11; i >= 0 && semanas[i] > 0; i--) sequencia++;

  const conteudos: ConteudoDoLider[] = [];
  const comecados: Record<string, { parte: number; concluido: boolean }> = {};
  for (const [id, p] of Object.entries(uso?.progresso ?? {})) {
    const t = titulo(id);
    if (!t || !p) continue;
    const ha = p.quando ? diasAtras(p.quando, hoje) : (contaHa ?? 0);
    const { parte, indice, vistas } = parteFeita(t, p);
    comecados[t.id] = { parte, concluido: !!p.concluido };
    conteudos.push({
      titulo: t,
      categoria: categoriaDoConteudo(t, categorias),
      progresso: parte,
      aula: p.concluido ? null : rotuloDaAula(t, indice),
      indice,
      vistas,
      // Revendo um concluído: a última atividade é a da revisão, e a conclusão fica na data da primeira vez.
      ultimaHa: ha,
      concluidoHa: !p.concluido ? null : p.concluidoEm ? diasAtras(p.concluidoEm, hoje) : ha,
      certificado: !!p.concluido && (uso?.certificados ?? []).includes(t.id),
    });
  }
  conteudos.sort((a, b) => a.ultimaHa - b.ultimaHa);

  return {
    lider,
    situacao: situacaoPeloUso(conta !== null, minutosTotal, dias),
    contaHa,
    ultimoAcessoHa,
    diasAtivos: acessos.slice(0, 30).filter(Boolean).length,
    minutosMes: Math.round(soma(dias.slice(0, 30))),
    minutosMesAnterior: Math.round(soma(dias.slice(30, 60))),
    minutosTotal,
    semanas,
    sequencia,
    plano: conta ? exemplo.plano : { feitos: 0, total: exemplo.plano.total },
    conteudos,
    refezHa: conta ? exemplo.refezHa : null,
    dias,
    acessos,
    horas,
    visitas,
    avaliacoes: uso?.avaliacoes ?? {},
    comecados,
  };
}

/** O uso de verdade de uma evolução (as de exemplo não têm). */
export const usoDe = (e: EvolucaoDoLider): UsoNoPortalDoLider | null =>
  'dias' in e ? (e as EvolucaoDoLider & UsoNoPortalDoLider) : null;

/** Esteve no portal entre estes dias atrás (de, inclusive, até, exclusive). */
export function acessou(e: EvolucaoDoLider, de: number, ate: number): boolean {
  return usoDe(e)?.acessos.slice(de, ate).some(Boolean) ?? false;
}

/** Os minutos assistidos entre estes dias atrás (de, inclusive, até, exclusive). */
export function minutosEntre(e: EvolucaoDoLider, de: number, ate: number): number {
  return soma(usoDe(e)?.dias.slice(de, ate) ?? []);
}

/** Quando o líder costuma assistir (o dia e o bloco com mais tempo) e a parte no celular, nos 91 dias. */
export function horarioDe(
  e: EvolucaoDoLider,
  hoje: string,
): { dia: number; bloco: number; celular: number } | null {
  const horas = usoDe(e)?.horas ?? [];
  const total = soma(horas.map((h) => h.segundos));
  if (!total) return null;
  const celulas = new Map<string, number>();
  for (const h of horas) {
    const chave = `${diaDaSemana(h.dia, hoje)}:${blocoDaHora(h.hora)}`;
    celulas.set(chave, (celulas.get(chave) ?? 0) + h.segundos);
  }
  const [melhor] = [...celulas.entries()].sort((a, b) => b[1] - a[1])[0];
  const [dia, bloco] = melhor.split(':').map(Number);
  return {
    dia,
    bloco,
    celular: soma(horas.filter((h) => h.celular).map((h) => h.segundos)) / total,
  };
}

/**
 * O risco de parar de quem já começou e ainda não parou, só pelos sinais do uso (o PDI e as
 * obrigatórias ainda são de exemplo e não entram).
 */
export function riscoPeloUso(e: EvolucaoDoLider): Risco | null {
  if (e.contaHa === null || e.situacao === 'PAROU' || e.situacao === 'NAO_COMECOU') return null;
  const sinais: { peso: number; texto: string }[] = [];
  const u = e.ultimoAcessoHa ?? 0;
  if (u >= 7) sinais.push({ peso: u >= 10 ? 35 : 25, texto: `Não entra há ${u} dias` });
  const v =
    e.minutosMesAnterior > 0 ? (e.minutosMes - e.minutosMesAnterior) / e.minutosMesAnterior : 0;
  if (v <= -0.25)
    sinais.push({
      peso: v <= -0.45 ? 30 : 20,
      texto: `O tempo no portal caiu ${Math.round(-v * 100)}% no mês`,
    });
  let seguidas = 0;
  for (let i = 10; i >= 0 && e.semanas[i] > 0; i--) seguidas++;
  if (e.semanas[11] === 0 && seguidas >= 3)
    sinais.push({ peso: 15, texto: `Quebrou uma sequência de ${seguidas} semanas` });
  const parada = e.conteudos.find((t) => t.concluidoHa === null && t.ultimaHa >= 10);
  if (parada)
    sinais.push({
      peso: 15,
      texto: `Sem avançar em ${parada.titulo.nome} há ${parada.ultimaHa} dias`,
    });
  const valor = Math.min(
    100,
    soma(sinais.map((x) => x.peso)) + (e.situacao === 'DESACELEROU' ? 10 : 0),
  );
  const nivel: NivelDeRisco = valor >= 60 ? 'alto' : valor >= 30 ? 'medio' : 'baixo';
  return { nivel, valor, motivos: sinais.sort((a, b) => b.peso - a.peso).map((x) => x.texto) };
}

// ---------------------------------------------------------------- o time

export interface ConteudosDoTime {
  maisAssistidos: { titulo: Titulo; lideres: number; minutos: number }[];
  porDimensao: { nome: string; parte: number }[];
  horarios: {
    /** Minutos por dia da semana (linhas) e bloco do dia (colunas). */
    celulas: number[][];
    maximo: number;
    minutos: number;
    pico: { dia: number; bloco: number };
    celular: number;
    computador: number;
    /** A visita média, em minutos (null: nenhuma visita no período). */
    sessao: number | null;
  };
}

/**
 * O que o time assistiu nos últimos {@code periodo} dias: os títulos mais vistos (por quantos
 * líderes), a parte de cada dimensão do diagnóstico (pelos temas que o painel ligou a ela), os
 * horários, os aparelhos e a visita média.
 */
export function conteudosDoTime(
  evolucoes: EvolucaoDoLider[],
  periodo: number,
  hoje: string,
  titulo: (id: string) => Titulo | null,
  dimensaoDoTitulo: (t: Titulo) => string | null,
  dimensoes: string[],
): ConteudosDoTime {
  const porTitulo = new Map<string, { lideres: Set<number>; segundos: number }>();
  const porDimensao = new Map<string, number>(dimensoes.map((d) => [d, 0]));
  const celulas = Array.from({ length: 7 }, () => Array<number>(7).fill(0));
  let segundos = 0;
  let noCelular = 0;
  const visitas: number[] = [];
  for (const e of evolucoes) {
    const uso = usoDe(e);
    if (!uso) continue;
    for (const h of uso.horas) {
      if (h.dia >= periodo) continue;
      segundos += h.segundos;
      if (h.celular) noCelular += h.segundos;
      celulas[diaDaSemana(h.dia, hoje)][blocoDaHora(h.hora)] += h.segundos / 60;
      const atual = porTitulo.get(h.conteudo) ?? { lideres: new Set<number>(), segundos: 0 };
      atual.lideres.add(e.lider.id);
      atual.segundos += h.segundos;
      porTitulo.set(h.conteudo, atual);
      const t = titulo(h.conteudo);
      const dimensao = t ? dimensaoDoTitulo(t) : null;
      if (dimensao) porDimensao.set(dimensao, (porDimensao.get(dimensao) ?? 0) + h.segundos);
    }
    for (const [dia, duracao] of uso.visitas)
      if (dia < periodo && duracao > 0) visitas.push(duracao);
  }

  const redondas = celulas.map((linha) => linha.map((m) => Math.round(m)));
  let pico = { dia: 0, bloco: 0 };
  redondas.forEach((linha, d) =>
    linha.forEach((v, b) => v > redondas[pico.dia][pico.bloco] && (pico = { dia: d, bloco: b })),
  );
  const totalDimensoes = soma([...porDimensao.values()]);

  return {
    maisAssistidos: [...porTitulo.entries()]
      .flatMap(([id, x]) => {
        const t = titulo(id);
        return t
          ? [{ titulo: t, lideres: x.lideres.size, minutos: Math.round(x.segundos / 60) }]
          : [];
      })
      .sort((a, b) => b.lideres - a.lideres || b.minutos - a.minutos)
      .slice(0, 5),
    porDimensao: [...porDimensao.entries()]
      .map(([nome, s]) => ({ nome, parte: totalDimensoes ? s / totalDimensoes : 0 }))
      .sort((a, b) => b.parte - a.parte),
    horarios: {
      celulas: redondas,
      maximo: Math.max(1, ...redondas.flat()),
      minutos: Math.round(segundos / 60),
      pico,
      celular: segundos ? noCelular / segundos : 0,
      computador: segundos ? 1 - noCelular / segundos : 0,
      sessao: visitas.length ? Math.max(1, Math.round(soma(visitas) / visitas.length / 60)) : null,
    },
  };
}
