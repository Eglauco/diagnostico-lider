import type { Lancamento, Ranking, RegrasDoRanking, TipoDePonto } from '@/api/tipos';
import type { NomeDoIcone } from '@/ui/icones';

/*
 * O que cada regra do ranking quer dizer e o extrato do mês: copiados de
 * frontend/src/app/portal/ranking/dados-do-ranking.ts (mude os dois juntos). Os pontos, as posições e os créditos
 * saem do servidor.
 */

export interface Regra {
  tipo: TipoDePonto;
  nome: string;
  como: string;
  limite: string | null;
  icone: NomeDoIcone;
}

export const REGRAS: Regra[] = [
  {
    tipo: 'certificado',
    nome: 'Certificados',
    como: 'Cada certificado que você emite na Minha jornada.',
    limite: 'Um por conteúdo.',
    icone: 'certificado',
  },
  {
    tipo: 'conteudo',
    nome: 'Conteúdos concluídos',
    como: 'Cada conteúdo que você termina, com pelo menos 90% dele assistido.',
    limite: 'Uma vez por conteúdo. Rever não conta de novo.',
    icone: 'aulas',
  },
  {
    tipo: 'avaliacao',
    nome: 'Avaliações aprovadas',
    como: 'A primeira aprovação de cada módulo. A nota não muda os pontos.',
    limite: null,
    icone: 'avaliacoes',
  },
  {
    tipo: 'aula',
    nome: 'Aulas concluídas',
    como: 'Cada aula assistida até o fim (90% dela).',
    limite: null,
    icone: 'play',
  },
];

export const REGRA = Object.fromEntries(REGRAS.map((r) => [r.tipo, r])) as Record<TipoDePonto, Regra>;

/** O que não vale pontos, para ninguém correr atrás de tempo de tela. */
export const NAO_VALE = [
  'Tempo de tela e minutos assistidos',
  'Entrar no app todo dia',
  'Rever uma aula que você já concluiu',
  'Refazer uma avaliação já aprovada',
  'A nota da avaliação (só a aprovação conta)',
  'Escrever e responder na comunidade',
];

export const valeDe = (tipo: TipoDePonto, regras: RegrasDoRanking) => regras[tipo];

const DIAS_DA_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** "Hoje", "Ontem, 11 dez" ou "Quinta, 10 dez". */
export function nomeDoDia(dia: number, r: Pick<Ranking, 'ano' | 'mesNumero' | 'hoje' | 'mesCurto'>): string {
  if (dia === r.hoje) return 'Hoje';
  if (dia === r.hoje - 1) return `Ontem, ${dia} ${r.mesCurto}`;
  const semana = DIAS_DA_SEMANA[new Date(r.ano, r.mesNumero - 1, dia).getDay()];
  return `${semana}, ${dia} ${r.mesCurto}`;
}

/** Uma linha do extrato: as aulas do mesmo conteúdo no mesmo dia viram uma linha só ("Aulas 3 a 5 de 8"). */
export interface LinhaDoExtrato {
  dia: number;
  tipo: TipoDePonto;
  texto: string;
  detalhe: string | null;
  pontos: number;
  quantidade: number;
}

export function extrato(lancamentos: Lancamento[]): LinhaDoExtrato[] {
  const linhas: LinhaDoExtrato[] = [];
  const aulas = new Map<string, Lancamento[]>();
  for (const l of lancamentos) {
    if (l.tipo !== 'aula') {
      linhas.push({ dia: l.dia, tipo: l.tipo, texto: l.titulo, detalhe: l.detalhe, pontos: l.pontos, quantidade: 1 });
      continue;
    }
    const chave = `${l.dia}|${l.titulo}`;
    if (!aulas.has(chave)) {
      aulas.set(chave, []);
      linhas.push({ dia: l.dia, tipo: 'aula', texto: l.titulo, detalhe: chave, pontos: 0, quantidade: 0 });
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

function aulasDoGrupo(aulas: Lancamento[]): string | null {
  const numeros = aulas
    .map((a) => a.numero)
    .filter((n): n is number => n !== null)
    .sort((a, b) => a - b);
  const de = aulas[0].de;
  if (aulas.length === 1) return numeros.length && de ? `Aula ${numeros[0]} de ${de}` : aulas[0].detalhe;
  if (!de || numeros.length !== aulas.length) return `${aulas.length} aulas`;
  const seguidas = numeros.every((n, i) => i === 0 || n === numeros[i - 1] + 1);
  return seguidas ? `Aulas ${numeros[0]} a ${numeros[numeros.length - 1]} de ${de}` : `${aulas.length} aulas de ${de}`;
}
