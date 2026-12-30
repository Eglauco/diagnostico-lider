/*
 * A Loja do Portal do Líder: os tipos que a API devolve (/api/portal/loja) e as contas da tela.
 * O catálogo vem do painel do administrador; as regras (limites, aprovação, tiragem, vagas) ficam no servidor.
 */
import { numero } from '../../compartilhado/formatos';
import { NomeDoIcone } from '../icone';

/** O tom único da Loja: o ícone das miniaturas sem foto e o fundo da prévia da dedicatória. */
export const COR_DA_STORE = '#6cc4ff';

/** Como o item chega: na hora (digital), com data marcada ou pelo correio. */
export type Entrega = 'na-hora' | 'agendado' | 'fisico';

/** O que o líder escolhe ou escreve na confirmação. */
export type Escolha = 'pergunta' | 'turma' | 'destinatario' | 'dedicatoria';

/**
 * Uma foto do item, na S3: o src em 480 px e o srcset com 1.200 px (4:3). Todo item tem as suas (até 5, pelo
 * painel); as iniciais vêm de scripts/fotos-da-loja.
 */
export interface Foto {
  /** O que a foto mostra (vira o texto alternativo e a legenda). */
  legenda: string;
  src: string;
  srcset: string | null;
}

/** Uma tiragem limitada: quantos exemplares por período e quantos ainda restam. */
export interface Edicao {
  total: number;
  restam: number;
  periodo: string;
}

/** "Restam N" só aparece quando é escassez de verdade: um quinto da tiragem ou 5, o que for maior. */
export function restamPoucos(e: Edicao): boolean {
  return e.restam > 0 && e.restam <= Math.max(5, Math.round(e.total * 0.2));
}

/** Uma data de um encontro ao vivo, com as vagas. */
export interface Opcao {
  id: string;
  /** "quinta, 14 de janeiro, às 19h", no horário de Brasília. */
  rotulo: string;
  detalhe: string | null;
  /** Vagas que restam (só vem quando é escassez de verdade: 5 ou menos). */
  restam: number | null;
  inicio: Date;
  fim: Date;
  /** Faltam menos de 2 dias: quem pedir esta data agora já não consegue cancelar. */
  semCancelar: boolean;
}

/** Por que o item não dá para pedir agora (o servidor decide). */
export interface Bloqueio {
  situacao: 'em-breve' | 'esgotado' | 'limite' | 'consulta';
  titulo: string;
  texto: string;
}

export interface ItemDaLoja {
  id: string;
  nome: string;
  /** Uma linha para o cartão. */
  resumo: string;
  preco: number;
  icone: NomeDoIcone;
  entrega: Entrega;
  /** O que você recebe. */
  recebe: string[];
  /** Quando chega. */
  quando: string;
  /** Quem entrega. */
  quem: string;
  /** O limite por pessoa, mostrado antes do clique. */
  limite: string | null;
  /** Até quando dá para cancelar, em texto. */
  cancelamento: string;
  /** As etapas do pedido, do começo à entrega. */
  etapas: string[];
  /** Até que etapa (índice) dá para cancelar; -1: não dá (abre na hora). */
  cancelaAte: number;
  /** Este pedido, para você, passa pela equipe (os créditos ficam reservados até a confirmação). */
  aprovacao: boolean;
  escolha: Escolha | null;
  /** As datas com vaga, da mais perto para a mais longe (só nos encontros ao vivo). */
  opcoes: Opcao[];
  /** As próximas datas que já encheram. */
  esgotadas: Opcao[];
  /** Os minutos de um encontro (nulo: o item não é um encontro). */
  duracao: number | null;
  /** Quando é o encontro em que você já tem vaga. */
  minhaVaga: Date | null;
  novo: boolean;
  fotos: Foto[];
  /** A tiragem limitada, quando há. */
  edicao: Edicao | null;
  /** Quantos pedidos já teve (para "Mais pedidos"). */
  trocas: number;
  bloqueio: Bloqueio | null;
}

/* ---------------------------------------------------------------- O extrato */

export type TipoDeMovimento = 'ganho' | 'boas-vindas' | 'troca' | 'devolucao' | 'ajuste';

/** Uma linha do extrato. Os pedidos aparecem negativos; os ganhos e as devoluções, positivos. */
export interface Movimento {
  id: string;
  quando: Date;
  tipo: TipoDeMovimento;
  valor: number;
  titulo: string;
  detalhe: string | null;
  /** Número do pedido (nas linhas de pedido e de devolução). */
  pedido: string | null;
}

/* ---------------------------------------------------------------- Os pedidos */

export type SituacaoDoPedido = 'aberto' | 'concluido' | 'cancelado' | 'recusado';

/** O encontro ao vivo de um pedido em andamento. */
export interface Encontro {
  inicio: Date;
  fim: Date;
  /** "quinta, 14 de janeiro, às 19h", no horário de Brasília. */
  quando: string;
  /** A data de antes, se a equipe mudou. */
  antes: string | null;
  /** O link da sala (de um dia antes até uma hora depois do fim). */
  sala: string | null;
  /** A sala já deveria estar no ar, e a equipe ainda não pôs o link. */
  semLink: boolean;
  /** Até quando dá para cancelar a vaga. */
  cancelaAte: Date;
  /** O arquivo de agenda (Apple, Outlook e outras), que abre sem senha. */
  agenda: string;
  /** O Google Agenda com tudo preenchido. */
  google: string;
  /** O que você escreveu que quer levar. */
  levar: string | null;
}

export interface Pedido {
  numero: string;
  /** O id do item (nulo se ele saiu do catálogo). */
  item: string | null;
  nome: string;
  icone: NomeDoIcone;
  preco: number;
  feitoEm: Date;
  /** A etapa em que o pedido está (índice em etapas). A última é a conclusão. */
  etapa: number;
  etapas: string[];
  /** Quando cada etapa aconteceu (null: ainda não). */
  datas: (Date | null)[];
  /** A previsão da próxima etapa. */
  previsto: Date | null;
  /** Quando foi cancelado ou recusado. */
  cancelado: Date | null;
  situacao: SituacaoDoPedido;
  /** A escolha feita no pedido: a turma, a pergunta, o endereço. */
  detalhe: string | null;
  rastreio: string | null;
  /** Créditos reservados até a equipe confirmar. */
  reservado: boolean;
  podeCancelar: boolean;
  /** O que o item digital entregue abre. */
  link: string | null;
  /** Por que a equipe recusou ou cancelou. */
  motivo: string | null;
  exemplar: number | null;
  /** O link da sala (de um dia antes até o fim do encontro). */
  sala: string | null;
  /** O encontro ao vivo, enquanto o pedido está em andamento. */
  encontro: Encontro | null;
}

export interface Endereco {
  nome: string;
  cep: string;
  rua: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  uf: string;
}

/** As siglas dos estados, na ordem do seletor. */
export const UFS = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
];

/* ---------------------------------------------------------------- As datas */

const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'America/Sao_Paulo',
});
const MES_CURTO = new Intl.DateTimeFormat('pt-BR', {
  month: 'short',
  timeZone: 'America/Sao_Paulo',
});
const DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', timeZone: 'America/Sao_Paulo' });

/** "3 de dezembro" (e "1º de abril"). */
export function diaEMes(d: Date): string {
  const t = DIA_E_MES.format(d);
  return t.startsWith('1 ') ? t.replace(/^1 /, '1º ') : t;
}

/** "3 dez". */
export function diaCurto(d: Date): string {
  return `${DIA.format(d)} ${MES_CURTO.format(d).replace('.', '')}`;
}

/* ---------------------------------------------------------------- As contas */

/** Sem histórico, a conta usa um conteúdo concluído por semana (100 pontos = 10 créditos). */
export const RITMO_PADRAO = 10;

/** "cerca de 2 semanas no seu ritmo", "cerca de 4 meses concluindo um conteúdo por semana". */
export function prazo(faltam: number, porSemana: number | null): string {
  const ritmo = porSemana ?? RITMO_PADRAO;
  const semanas = Math.max(1, Math.ceil(faltam / ritmo));
  const como = porSemana ? 'no seu ritmo' : 'concluindo um conteúdo por semana';
  if (semanas === 1) return `cerca de 1 semana ${como}`;
  if (semanas <= 8) return `cerca de ${semanas} semanas ${como}`;
  const meses = Math.round(semanas / 4.35);
  if (meses <= 24) return `cerca de ${meses} meses ${como}`;
  return `mais de 2 anos ${como}`;
}

/** Quantas semanas faltam (a mesma conta de `prazo`). */
export function semanasAte(faltam: number, porSemana: number | null): number {
  return Math.max(1, Math.ceil(faltam / (porSemana ?? RITMO_PADRAO)));
}

export const fmt = numero;

/** "1 crédito", "540 créditos". */
export function creditos(n: number): string {
  return `${fmt(n)} ${Math.abs(n) === 1 ? 'crédito' : 'créditos'}`;
}
