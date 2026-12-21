/**
 * Os dados de uma empresa como o Portal do Gestor mostrava (a participação, o resultado do grupo em foto anônima e os
 * líderes), que o painel continua usando: a aba Resultado, a apresentação para a diretoria e o Desenvolvimento.
 * O Portal do Gestor saiu em 21/12/2026; os nomes com Rh ficaram para casar com o servidor (RhDtos).
 */
import { MarcaEmpresa } from '../compartilhado/tema-marca';

export type SituacaoLider = 'COMECOU' | 'ABRIU' | 'NAO_ABRIU' | 'RESPONDEU';

export interface LiderRh {
  id: number;
  nome: string;
  cargo: string | null;
  email: string;
  /** Só nos líderes sem empresa: o diagnóstico da empresa não pede WhatsApp (desde 20/12/2026). */
  whatsapp: string | null;
  situacao: SituacaoLider;
  enviadoEm: string | null;
  envios: number;
  primeiroAcessoEm: string | null;
  ultimoAcessoEm: string | null;
  acessos: number;
  respondeuEm: string | null;
  respondidas: number | null;
  perguntas: number | null;
  /** O link pessoal (só de quem falta). */
  link: string | null;
  /** O e-mail voltou ou foi para o spam. */
  alerta: string | null;
  /** PLANILHA, MANUAL ou LINK (começou sozinho pelo link aberto da empresa). */
  origem: 'PLANILHA' | 'MANUAL' | 'LINK';
  /** Já respondeu e começou de novo (respondidas e perguntas são da tentativa nova). */
  respondendoDeNovo: boolean;
}

export interface GrupoRh {
  codigo: SituacaoLider;
  titulo: string;
  dica: string;
  lideres: LiderRh[];
}

export interface ParticipacaoRh {
  total: number;
  responderam: number;
  comecaram: number;
  abriram: number;
  naoAbriram: number;
  /** Quantos entraram pelo link aberto da empresa, sem convite. */
  peloLink: number;
  hoje: number;
  ultimaResposta: string | null;
  inativos: number;
  grupos: GrupoRh[];
}

export interface PainelRh {
  empresa: MarcaEmpresa;
  encerraEm: string | null;
  encerrada: boolean;
  participacao: ParticipacaoRh;
  /** Concluídos, inclusive quem respondeu pelo link aberto (sem convite). */
  concluidos: number;
  agora: string;
}

export interface FaixaRh {
  codigo: string;
  titulo: string;
  leitura: string | null;
  minimo: number;
  maximo: number;
  quantidade: number;
  percentual: number;
  acoes: string[];
}

export interface DimensaoRh {
  codigo: string;
  nome: string;
  media: number;
  menor: number;
  maior: number;
  emAlerta: number;
  fortes: number;
  referencia: number | null;
  acao: string | null;
  destaque: 'forte' | 'fragil' | null;
}

export interface ParteFaixa {
  codigo: string;
  rotulo: string;
  quantidade: number;
  percentual: number;
}

export interface GrupoCargoRh {
  nome: string;
  outros: boolean;
  lideres: number;
  media: number;
  faixaDaMedia: string | null;
  faixas: ParteFaixa[];
  travados: number;
  dimensoes: { media: number | null; faixa: string | null }[];
}

export interface TempoRh {
  rotulo: string;
  lideres: number;
  oculto: boolean;
  media: number | null;
  faixaDaMedia: string | null;
  faixas: ParteFaixa[];
}

export interface PorCargoRh {
  grupos: GrupoCargoRh[];
  maisTravado: GrupoCargoRh | null;
  dimensoes: string[];
  tempos: TempoRh[];
  notaAnonimato: string | null;
  notaSemCargo: string | null;
}

export interface OpcaoRh {
  letra: string;
  texto: string;
  pontos: number;
  quantidade: number;
  percentual: number;
  maisEscolhida: boolean;
}

export interface PerguntaRh {
  numero: number;
  dimensao: string | null;
  enunciado: string;
  respondentes: number;
  indice: number;
  alerta: number;
  opcoes: OpcaoRh[];
}

export interface DadosRh {
  situacao: string | null;
  explicacao: string | null;
  periodo: string;
  questionario: string;
  nota: string | null;
  participacao: { iniciaram: number; concluiram: number; emAndamento: number; taxaConclusao: number; tempoMediano: string };
  indice: { media: number; mediana: number; menor: number; maior: number };
  referencia: { media: number; lideres: number; comparacao: string } | null;
  faixaDaMedia: FaixaRh;
  faixas: FaixaRh[];
  destaques: { codigo: string; titulo: string; texto: string }[];
  /** Quantos líderes concluíram com cada índice e faixa (somados, sem identificação), em ordem de índice. */
  pontos: { indice: number; faixa: string; quantidade: number }[];
  limites: { alerta: number; forte: number };
  dimensoes: DimensaoRh[];
  porCargo: PorCargoRh | null;
  perguntas: PerguntaRh[];
  notaVersoes: string | null;
}

export interface ResultadoRh {
  estado: 'AGUARDANDO' | 'PARCIAL' | 'FINAL';
  concluidos: number;
  minimo: number;
  respostas: number;
  atualizadoEm: string | null;
  novas: number;
  faltamParaAtualizar: number;
  faltamParaAbrir: number;
  dados: DadosRh | null;
}

/** "(11) 98765-4321" ou "11987654321" → "5511987654321" (o wa.me pede o país). */
export function numeroWhatsapp(bruto: string | null | undefined): string | null {
  if (!bruto) return null;
  if (bruto.trim().startsWith('+')) {
    const internacional = bruto.replace(/\D/g, '');
    return internacional.length >= 8 ? internacional : null;
  }
  const d = bruto.replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return d;
  if (d.length === 10 || d.length === 11) return `55${d}`;
  return null;
}

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? nome;
}
