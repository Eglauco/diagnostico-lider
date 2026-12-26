import { NomeDoIcone } from '../icone';

/*
 * O ranking do Portal do Líder: o que o servidor manda (GET /api/portal/ranking) e os textos da tela. Os
 * pontos, as posições e os créditos saem do servidor; aqui só o que cada regra quer dizer.
 */

export type TipoDePonto = 'certificado' | 'conteudo' | 'avaliacao' | 'aula';

/** Quanto vale cada conquista, o teto de aulas por dia e quantos pontos dão 1 crédito. */
export interface ValoresDasRegras {
  certificado: number;
  conteudo: number;
  avaliacao: number;
  aula: number;
  aulasPorDia: number;
  pontosPorCredito: number;
}

/** Uma conquista do mês, como o servidor registrou. Na aula: a posição dela no conteúdo e quantas ele tem. */
export interface Lancamento {
  dia: number;
  tipo: TipoDePonto;
  titulo: string;
  detalhe: string | null;
  pontos: number;
  numero: number | null;
  de: number | null;
}

/**
 * Alguém do Top 10. nome: "Clara S." com o nome ligado; só as iniciais ("C. S.") com ele desligado. perfil: o código
 * do perfil na comunidade (só com o nome ligado e um perfil que os outros veem). foto: o endereço da foto desse perfil.
 */
export interface Colocado {
  posicao: number;
  nome: string;
  comNome: boolean;
  pontos: number;
  voce: boolean;
  perfil: string | null;
  foto: string | null;
}

/** Você num ranking (posição nula para quem não entra nele, como a equipe). */
export interface VoceNoRanking {
  posicao: number | null;
  pontos: number;
}

/** O ranking do ano do calendário (de 1º de janeiro até hoje; zera na virada). */
export interface Placar {
  ano: number;
  participantes: number;
  top: Colocado[];
  /** Nulo antes do primeiro ponto do ano. */
  voce: VoceNoRanking | null;
  corte: number | null;
  proximo: { posicao: number; faltam: number } | null;
}

/** O que ainda dá para ganhar no mês (progresso de 0 a 1; nulo sem barra). */
export interface Oportunidade {
  tipo: TipoDePonto;
  titulo: string;
  detalhe: string;
  pontos: number;
  progresso: number | null;
}

/** O mês de quem está conectado, como o servidor manda. */
export interface RankingDoMes {
  ano: number;
  mesNumero: number;
  mes: string;
  mesCurto: string;
  hoje: number;
  diasNoMes: number;
  participantes: number | null;
  top: Colocado[];
  /** Nulo antes do primeiro ponto do mês; posição nula para quem não entra no ranking (a equipe). */
  voce: { posicao: number | null; pontos: number } | null;
  mostrarNome: boolean;
  lancamentos: Lancamento[];
  /** Os pontos acumulados no fim de cada dia do mês, do dia 1 até hoje. */
  acumulado: number[];
  /** Os pontos de quem está em 10º (nulo com menos de 10 no ranking). */
  corte: number | null;
  /** Quanto falta para passar quem está logo acima. */
  proximo: { posicao: number; faltam: number } | null;
  oportunidades: Oportunidade[];
  regras: ValoresDasRegras;
  /** O ranking do ano, ao lado do mês. */
  anual: Placar;
}

/** O que cada conquista quer dizer, da que vale mais para a que vale menos. */
export interface Regra {
  tipo: TipoDePonto;
  nome: string;
  unidade: [singular: string, plural: string];
  como: string;
  icone: NomeDoIcone;
}

export const REGRAS: Regra[] = [
  {
    tipo: 'certificado',
    nome: 'Certificados',
    unidade: ['certificado', 'certificados'],
    como: 'Cada certificado que você emite na Minha jornada.',
    icone: 'selo',
  },
  {
    tipo: 'conteudo',
    nome: 'Conteúdos concluídos',
    unidade: ['conteúdo', 'conteúdos'],
    como: 'Cada conteúdo que você termina, com pelo menos 90% dele assistido.',
    icone: 'aulas',
  },
  {
    tipo: 'avaliacao',
    nome: 'Avaliações aprovadas',
    unidade: ['avaliação', 'avaliações'],
    como: 'A primeira aprovação de cada módulo. A nota não muda os pontos.',
    icone: 'prova',
  },
  {
    tipo: 'aula',
    nome: 'Aulas concluídas',
    unidade: ['aula', 'aulas'],
    como: 'Cada aula assistida até o fim (90% dela).',
    icone: 'play',
  },
];

export const REGRA: Record<TipoDePonto, Regra> = Object.fromEntries(
  REGRAS.map((r) => [r.tipo, r]),
) as Record<TipoDePonto, Regra>;

/** O que não vale pontos, para ninguém correr atrás de tempo de tela. */
export const NAO_VALE = [
  'Tempo de tela e minutos assistidos',
  'Entrar no portal todo dia',
  'Rever uma aula que você já concluiu',
  'Refazer uma avaliação já aprovada',
  'A nota da avaliação (só a aprovação conta)',
  'Escrever e responder na comunidade',
];

/** Quanto vale uma conquista deste tipo. */
export function valeDe(tipo: TipoDePonto, regras: ValoresDasRegras): number {
  return regras[tipo];
}

const DIAS_DA_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** "Hoje", "Ontem, 11 dez" ou "Quinta, 10 dez". */
export function nomeDoDia(
  dia: number,
  r: Pick<RankingDoMes, 'ano' | 'mesNumero' | 'hoje' | 'mesCurto'>,
): string {
  if (dia === r.hoje) return 'Hoje';
  if (dia === r.hoje - 1) return `Ontem, ${dia} ${r.mesCurto}`;
  const semana = DIAS_DA_SEMANA[new Date(r.ano, r.mesNumero - 1, dia).getDay()];
  return `${semana}, ${dia} ${r.mesCurto}`;
}

/** O nome do mês seguinte ("janeiro"), para dizer quando todos começam do zero. */
export function mesSeguinte(r: Pick<RankingDoMes, 'ano' | 'mesNumero'>): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(
    new Date(r.ano, r.mesNumero, 1),
  );
}

/** Uma linha do extrato: as aulas do mesmo conteúdo no mesmo dia viram uma linha só ("Aulas 3 a 5 de 8"). */
export interface LinhaDoExtrato {
  dia: number;
  tipo: TipoDePonto;
  texto: string;
  detalhe: string | null;
  pontos: number;
  /** Quantas conquistas a linha junta (as aulas). */
  quantidade: number;
}

export function extrato(lancamentos: Lancamento[]): LinhaDoExtrato[] {
  const linhas: LinhaDoExtrato[] = [];
  const aulas = new Map<string, Lancamento[]>();
  for (const l of lancamentos) {
    if (l.tipo !== 'aula') {
      linhas.push({
        dia: l.dia,
        tipo: l.tipo,
        texto: l.titulo,
        detalhe: l.detalhe,
        pontos: l.pontos,
        quantidade: 1,
      });
      continue;
    }
    const chave = `${l.dia}|${l.titulo}`;
    if (!aulas.has(chave)) {
      aulas.set(chave, []);
      // a linha entra na posição da primeira aula do grupo; o resto é preenchido abaixo
      linhas.push({
        dia: l.dia,
        tipo: 'aula',
        texto: l.titulo,
        detalhe: chave,
        pontos: 0,
        quantidade: 0,
      });
    }
    aulas.get(chave)!.push(l);
  }
  return linhas.map((linha) => {
    if (linha.tipo !== 'aula') return linha;
    const grupo = aulas.get(linha.detalhe!)!;
    return {
      ...linha,
      detalhe: aulasDoGrupo(grupo),
      pontos: grupo.reduce((s, l) => s + l.pontos, 0),
      quantidade: grupo.length,
    };
  });
}

/** "Aula 3 de 8", "Aulas 3 a 5 de 8" ou "3 aulas de 8" (fora de ordem). */
function aulasDoGrupo(aulas: Lancamento[]): string | null {
  const numeros = aulas
    .map((a) => a.numero)
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);
  const de = aulas[0].de;
  if (aulas.length === 1) {
    return numeros.length && de ? `Aula ${numeros[0]} de ${de}` : aulas[0].detalhe;
  }
  if (!de || numeros.length !== aulas.length) return `${aulas.length} aulas`;
  const seguidas = numeros.every((n, i) => i === 0 || n === numeros[i - 1] + 1);
  return seguidas
    ? `Aulas ${numeros[0]} a ${numeros[numeros.length - 1]} de ${de}`
    : `${aulas.length} aulas de ${de}`;
}

/** Uma pessoa como o avatar e as listas mostram. */
export interface Lider {
  posicao: number;
  nome: string;
  pontos: number;
  voce: boolean;
  inicial: string;
  foto: string | null;
  /** O fundo do círculo com a inicial (quem não tem foto). */
  cor: string;
  /** O código do perfil na comunidade (nulo: o nome não leva a lugar nenhum). */
  perfil: string | null;
}

/** Fundos das iniciais: tons escuros o bastante para o branco passar no contraste do WCAG AA. */
const CORES = [
  '#3d5a8a',
  '#6f4a86',
  '#2f6e62',
  '#85553a',
  '#4f6a2c',
  '#8a3f52',
  '#3f6380',
  '#6b5a2a',
];

/** O fundo de quem mostra só as iniciais. */
export const COR_ANONIMA = '#4a4d55';

export function corDe(nome: string): string {
  let soma = 0;
  for (const letra of nome) soma = (soma * 31 + letra.charCodeAt(0)) >>> 0;
  return CORES[soma % CORES.length];
}

/** "Clara Martins Souza" vira "Clara S.", como os outros nomes do ranking (a mesma conta do servidor). */
export function nomeCurto(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return 'Líder';
  if (partes.length < 2) return partes[0];
  return `${partes[0]} ${[...partes[partes.length - 1]][0].toLocaleUpperCase('pt-BR')}.`;
}

/** "Clara Martins Souza" vira "C. S.": como aparece quem desligou o nome (a mesma conta do servidor). */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return 'Líder';
  const letra = (p: string) => [...p][0].toLocaleUpperCase('pt-BR');
  return partes.length < 2
    ? `${letra(partes[0])}.`
    : `${letra(partes[0])}. ${letra(partes[partes.length - 1])}.`;
}

/** O ícone de cada tipo de conquista. */
export const ICONE: Record<TipoDePonto, NomeDoIcone> = Object.fromEntries(
  REGRAS.map((r) => [r.tipo, r.icone]),
) as Record<TipoDePonto, NomeDoIcone>;
