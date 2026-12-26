import type { Membro } from '../comunidade/dados-da-comunidade';

/**
 * Os tipos das Mensagens como a API os manda (/api/portal/mensagens). Uma conversa é sempre o código do perfil da outra
 * pessoa, o mesmo de /comunidade/lider/{codigo}. Datas em ISO-8601 (UTC); o dia de um combinado, em AAAA-MM-DD.
 */

/** A outra pessoa, com os mesmos campos de um membro da comunidade. */
export type Pessoa = Membro;

/**
 * nova: ainda não há conversa (o que a pessoa escrever vira um pedido). Quem teve o pedido recusado continua vendo
 * "pedido-enviado": a recusa nunca é contada.
 */
export type Situacao = 'nova' | 'pedido-enviado' | 'pedido-recebido' | 'aceita';

/** Por que não dá para escrever agora (nulo: dá). A frase vem pronta do servidor, para o lugar do campo. */
export type Impedimento =
  | 'regras'
  | 'ativar'
  | 'desligadas'
  | 'suspensa'
  | 'esperando'
  | 'bloqueada'
  | 'indisponivel'
  | 'pausadas'
  | 'so-conhecidos'
  | 'cota';

/** O número do ícone. disponivel falso: ninguém vê o ícone nem as entradas. */
export interface Contador {
  conversas: number;
  pedidos: number;
  total: number;
  disponivel: boolean;
}

export interface Ajustes {
  /** Nulo: ainda não escolheu (a tela "A primeira vez"). */
  ligadas: boolean | null;
  mostrarLeitura: boolean;
  textoNoAviso: boolean;
  porEmail: boolean;
  aceitouRegras: boolean;
  suspensaAte: string | null;
  /** O id da decisão, para /comunidade/moderacao/{id}. */
  decisao: string | null;
}

/** De onde veio o pedido: o tema do perfil que a pessoa tocou ou a conversa do mural. */
export interface Sobre {
  tipo: 'tema' | 'post';
  texto: string;
  post: string | null;
}

export type TipoDaMensagem = 'texto' | 'trecho' | 'combinado' | 'como-foi' | 'olhares';

/** Uma aula com o minuto marcado (segundos nulos: a aula toda; aula nula: o conteúdo; nome nulo: saiu do ar). */
export interface Trecho {
  conteudo: string;
  conteudoNome: string | null;
  aula: string | null;
  numero: number | null;
  nome: string | null;
  segundos: number | null;
}

export interface Combinado {
  id: string;
  /** A mensagem do cartão dele. */
  seq: number;
  meu: boolean;
  texto: string;
  dia: string;
  criadoEm: string;
  trecho: Trecho | null;
  situacao: 'aberto' | 'feito' | 'ainda-nao' | 'desfeito';
  /** O outro (ou você, no do outro) está junto. */
  junto: boolean;
  remarcado: number;
  respondidoEm: string | null;
}

export type ComoFicou = 'feito' | 'ainda-nao' | 'remarcado' | 'desfeito';

/** O que a pessoa contou naquele momento (fica na mensagem, mesmo que o combinado mude depois). */
export interface ComoFoi {
  como: ComoFicou;
  aconteceu: string | null;
  diferente: string | null;
  dia: string | null;
}

/** Mesma aula, dois olhares: uma pergunta para os dois, e as respostas abrem juntas. */
export interface Olhares {
  id: string;
  meu: boolean;
  pergunta: string;
  trecho: Trecho;
  abertoEm: string | null;
  minhaResposta: { texto: string; em: string } | null;
  /** texto nulo: já respondeu, e abre quando você responder. */
  outraResposta: { texto: string | null; em: string } | null;
}

export interface Reacao {
  reacao: string;
  minha: boolean;
}

export interface Mensagem {
  seq: number;
  /** O uuid de quem escreveu: a mesma mensagem antes e depois de chegar ao servidor. */
  chave: string;
  minha: boolean;
  tipo: TipoDaMensagem;
  texto: string | null;
  em: string;
  editada: boolean;
  apagada: boolean;
  contaExcluida: boolean;
  /** Apagada há pouco: o texto não aparece mais, mas ainda dá para incluir numa denúncia. */
  guardada: boolean;
  /** Só nas suas de texto, por 15 minutos. */
  editavelAte: string | null;
  responde: {
    seq: number;
    minha: boolean;
    tipo: TipoDaMensagem;
    resumo: string;
    apagada: boolean;
  } | null;
  /** No máximo uma de cada pessoa. */
  reacoes: Reacao[];
  trecho: Trecho | null;
  combinado: Combinado | null;
  comoFoi: ComoFoi | null;
  olhares: Olhares | null;
  /** Só nas que você recebeu. */
  alerta: 'link' | 'pix' | 'fora' | 'ofensa' | null;
}

/** Uma linha da lista. */
export interface Item {
  codigo: string;
  /** Nula: a conta foi excluída (e o nome é "Conta excluída"). */
  pessoa: Pessoa | null;
  nome: string;
  situacao: Situacao;
  sobre: Sobre | null;
  ultima: {
    seq: number;
    minha: boolean;
    tipo: TipoDaMensagem;
    /** Pronto, sem "Você:" nem ícone (a tela põe pelo tipo). */
    resumo: string;
    em: string;
    apagada: boolean;
    lida: boolean | null;
  } | null;
  /** Aceitou o seu pedido e ainda não escreveu, ou respondeu aos dois olhares (e as respostas abriram). */
  novidade: 'aceitou' | 'olhares' | null;
  naoLidas: number;
  marcadaNaoLida: boolean;
  silenciada: boolean;
  fixada: boolean;
  arquivada: boolean;
  /** Você bloqueou esta pessoa (ela nunca sabe). */
  bloqueada: boolean;
  rascunho: string | null;
  combinadosAbertos: number;
  em: string;
  versao: number;
}

/** O cartão "É hoje", no alto da lista. */
export interface Hoje {
  codigo: string;
  pessoa: Pessoa | null;
  nome: string;
  combinado: Combinado;
}

export interface Inicio {
  eu: { codigo: string; nome: string; mentor: boolean };
  ajustes: Ajustes;
  contador: Contador;
  conversas: Item[];
  hoje: Hoje[];
}

export interface EmComum {
  temas: string[];
  conteudos: { slug: string; nome: string }[];
  momento: string | null;
  conversaramNoMural: boolean;
}

export interface Conversa {
  codigo: string;
  pessoa: Pessoa | null;
  nome: string;
  situacao: Situacao;
  sobre: Sobre | null;
  impedimento: Impedimento | null;
  frase: string | null;
  /**
   * A outra pessoa está recebendo mensagens suas. O que a tela mostra dela (o perfil, o "É hoje") depende só disto, nunca
   * do motivo: quem bloqueou, quem desligou e quem a equipe pausou aparecem do mesmo jeito.
   */
  recebe: boolean;
  versao: number;
  /** A mais antiga primeiro, sempre até o fim da conversa. */
  mensagens: Mensagem[];
  temAntes: boolean;
  /** Até onde você tinha lido: a primeira não lida é a primeira do outro depois dela. */
  lidaAte: number;
  /** Só se os dois mostram quando leram. */
  lidaPelaOutra: number | null;
  silenciada: boolean;
  fixada: boolean;
  arquivada: boolean;
  rascunho: string | null;
  bloqueada: boolean;
  combinados: Combinado[];
  aulas: Trecho[];
  temas: string[];
  emComum: EmComum | null;
  naComunidadeDesde: string | null;
  ajudou: number;
}

/** O que GET /{codigo}/mudancas traz desde a versão que a tela tem. */
export interface Mudancas {
  versao: number;
  recarregar: boolean;
  situacao: Situacao;
  impedimento: Impedimento | null;
  frase: string | null;
  recebe: boolean;
  lidaPelaOutra: number | null;
  mensagens: Mensagem[];
}

/** A resposta de tudo o que grava numa conversa. */
export interface Gravada {
  versao: number;
  situacao: Situacao;
  mensagem: Mensagem;
  /** Nulo: a conversa não está mais na lista (o pedido foi apagado, por exemplo). */
  item: Item | null;
}

export interface Escrever {
  chave: string;
  tipo: 'texto' | 'trecho' | 'combinado' | 'olhares';
  texto?: string;
  respondeA?: number;
  tema?: string;
  post?: string;
  conteudo?: string;
  aula?: string;
  segundos?: number;
  dia?: string;
  fuso?: string;
  resposta?: string;
}

/** O que a pessoa contou de um combinado (POST /combinados/{id}/resposta), sem a chave. */
export interface RespostaDoCombinado {
  como: ComoFicou;
  aconteceu?: string;
  diferente?: string;
  dia?: string;
}

export interface Alguem {
  pessoa: Pessoa;
  motivo: string | null;
  situacao: Situacao;
}

/** GET /pessoas: com quem começar uma conversa. */
export interface ParaQuem {
  /** Não dá para começar nenhuma agora (as listas vêm vazias). Com "so-conhecidos", só com quem já se falou no mural. */
  impedimento: Impedimento | null;
  frase: string | null;
  temas: { nome: string; lideres: number }[];
  tema: string | null;
  doTema: Alguem[];
  jaConversaram: Alguem[];
  achadas: Alguem[];
}

/** Uma mensagem que a busca achou (texto: o pedaço em volta do que foi digitado). */
export interface Achada {
  codigo: string;
  pessoa: Pessoa | null;
  nome: string;
  seq: number;
  minha: boolean;
  texto: string;
  em: string;
}

export interface ResultadoDaBusca {
  pessoas: Item[];
  mensagens: Achada[];
}

/** O que o botão do perfil precisa saber. */
export interface SituacaoComAlguem {
  situacao: Situacao;
  impedimento: Impedimento | null;
  frase: string | null;
  /** Se a pessoa recebe mensagens, mesmo quando o impedimento é seu. */
  recebe: boolean;
}

/** O que a linha (WebSocket) avisa. Ela só avisa: tudo o que grava vai pela API. */
export type AvisoDaLinha =
  | { t: 'oi' }
  | {
      t: 'mudou';
      c: string;
      v: number;
      s: Situacao;
      m: Mensagem | null;
      i: Item | null;
      n: Contador;
    }
  | { t: 'lida'; c: string; ate: number; de: 'eu' | 'outra'; i?: Item | null; n?: Contador | null }
  | { t: 'digitando'; c: string }
  | { t: 'lista' }
  | { t: 'contador'; n: Contador };

/** Uma mensagem na tela: a do servidor ou a que ainda está saindo deste aparelho. */
export interface NaTela extends Mensagem {
  envio?: 'enviando' | 'falhou';
  /** Por que não saiu, quando o servidor disse. */
  falha?: string;
}
