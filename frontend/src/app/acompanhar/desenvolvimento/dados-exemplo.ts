import { aulasDe, Categoria, disponivel, minutosTotais, Titulo, umVideoSo } from '../../portal/catalogo';
import { CATEGORIAS_DE_EXEMPLO, TEMAS_DA_DIMENSAO } from '../../portal/catalogo-exemplo';
import { TITULOS_DE_EXEMPLO as TITULOS } from '../../portal/catalogo-exemplo';
import { DadosRh, LiderRh } from '../rh-api';
import { acessou } from './uso-real';

/**
 * Os tipos do desenvolvimento de cada líder no Portal do Líder e as somas do time. O uso já é de
 * verdade (uso-real.ts monta a evolução com o que o player mede); o sorteio daqui, fixo por líder
 * (a mesma pessoa mostra sempre os mesmos números), só preenche os blocos que o portal ainda não
 * mede (o plano do diagnóstico e o novo diagnóstico) e a base dos extras de exemplo (dados-lider.ts).
 *
 * Privacidade (decisão do produto): o gestor vê o USO de cada líder; o diagnóstico, só somado para
 * o grupo. Por isso o plano personalizado de cada um aparece só em porcentagem (os títulos do plano
 * entregariam a faixa e a dimensão mais fraca dele) e o novo diagnóstico, só o fato de ter refeito.
 */

export type SituacaoNoPortal = 'ACELERANDO' | 'EM_RITMO' | 'DESACELEROU' | 'PAROU' | 'SEM_CONTA';

/** A categoria de um conteúdo, como o gestor vê: o nome de um conteúdo dela ("Trilha") e os pontos de concluir um. */
export interface CategoriaDoConteudo {
  nome: string;
  pontos: number;
}

/**
 * Um conteúdo que o líder começou, de qualquer categoria. Concluir é ver todas as aulas (o de um vídeo
 * só, até o fim): vale os pontos da categoria. O certificado sai com a conclusão e, se o conteúdo tem
 * avaliações, com 7,0 em cada módulo.
 */
export interface ConteudoDoLider {
  titulo: Titulo;
  categoria: CategoriaDoConteudo;
  /** 0 a 1. */
  progresso: number;
  /** "Módulo 2 · Aula 3": onde parou (null nos concluídos e no conteúdo de um vídeo só). */
  aula: string | null;
  /** Dias desde a última aula assistida. */
  ultimaHa: number;
  /** Dias desde que concluiu (null: em andamento). */
  concluidoHa: number | null;
  /** Ganhou o certificado (concluiu e passou nas avaliações do conteúdo, se tem). */
  certificado?: boolean;
}

/** A categoria do conteúdo na lista (sem ela: "Conteúdo", sem pontos). */
export function categoriaDoConteudo(t: Titulo, categorias: readonly Categoria[]): CategoriaDoConteudo {
  const c = categorias.find((x) => x.id === t.categoria);
  return { nome: c?.nome ?? 'Conteúdo', pontos: c?.pontos ?? 0 };
}

export interface EvolucaoDoLider {
  lider: LiderRh;
  situacao: SituacaoNoPortal;
  /** Dias desde que criou o acesso (null: ainda não criou). */
  contaHa: number | null;
  ultimoAcessoHa: number | null;
  /** Nos últimos 30 dias. */
  diasAtivos: number;
  minutosMes: number;
  minutosMesAnterior: number;
  minutosTotal: number;
  /** Minutos por semana nas últimas 12 semanas, da mais antiga para a atual. */
  semanas: number[];
  /** Semanas seguidas com acesso, até a atual. */
  sequencia: number;
  /** O plano personalizado pelo diagnóstico, só a conta (os títulos ficam com o líder). */
  plano: { feitos: number; total: number };
  /** Os conteúdos que começou, de qualquer categoria (os de um vídeo só entram quando concluídos ou em andamento). */
  conteudos: ConteudoDoLider[];
  /** Dias desde que refez o diagnóstico (null: não refez). Nunca o resultado. */
  refezHa: number | null;
}

export interface SemanaDoTime {
  ativos: number;
  minutos: number;
}

export interface ResumoDoTime {
  /** Quem respondeu o diagnóstico (o portal libera para eles). */
  responderam: number;
  /** Quem ainda não respondeu: sem acesso ao portal. */
  semDiagnostico: number;
  comConta: number;
  /** Entraram nos últimos 7 dias (o hábito) e na semana anterior. */
  ativosSemana: number;
  ativosSemanaAnterior: number;
  ativosMes: number;
  /** Já assistiram a alguma aula (desde sempre). */
  assistiram: number;
  concluiramConteudo: number;
  refizeram: number;
  minutosMes: number;
  minutosMesAnterior: number;
  conteudosConcluidos: number;
  /** Média do plano personalizado entre quem tem conta (0 a 1). */
  planoMedio: number;
  semanas: SemanaDoTime[];
  maisAssistidos: { titulo: Titulo; lideres: number }[];
  porDimensao: { nome: string; parte: number }[];
  esfriaram: EvolucaoDoLider[];
  conquistas: EvolucaoDoLider[];
  semConta: EvolucaoDoLider[];
}

export interface RetratoDoGrupo {
  media: number;
  pontos: { indice: number; faixa: string }[];
  faixas: { codigo: string; quantidade: number }[];
  dimensoes: { nome: string; media: number }[];
}

/** Antes e depois de quem refez o diagnóstico: só números do grupo (abre com 3). */
export interface EvolucaoDoGrupo {
  refizeram: number;
  antes: RetratoDoGrupo;
  depois: RetratoDoGrupo;
}

/** Os conteúdos de exemplo com várias aulas (o andamento) e os de um vídeo só (vistos até o fim). */
const COM_AULAS = TITULOS.filter((t) => !umVideoSo(t) && disponivel(t));
const DE_UM_VIDEO = TITULOS.filter((t) => umVideoSo(t) && disponivel(t));
const categoriaDeExemplo = (t: Titulo) => categoriaDoConteudo(t, CATEGORIAS_DE_EXEMPLO);
const ORDEM_FAIXAS = ['TRAVADA', 'PLATO', 'ASCENSAO'];

/** Um sorteio que repete: a mesma semente dá sempre a mesma sequência (mulberry32). */
export function sorteio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const entre = (r: () => number, min: number, max: number) => min + Math.floor(r() * (max - min + 1));

export function escolher<T>(r: () => number, lista: T[], quantos: number): T[] {
  const copia = [...lista];
  const escolhidos: T[] = [];
  while (escolhidos.length < quantos && copia.length) escolhidos.push(copia.splice(entre(r, 0, copia.length - 1), 1)[0]);
  return escolhidos;
}

export const soma = (valores: number[]) => valores.reduce((total, v) => total + v, 0);

/** Os minutos de um conteúdo: a duração dele (ou a soma das aulas). */
export const minutosDe = (t: Titulo) => minutosTotais(t);

/** "Módulo 2 · Aula 3": a aula em que está quem fez essa parte do conteúdo (null no conteúdo de um vídeo só). */
export function aulaEm(t: Titulo, progresso: number): string | null {
  const aulas = aulasDe(t);
  if (aulas.length <= 1) return null;
  const aula = aulas[Math.min(aulas.length - 1, Math.floor(progresso * aulas.length))];
  const modulo = t.modulos?.find((m) => m.aulas.includes(aula));
  return modulo && (t.modulos?.length ?? 0) > 1 ? `Módulo ${modulo.numero} · Aula ${aula.numero}` : `Aula ${aula.numero}`;
}

/** A dimensão do diagnóstico que um título trabalha (pelos temas dele). */
export function dimensaoDe(t: Titulo): string | null {
  return Object.entries(TEMAS_DA_DIMENSAO).find(([, temas]) => t.temas.some((tema) => temas.includes(tema)))?.[0] ?? null;
}

/** Um conteúdo obrigatório que vale para o líder: desde quando (dias) a empresa pede. */
export interface ObrigatoriaDoLider {
  titulo: Titulo;
  desdeHa: number;
}

/** Um número fixo para cada texto (o id de um conteúdo): mistura a semente sem mudar o resto do sorteio. */
export function numeroDe(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * O andamento de exemplo num conteúdo obrigatório que o líder não tinha começado por conta própria
 * (null: ainda não começou). Sorteio à parte: mudar as obrigatórias não muda o resto do líder.
 */
function andamentoNaObrigatoria(empresaId: number, e: EvolucaoDoLider, o: ObrigatoriaDoLider): ConteudoDoLider | null {
  if (e.contaHa === null || e.ultimoAcessoHa === null || e.ultimoAcessoHa >= o.desdeHa) return null;
  const r = sorteio(empresaId * 7919 + e.lider.id * 104_729 + numeroDe(o.titulo.id));
  const p = r();
  const chance = { ACELERANDO: [0.4, 0.95], EM_RITMO: [0.15, 0.8], DESACELEROU: [0, 0.65], PAROU: [0, 0.45], SEM_CONTA: [0, 0] }[e.situacao];
  if (p >= chance[1]) return null;
  if (p < chance[0] && o.desdeHa > 6) {
    const concluidoHa = entre(r, e.ultimoAcessoHa, Math.max(e.ultimoAcessoHa, o.desdeHa - 4));
    return { titulo: o.titulo, categoria: categoriaDeExemplo(o.titulo), progresso: 1, aula: null, ultimaHa: concluidoHa, concluidoHa, certificado: true };
  }
  const [piso, teto] = { ACELERANDO: [50, 98], EM_RITMO: [30, 95], DESACELEROU: [10, 60], PAROU: [5, 45], SEM_CONTA: [5, 10] }[e.situacao];
  const progresso = entre(r, piso, teto) / 100;
  return {
    titulo: o.titulo,
    categoria: categoriaDeExemplo(o.titulo),
    progresso,
    aula: aulaEm(o.titulo, progresso),
    ultimaHa: entre(r, e.ultimoAcessoHa, o.desdeHa - 1),
    concluidoHa: null,
  };
}

/** O uso de exemplo de um líder que respondeu o diagnóstico (com os conteúdos obrigatórios que valem para ele). */
export function evolucaoDoLider(empresaId: number, lider: LiderRh, obrigatorias: ObrigatoriaDoLider[] = []): EvolucaoDoLider {
  const e = evolucaoSemObrigatorias(empresaId, lider);
  for (const o of obrigatorias) {
    if (e.conteudos.some((t) => t.titulo.id === o.titulo.id)) continue;
    const t = andamentoNaObrigatoria(empresaId, e, o);
    if (t) e.conteudos.push(t);
  }
  return e;
}

function evolucaoSemObrigatorias(empresaId: number, lider: LiderRh): EvolucaoDoLider {
  const r = sorteio(empresaId * 7919 + lider.id * 104_729);
  const p = r();
  const situacao: SituacaoNoPortal =
    p < 0.13 ? 'SEM_CONTA' : p < 0.27 ? 'PAROU' : p < 0.42 ? 'DESACELEROU' : p < 0.8 ? 'EM_RITMO' : 'ACELERANDO';
  const totalDoPlano = entre(r, 6, 9);

  if (situacao === 'SEM_CONTA') {
    return {
      lider,
      situacao,
      contaHa: null,
      ultimoAcessoHa: null,
      diasAtivos: 0,
      minutosMes: 0,
      minutosMesAnterior: 0,
      minutosTotal: 0,
      semanas: Array(12).fill(0),
      sequencia: 0,
      plano: { feitos: 0, total: totalDoPlano },
      conteudos: [],
      refezHa: null,
    };
  }

  // Quem parou passou estas semanas (contando a atual) sem entrar; criou o acesso antes delas.
  const paradas = situacao === 'PAROU' ? entre(r, 3, 5) : 0;
  const contaHa = Math.max(entre(r, 35, 110), (paradas + 3) * 7);
  const semanasComConta = Math.min(12, Math.ceil(contaHa / 7));
  const ritmo = entre(r, 35, 110);
  const semanas = Array.from({ length: 12 }, (_, i) => {
    if (i < 12 - semanasComConta) return 0;
    const variacao = 0.75 + r() * 0.5;
    switch (situacao) {
      case 'ACELERANDO':
        return Math.round(ritmo * (0.45 + (0.85 * i) / 11) * variacao);
      case 'EM_RITMO':
        return i < 11 && r() < 0.1 ? 0 : Math.round(ritmo * variacao);
      case 'DESACELEROU':
        return i === 11 ? 0 : Math.round(ritmo * variacao * (i < 8 ? 1 : 1 - (i - 7) * 0.24));
      default:
        return i >= 12 - paradas ? 0 : Math.round(ritmo * variacao);
    }
  });

  const ultimoAcessoHa = {
    ACELERANDO: entre(r, 0, 2),
    EM_RITMO: entre(r, 0, 4),
    DESACELEROU: entre(r, 8, 13),
    PAROU: paradas * 7 - entre(r, 0, 3),
  }[situacao];
  const diasAtivos = {
    ACELERANDO: entre(r, 12, 20),
    EM_RITMO: entre(r, 7, 14),
    DESACELEROU: entre(r, 2, 5),
    PAROU: ultimoAcessoHa < 30 ? entre(r, 1, 2) : 0,
  }[situacao];

  let sequencia = 0;
  for (let i = 11; i >= 0 && semanas[i] > 0; i--) sequencia++;

  const concluidas = { ACELERANDO: entre(r, 1, 3), EM_RITMO: entre(r, 0, 2), DESACELEROU: entre(r, 0, 1), PAROU: entre(r, 0, 1) }[situacao];
  const emAndamento = entre(r, 1, 2);
  const escolhidas = escolher(r, COM_AULAS, concluidas + emAndamento);
  const comAulas: ConteudoDoLider[] = escolhidas.map((titulo, i) => {
    const categoria = categoriaDeExemplo(titulo);
    if (i < concluidas) {
      // Concluir nesta semana é raro: metade de quem acelera; os outros concluíram antes.
      const recente = situacao === 'ACELERANDO' && i === 0 && r() < 0.5;
      const concluidoHa = recente ? entre(r, 1, 6) : Math.min(contaHa - 1, ultimoAcessoHa + entre(r, 9, 45));
      return { titulo, categoria, progresso: 1, aula: null, ultimaHa: concluidoHa, concluidoHa, certificado: true };
    }
    const progresso = entre(r, 12, 88) / 100;
    return { titulo, categoria, progresso, aula: aulaEm(titulo, progresso), ultimaHa: ultimoAcessoHa + entre(r, 0, 6), concluidoHa: null };
  });
  // Os de um vídeo só, vistos até o fim (concluídos).
  const deUmVideo: ConteudoDoLider[] = escolher(r, DE_UM_VIDEO, { ACELERANDO: entre(r, 2, 5), EM_RITMO: entre(r, 1, 4), DESACELEROU: entre(r, 0, 2), PAROU: entre(r, 0, 2) }[situacao]).map(
    (titulo) => {
      const ha = entre(r, ultimoAcessoHa, contaHa - 1);
      return { titulo, categoria: categoriaDeExemplo(titulo), progresso: 1, aula: null, ultimaHa: ha, concluidoHa: ha, certificado: true };
    },
  );
  const conteudos = [...comAulas, ...deUmVideo];

  const fator = { ACELERANDO: [55, 90], EM_RITMO: [35, 70], DESACELEROU: [20, 45], PAROU: [10, 35] }[situacao];
  const feitos = Math.min(totalDoPlano, Math.round((totalDoPlano * entre(r, fator[0], fator[1])) / 100));
  const chanceDeRefazer = situacao === 'PAROU' ? 0.15 : 0.5;
  const refezHa = contaHa >= 60 && r() < chanceDeRefazer ? entre(r, 2, 30) : null;

  return {
    lider,
    situacao,
    contaHa,
    ultimoAcessoHa,
    diasAtivos,
    minutosMes: soma(semanas.slice(8)),
    minutosMesAnterior: soma(semanas.slice(4, 8)),
    minutosTotal: soma(semanas) + (contaHa > 84 ? entre(r, 60, 400) : 0),
    semanas,
    sequencia,
    plano: { feitos, total: totalDoPlano },
    conteudos,
    refezHa,
  };
}

/** Concluiu um conteúdo nos últimos 7 dias: vale um parabéns. */
export const conquistaRecente = (e: EvolucaoDoLider) =>
  e.conteudos.filter((t) => t.concluidoHa !== null && t.concluidoHa <= 7).sort((a, b) => a.concluidoHa! - b.concluidoHa!)[0] ?? null;

/** O que fazer com cada líder, nesta ordem na lista: quem precisa de atenção primeiro. */
export const ORDEM_SITUACAO: SituacaoNoPortal[] = ['PAROU', 'DESACELEROU', 'SEM_CONTA', 'EM_RITMO', 'ACELERANDO'];

/**
 * Os números do time a partir de cada líder. Estar no portal (ativo) é ter assistido ou aberto o portal
 * no período; os mais assistidos e as dimensões vêm prontos do uso de verdade (o período da aba).
 */
export function resumoDoTime(
  evolucoes: EvolucaoDoLider[],
  semDiagnostico: number,
  conteudosDoTime: { maisAssistidos: { titulo: Titulo; lideres: number }[]; porDimensao: { nome: string; parte: number }[] },
): ResumoDoTime {
  const comConta = evolucoes.filter((e) => e.contaHa !== null);
  return {
    responderam: evolucoes.length,
    semDiagnostico,
    comConta: comConta.length,
    ativosSemana: comConta.filter((e) => acessou(e, 0, 7)).length,
    ativosSemanaAnterior: comConta.filter((e) => acessou(e, 7, 14)).length,
    ativosMes: comConta.filter((e) => acessou(e, 0, 30)).length,
    assistiram: comConta.filter((e) => e.minutosTotal >= 1).length,
    concluiramConteudo: comConta.filter((e) => e.conteudos.some((t) => t.concluidoHa !== null)).length,
    refizeram: comConta.filter((e) => e.refezHa !== null).length,
    minutosMes: soma(evolucoes.map((e) => e.minutosMes)),
    minutosMesAnterior: soma(evolucoes.map((e) => e.minutosMesAnterior)),
    conteudosConcluidos: soma(evolucoes.map((e) => e.conteudos.filter((t) => t.concluidoHa !== null).length)),
    planoMedio: comConta.length ? soma(comConta.map((e) => e.plano.feitos / e.plano.total)) / comConta.length : 0,
    // A semana i (0: a mais antiga) são os 7 dias que terminam (11 - i) semanas atrás.
    semanas: Array.from({ length: 12 }, (_, i) => ({
      ativos: evolucoes.filter((e) => acessou(e, (11 - i) * 7, (12 - i) * 7)).length,
      minutos: soma(evolucoes.map((e) => e.semanas[i])),
    })),
    maisAssistidos: conteudosDoTime.maisAssistidos.map(({ titulo, lideres }) => ({ titulo, lideres })),
    porDimensao: conteudosDoTime.porDimensao,
    esfriaram: evolucoes.filter((e) => e.situacao === 'PAROU' || e.situacao === 'DESACELEROU'),
    conquistas: evolucoes.filter((e) => conquistaRecente(e) !== null),
    semConta: evolucoes.filter((e) => e.situacao === 'SEM_CONTA'),
  };
}

/** A faixa de um índice, pelos limites do resultado (ou os da curva, sem resultado aberto). */
function faixaDoIndice(indice: number, dados: DadosRh | null): string {
  const faixa = dados?.faixas.find((f) => indice >= f.minimo && indice <= f.maximo);
  if (faixa) return faixa.codigo;
  return indice < 40 ? 'TRAVADA' : indice < 70 ? 'PLATO' : 'ASCENSAO';
}

function retrato(pontos: { indice: number; faixa: string }[], dimensoes: { nome: string; media: number }[]): RetratoDoGrupo {
  return {
    media: Math.round(soma(pontos.map((p) => p.indice)) / Math.max(1, pontos.length)),
    pontos: [...pontos].sort((a, b) => a.indice - b.indice),
    faixas: ORDEM_FAIXAS.map((codigo) => ({ codigo, quantidade: pontos.filter((p) => p.faixa === codigo).length })),
    dimensoes,
  };
}

/**
 * O antes e o depois de quem refez o diagnóstico, só do grupo. O "antes" sai do resultado real do
 * grupo quando ele está aberto (uma amostra dos pontos anônimos e as médias das dimensões); o
 * "depois" é de exemplo, com a dimensão mais fraca melhorando mais (é nela que o plano insiste).
 */
export function evolucaoDoGrupo(empresaId: number, refizeram: number, dados: DadosRh | null): EvolucaoDoGrupo | null {
  if (refizeram < 3) return null;
  const r = sorteio(empresaId * 31 + 17);
  const reais = dados?.pontos ?? [];
  const antesPontos = reais.length
    ? Array.from({ length: refizeram }, (_, i) => reais[Math.floor(((i + 0.5) * reais.length) / refizeram) % reais.length])
    : Array.from({ length: refizeram }, () => {
        const indice = entre(r, 18, 84);
        return { indice, faixa: faixaDoIndice(indice, null) };
      });
  const depoisPontos = antesPontos.map((p) => {
    const indice = Math.min(98, p.indice + entre(r, p.indice < 40 ? 6 : 2, p.indice < 40 ? 16 : 11));
    return { indice, faixa: faixaDoIndice(indice, dados) };
  });

  const dimensoesAntes = dados?.dimensoes.length
    ? dados.dimensoes.map((d) => ({ nome: d.nome, media: Math.round(d.media) }))
    : [
        { nome: 'Direção', media: 58 },
        { nome: 'Desenvolvimento', media: 63 },
        { nome: 'Visibilidade', media: 47 },
      ];
  const maisFraca = Math.min(...dimensoesAntes.map((d) => d.media));
  const dimensoesDepois = dimensoesAntes.map((d) => ({
    nome: d.nome,
    media: Math.min(100, d.media + (d.media === maisFraca ? entre(r, 7, 11) : entre(r, 2, 6))),
  }));

  return { refizeram, antes: retrato(antesPontos, dimensoesAntes), depois: retrato(depoisPontos, dimensoesDepois) };
}

/** A dimensão mais fraca do grupo (pelo resultado aberto; sem ele, a do exemplo). */
export function dimensaoMaisFraca(dados: DadosRh | null): string {
  const dimensoes = dados?.dimensoes ?? [];
  if (!dimensoes.length) return 'Visibilidade';
  return [...dimensoes].sort((a, b) => a.media - b.media)[0].nome;
}
