import type { IconeDoAssunto } from '../../compartilhado/assuntos-do-suporte';

/*
 * O que o servidor manda para o Suporte do portal (SuporteDtos.java). As frases vêm prontas de lá: o site, o app, o aviso do
 * celular e o e-mail dizem sempre o mesmo.
 */

export interface Funcionamento {
  aberto: boolean;
  /** "Atendendo agora", "Fechado agora". */
  titulo: string;
  frase: string;
  volta: string | null;
  fecha: string | null;
  semana: { dias: string; horas: string }[];
}

export interface DaEquipe {
  nome: string;
  foto: string | null;
}

export interface Dica {
  pergunta: string;
  resposta: string;
  link: string | null;
  linkTexto: string | null;
}

export interface Assunto {
  id: number;
  nome: string;
  icone: IconeDoAssunto;
  dicas: Dica[];
}

export interface Contexto {
  onde: string | null;
  conteudo: string | null;
  aula: string | null;
  segundos: number | null;
  app: boolean;
  aparelho: string | null;
  versao: string | null;
}

export interface Fila {
  /** 0: fora do horário. */
  posicao: number;
  naFrente: number;
  titulo: string;
  espera: string;
  demorou: boolean;
  media: string | null;
  atendendo: string | null;
}

/** O que a barra que acompanha a pessoa pelo portal diz. chama: é a vez dela. */
export interface Barra {
  texto: string;
  tom: 'fila' | 'conversa' | 'chama';
}

export type Resolveu = 'sim' | 'em-parte' | 'nao';

export interface Avaliacao {
  /** Ainda dá para avaliar (ou mudar a nota). */
  pode: boolean;
  nota: number | null;
  resolveu: Resolveu | null;
  comentario: string | null;
}

export type Situacao = 'fila' | 'conversa' | 'encerrado';
export type Fim = 'resolvido' | 'nao-resolvido' | 'inatividade' | 'desistencia';

export interface Estado {
  id: number;
  protocolo: string;
  situacao: Situacao;
  /** Deixado com a equipe fechada: espera sem relógio. */
  recado: boolean;
  assunto: string | null;
  contexto: Contexto;
  fila: Fila | null;
  atendente: DaEquipe | null;
  lidaPelaEquipe: number;
  lidaPorMim: number;
  ultimaSeq: number;
  versao: number;
  novas: number;
  abertoEm: string;
  encerradoEm: string | null;
  fim: Fim | null;
  fimPorExtenso: string | null;
  /** Até quando dá para continuar a mesma conversa (nulo: não dá). */
  reabreAte: string | null;
  perguntou: boolean;
  /** Quando ela encerra sozinha se a pessoa não responder (nulo: não há prazo). */
  encerraEm: string | null;
  /** Nula enquanto ele não encerra. */
  avaliacao: Avaliacao | null;
  barra: Barra | null;
}

export interface ImagemDaConversa {
  /** Nula: o prazo de guarda acabou, e ela foi apagada. */
  url: string | null;
  largura: number;
  altura: number;
}

export interface Mensagem {
  seq: number;
  chave: string;
  de: 'eu' | 'equipe' | 'sistema';
  nome: string | null;
  foto: string | null;
  tipo: 'texto' | 'imagem' | 'aviso';
  texto: string | null;
  imagem: ImagemDaConversa | null;
  /** O código do aviso do sistema (o texto já vem pronto). */
  aviso: string | null;
  em: string;
}

export interface Conversa {
  estado: Estado;
  mensagens: Mensagem[];
}

/** Uma linha de "Meus atendimentos". */
export interface Resumo {
  id: number;
  protocolo: string;
  situacao: Situacao;
  assunto: string | null;
  comeco: string;
  abertoEm: string;
  ultima: string;
  encerradoEm: string | null;
  fim: Fim | null;
  fimPorExtenso: string | null;
  nota: number | null;
  podeReabrir: boolean;
  novas: number;
}

export interface Lista {
  atendimentos: Resumo[];
  temMais: boolean;
}

export interface Inicio {
  ligado: boolean;
  /** O recado da equipe para todos (uma instabilidade, por exemplo). */
  aviso: string | null;
  funcionamento: Funcionamento;
  equipe: DaEquipe[];
  atendendo: string | null;
  media: string | null;
  assuntos: Assunto[];
  atual: Estado | null;
  ultimos: Resumo[];
  total: number;
  registro: string;
}

/** O que vai junto com a primeira mensagem para a equipe entender onde a pessoa estava. */
export interface ContextoDoPedido {
  onde?: string | null;
  conteudo?: string | null;
  aula?: string | null;
  segundos?: number | null;
  aparelho?: string | null;
}

/** O que a linha avisa do Suporte. */
export type AvisoDoSuporte =
  | { t: 'suporte'; a: number; e: Estado; m: Mensagem[] }
  | { t: 'suporte-digitando'; a: number }
  | { t: 'suporte-ajustes' };
