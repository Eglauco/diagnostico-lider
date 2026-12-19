import { numero } from '../../compartilhado/formatos';

/**
 * O ranking e a Loja vistos de fora (o Portal do Gestor e o painel do administrador): os contratos da
 * API (espelham a seção "o acompanhamento" de LojaDtos no backend) e os nomes que as telas mostram.
 */

/** Um mês para escolher: aaaa-mm e o nome ("dezembro de 2026"). */
export interface MesDoRanking {
  mes: string;
  nome: string;
}

export type TipoDePonto = 'aula' | 'conteudo' | 'avaliacao' | 'certificado';

/**
 * Um líder no ranking do grupo. lider: o id do convite, como na aba Desenvolvimento (nulo nos sem
 * empresa); conta: a conta do portal (nula: ainda não entrou); posicao: nula sem pontos no mês.
 */
export interface LiderNoRanking {
  lider: number | null;
  conta: number | null;
  nome: string;
  email: string;
  posicao: number | null;
  nomeVisivel: boolean;
  pontos: number;
  porTipo: Record<TipoDePonto, number>;
  saldo: number;
  trocas: number;
}

/** O ranking de um grupo num mês (empresa 0: os líderes sem empresa). */
export interface RankingDoGrupo {
  grupo: string;
  empresa: number;
  mes: string;
  nomeDoMes: string;
  meses: MesDoRanking[];
  rankingLigado: boolean;
  trocasLigadas: boolean;
  geralLigada: boolean;
  lideres: number;
  comConta: number;
  pontuaram: number;
  pontos: number;
  media: number | null;
  corte: number | null;
  porTipo: Record<TipoDePonto, number>;
  lista: LiderNoRanking[];
}

export interface LancamentoDoLider {
  dia: number;
  tipo: TipoDePonto;
  titulo: string;
  detalhe: string | null;
  pontos: number;
}

/** Um mês do líder: os pontos e a posição no grupo (nula sem pontos). */
export interface MesDoLider {
  mes: string;
  nome: string;
  pontos: number;
  posicao: number | null;
  participantes: number;
}

export type SituacaoDaTroca = 'aguardando' | 'aberto' | 'concluido' | 'cancelado' | 'recusado';

/** Um pedido de um líder, como a empresa vê: nunca o endereço, a pergunta ou a dedicatória. opcao: só no painel. */
export interface TrocaDoLider {
  numero: string;
  feitoEm: string;
  item: string;
  preco: number;
  situacao: SituacaoDaTroca;
  etapa: string | null;
  opcao: string | null;
}

export interface CreditosETrocas {
  saldo: number;
  ganhos: number;
  trocados: number;
  reservado: number;
  trocas: TrocaDoLider[];
}

/** O desenvolvimento de um líder no ranking: o mês dia a dia, os meses anteriores, os créditos e os pedidos. */
export interface RankingDoLider {
  lider: number | null;
  conta: number | null;
  nome: string;
  email: string;
  grupo: string;
  mes: string;
  nomeDoMes: string;
  meses: MesDoRanking[];
  posicao: number | null;
  participantes: number;
  nomeVisivel: boolean;
  pontos: number;
  porTipo: Record<TipoDePonto, number>;
  lancamentos: LancamentoDoLider[];
  /** Os pontos somados no fim de cada dia, do dia 1 até hoje (no mês atual) ou até o fim do mês. */
  acumulado: number[];
  diasNoMes: number;
  historico: MesDoLider[];
  creditos: CreditosETrocas;
  /** Os pontos do 10º lugar do grupo no mês (nulo com menos de 10 pontuando): a linha tracejada da curva. */
  corte: number | null;
}

/** A Loja numa empresa. lider: o id do convite (nulo: quem pediu e já não está na lista da empresa). */
export interface LiderNaLoja {
  lider: number | null;
  nome: string;
  email: string;
  saldo: number;
  ganhos: number;
  trocados: number;
  pedidos: number;
  abertos: number;
  ultimaTroca: string | null;
}

export interface ItemMaisTrocado {
  item: string;
  trocas: number;
  creditos: number;
}

export interface TrocaNaEmpresa {
  lider: number | null;
  nome: string;
  troca: TrocaDoLider;
}

export interface LojaDaEmpresa {
  trocasLigadas: boolean;
  geralLigada: boolean;
  lideresComCreditos: number;
  lideresQueTrocaram: number;
  creditosGanhos: number;
  creditosTrocados: number;
  saldoEmAberto: number;
  pedidosAbertos: number;
  pedidosConcluidos: number;
  maisTrocados: ItemMaisTrocado[];
  lideres: LiderNaLoja[];
  trocas: TrocaNaEmpresa[];
}

// ------------------------------------------------------------------ os nomes

/** Os tipos de ponto, na ordem do servidor, com o que vale cada um (ContasDosPontos.VALE). */
export const TIPOS_DE_PONTO: {
  id: TipoDePonto;
  nome: string;
  curto: string;
  unidade: [string, string];
  como: string;
}[] = [
  {
    id: 'aula',
    nome: 'Aulas concluídas',
    curto: 'Aulas',
    unidade: ['aula', 'aulas'],
    como: '5 por aula assistida até o fim (até 10 aulas por dia)',
  },
  {
    id: 'conteudo',
    nome: 'Conteúdos concluídos',
    curto: 'Conteúdos',
    unidade: ['conteúdo', 'conteúdos'],
    como: '100 por conteúdo concluído',
  },
  {
    id: 'avaliacao',
    nome: 'Avaliações aprovadas',
    curto: 'Avaliações',
    unidade: ['avaliação', 'avaliações'],
    como: '100 pela primeira aprovação em cada módulo',
  },
  {
    id: 'certificado',
    nome: 'Certificados',
    curto: 'Certificados',
    unidade: ['certificado', 'certificados'],
    como: '150 por certificado emitido',
  },
];

export const NOME_DO_TIPO = Object.fromEntries(TIPOS_DE_PONTO.map((t) => [t.id, t])) as Record<
  TipoDePonto,
  (typeof TIPOS_DE_PONTO)[number]
>;

/** A situação de um pedido: o texto e as cores do selo (o texto diz tudo; a cor só ajuda). */
export const SITUACOES_DA_TROCA: Record<
  SituacaoDaTroca,
  { rotulo: string; fundo: string; cor: string }
> = {
  aguardando: { rotulo: 'Aguardando aprovação', fundo: '#FBF0DC', cor: '#7A4D00' },
  aberto: { rotulo: 'Em andamento', fundo: '#E7EEF7', cor: '#2D4F7C' },
  concluido: { rotulo: 'Concluído', fundo: '#E2F2EA', cor: '#17714A' },
  cancelado: { rotulo: 'Cancelado', fundo: '#EDF2EF', cor: '#4A635C' },
  recusado: { rotulo: 'Recusado', fundo: '#F8E6E9', cor: '#A52B40' },
};

// ------------------------------------------------------------------ apoio

/** "12 pontos", "1 ponto": com o ponto de milhar. */
export function plural(n: number, um: string, varios: string): string {
  return `${numero(n)} ${n === 1 ? um : varios}`;
}

/** "dezembro de 2026" → "Dezembro de 2026". */
export function capitalizar(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1);
}

/** "dezembro de 2026" → "dezembro". */
export function soOMes(nome: string): string {
  return nome.split(' de ')[0] ?? nome;
}

/** "2026-12" → "dez". */
export function mesCurto(mes: string): string {
  const [ano, m] = mes.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', { month: 'short' })
    .format(new Date(ano, m - 1, 1))
    .replace('.', '');
}

/** "12 de dez." do dia do mês ("2026-12", 12) → "12 dez". */
export function diaDoMes(mes: string, dia: number): string {
  return `${dia} ${mesCurto(mes)}`;
}

/**
 * O que acontece com os pedidos para os líderes do grupo: liberados, fechados pela chave geral ou desligados na
 * empresa. Fechados, os líderes juntam créditos e veem o catálogo, mas não fazem pedidos.
 */
export function estadoDasTrocas(
  trocasLigadas: boolean,
  geralLigada: boolean,
): { rotulo: string; tom: 'ligado' | 'desligado'; motivo: 'geral' | 'empresa' | null } {
  if (!geralLigada) return { rotulo: 'Pedidos ainda fechados', tom: 'desligado', motivo: 'geral' };
  if (!trocasLigadas) return { rotulo: 'Pedidos desligados na empresa', tom: 'desligado', motivo: 'empresa' };
  return { rotulo: 'Pedidos liberados', tom: 'ligado', motivo: null };
}

/** Uma linha do extrato do mês: as aulas do mesmo conteúdo no mesmo dia viram uma linha só. */
export interface LinhaDoExtrato {
  dia: number;
  tipo: TipoDePonto;
  titulo: string;
  detalhe: string | null;
  pontos: number;
}

/** O extrato do mês, do mais recente para o mais antigo, com as aulas juntas por conteúdo e dia. */
export function extratoDoMes(lancamentos: LancamentoDoLider[]): LinhaDoExtrato[] {
  const linhas: LinhaDoExtrato[] = [];
  const aulas = new Map<string, { linha: LinhaDoExtrato; quantas: number; nome: string | null }>();
  for (const l of lancamentos) {
    if (l.tipo !== 'aula') {
      linhas.push({
        dia: l.dia,
        tipo: l.tipo,
        titulo: l.titulo,
        detalhe: l.detalhe,
        pontos: l.pontos,
      });
      continue;
    }
    const chave = `${l.dia}|${l.titulo}`;
    const grupo = aulas.get(chave);
    if (grupo) {
      grupo.quantas++;
      grupo.linha.pontos += l.pontos;
      continue;
    }
    const linha: LinhaDoExtrato = {
      dia: l.dia,
      tipo: l.tipo,
      titulo: l.titulo,
      detalhe: null,
      pontos: l.pontos,
    };
    aulas.set(chave, { linha, quantas: 1, nome: l.detalhe });
    linhas.push(linha);
  }
  for (const { linha, quantas, nome } of aulas.values()) {
    linha.detalhe =
      quantas === 1 ? (nome ?? '1 aula concluída') : `${numero(quantas)} aulas concluídas`;
  }
  return linhas.reverse();
}
