import type { Href } from 'expo-router';

import type { NomeDoIcone } from '@/ui/icones';

import { LOJA_NO_APP } from './loja';

/**
 * As regras do push no app, sem a biblioteca nem a rede. Os assuntos e os canais do Android são os mesmos do servidor
 * (backend/.../portal/AssuntoDoPush.java): mude os dois juntos. Um canal que não existe no aparelho não mostra nada.
 */
export type AssuntoDoPush = 'COMUNIDADE' | 'LOJA' | 'ESTUDOS' | 'MENTOR' | 'MENSAGENS' | 'SUPORTE';

export interface Assunto {
  id: AssuntoDoPush;
  /** Só para quem é mentor (os outros não veem o assunto nem o canal). */
  doMentor?: boolean;
  /** Só para quem usa as mensagens (a equipe do painel não usa). */
  dasMensagens?: boolean;
  /** Aparece por cima da tela do celular: alguém está do outro lado, esperando. */
  porCima?: boolean;
  /** O canal do Android (nos ajustes do sistema, a pessoa vê o nome e a descrição). */
  canal: string;
  nome: string;
  descricao: string;
  icone: NomeDoIcone;
}

const TODOS: Assunto[] = [
  {
    id: 'MENTOR',
    canal: 'mentor',
    nome: 'Perguntas das suas aulas',
    descricao: 'Uma dúvida nova num conteúdo seu e o lembrete das que esperam resposta.',
    icone: 'aulas',
    doMentor: true,
  },
  {
    id: 'MENSAGENS',
    canal: 'mensagens',
    nome: 'Mensagens',
    descricao: 'Quem escreveu para você, os pedidos de conversa e o dia dos seus combinados.',
    icone: 'conversa',
    dasMensagens: true,
    porCima: true,
  },
  {
    id: 'SUPORTE',
    canal: 'suporte',
    nome: 'Suporte',
    descricao: 'A sua vez na fila e as respostas da equipe.',
    icone: 'suporte',
    porCima: true,
  },
  {
    id: 'COMUNIDADE',
    canal: 'comunidade',
    nome: 'Comunidade',
    descricao: 'Respostas às suas conversas e às suas perguntas nas aulas, e conversas novas no que você segue.',
    icone: 'comunidade',
  },
  {
    id: 'LOJA',
    canal: 'loja',
    nome: 'Loja',
    descricao: 'O andamento dos seus pedidos e os itens que você pediu para acompanhar.',
    icone: 'loja',
  },
  {
    id: 'ESTUDOS',
    canal: 'estudos',
    nome: 'Estudos',
    descricao: 'Certificado pronto e o que você pediu para lembrar.',
    icone: 'certificado',
  },
];

/** Quem está no app, para os assuntos: o das perguntas das aulas é só dos mentores, e o das mensagens, de quem usa. */
export interface QuemRecebe {
  mentor: boolean;
  mensagens: boolean;
}

export const assuntosDe = (quem: QuemRecebe): Assunto[] =>
  TODOS.filter(
    (a) => (quem.mentor || !a.doMentor) && (quem.mensagens || !a.dasMensagens) && (LOJA_NO_APP || a.id !== 'LOJA'),
  );

/** O canal das mensagens e do Suporte das 21h às 8h: aparecem no celular, sem som. Não é um assunto. */
export const CANAL_DA_NOITE = {
  canal: 'mensagens-noite',
  nome: 'Mensagens e Suporte à noite',
  descricao: 'O que chega das 21h às 8h, sem som.',
} as const;

// ------------------------------------------------------------------ o convite

/** De onde veio o convite para ativar: o texto fala do que a pessoa acabou de fazer. */
export type MotivoDoConvite =
  'comunidade' | 'pergunta' | 'mentor' | 'loja' | 'encontro' | 'mensagens' | 'suporte' | 'avisos';

export const CONVITES: Record<MotivoDoConvite, { titulo: string; texto: string }> = {
  comunidade: {
    titulo: 'Saiba quando responderem',
    texto: 'Quando chegar uma resposta na conversa, avisamos no seu celular, e você continua de onde parou.',
  },
  pergunta: {
    titulo: 'Saiba quando a resposta chegar',
    texto: 'Quando responderem a sua pergunta, avisamos no seu celular, e o toque abre a resposta.',
  },
  mentor: {
    titulo: 'Saiba quando perguntarem',
    texto: 'Quando um líder tirar uma dúvida numa aula sua, avisamos no seu celular.',
  },
  loja: {
    titulo: 'Acompanhe o seu pedido',
    texto: 'Quando o pedido andar, avisamos no seu celular.',
  },
  encontro: {
    titulo: 'Não perca a hora do encontro',
    texto: 'Um dia antes e uma hora antes, avisamos no seu celular.',
  },
  mensagens: {
    titulo: 'Saiba quando escreverem para você',
    texto: 'Quando chegar uma mensagem ou aceitarem o seu pedido, avisamos no seu celular, e o toque abre a conversa.',
  },
  suporte: {
    titulo: 'Saiba quando chegar a sua vez',
    texto: 'Pode fechar o app: avisamos no seu celular quando a equipe responder, e o toque abre a conversa.',
  },
  avisos: {
    titulo: 'Receba os avisos no celular',
    texto: LOJA_NO_APP
      ? 'Mensagens, respostas do Suporte e da comunidade, pedidos da Loja e certificados prontos.'
      : 'Mensagens, respostas do Suporte e da comunidade, e certificados prontos.',
  },
};

/**
 * Os botões do convite. No iPhone, a tela que vem antes da pergunta do sistema tem um só, "Continuar", que sempre a abre: sem
 * "Agora não", sem X e sem fechar tocando fora (App Store, 5.1.1(iv)). Quem não quer responde ao próprio iPhone. Depois da
 * resposta, ou se algo falhar, dá para fechar: ninguém fica preso.
 */
export const botoesDoConvite = (iphone: boolean, semResposta: boolean, falhou: boolean) => ({
  soContinuar: iphone && !falhou,
  daParaFechar: !iphone || falhou || !semResposta,
});

/** Os convites que a pessoa já dispensou com "Agora não". */
export interface Dispensas {
  vezes: number;
  em: number;
}

const DIA = 86_400_000;
const ENTRE_CONVITES = 30 * DIA;
const MAXIMO_DE_CONVITES = 3;

/** Depois de um "Agora não", o próximo convite espera 30 dias; no terceiro, o app não convida mais. */
export const podeConvidar = (d: Dispensas | null, agora: number) =>
  !d || (d.vezes < MAXIMO_DE_CONVITES && agora - d.em >= ENTRE_CONVITES);

// ------------------------------------------------------------------ o aparelho no servidor

/** O que este aparelho já contou ao servidor (guardado no cofre). */
export interface Registro {
  /** O e-mail da conta: outra pessoa no mesmo celular começa do zero. */
  conta: string;
  /** A pessoa desligou os avisos neste celular (não é a permissão do sistema). */
  desligado: boolean;
  token: string | null;
  fuso: string;
  versao: string;
  em: number;
}

/** O registro ainda vale: menos de um dia, e nem o fuso (a pessoa viajou) nem a versão do app mudaram. */
export const registroEmDia = (r: Registro, fuso: string, versao: string, agora: number) =>
  !!r.token && r.fuso === fuso && r.versao === versao && agora - r.em < DIA && r.em <= agora;

// ------------------------------------------------------------------ o toque na notificação

/**
 * O que o servidor manda junto da notificação: o caminho do portal, o número do aviso (o resumo não tem número) e, nas
 * mensagens entre líderes, com quem é a conversa (essas não passam pelo sino).
 */
export function dadosDaNotificacao(dados: unknown): {
  url: string | null;
  aviso: string | null;
  conversa: string | null;
} {
  const d = (dados && typeof dados === 'object' ? dados : {}) as { url?: unknown; aviso?: unknown; conversa?: unknown };
  return {
    url: typeof d.url === 'string' && d.url.startsWith('/') ? d.url : null,
    aviso: typeof d.aviso === 'string' && /^\d+$/.test(d.aviso) ? d.aviso : null,
    conversa: typeof d.conversa === 'string' && d.conversa ? d.conversa : null,
  };
}

/** A etiqueta que o servidor dá às notificações de uma conversa no Android (backend/.../portal/PushDasConversas.java). */
const ETIQUETA_DA_CONVERSA = /[?&]tag=conversa-/;

/** A notificação é de uma conversa. Com o app fechado, o Android a mostra sozinho e só a etiqueta conta isso. */
export const ehDeConversa = (identificador: string, dados: unknown) =>
  !!dadosDaNotificacao(dados).conversa || ETIQUETA_DA_CONVERSA.test(identificador);

/** O número do atendimento do Suporte de que a notificação fala, pelo link ou pela etiqueta (nulo: ela não é do Suporte). */
export function doAtendimento(identificador: string, dados: unknown): number | null {
  const [, id] =
    /^\/portal-lider\/suporte\/(\d+)/.exec(dadosDaNotificacao(dados).url ?? '') ??
    /[?&]tag=suporte-(\d+)/.exec(identificador) ??
    [];
  return id ? Number(id) : null;
}

/** O endereço de uma rota como o expo-router mostra ("/post/12"), para saber se a pessoa já está nela. */
export function caminhoDaRota(rota: Href | null): string | null {
  if (!rota) return null;
  if (typeof rota === 'string') return rota.split('?')[0];
  const parametros = (rota.params ?? {}) as Record<string, unknown>;
  return String(rota.pathname).replace(/\[(\w+)\]/g, (_, nome: string) => String(parametros[nome] ?? ''));
}
