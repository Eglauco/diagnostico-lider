import type { Href } from 'expo-router';

import type { NomeDoIcone } from '@/ui/icones';

/**
 * As regras do push no app, sem a biblioteca nem a rede. Os assuntos e os canais do Android são os mesmos do servidor
 * (backend/.../portal/AssuntoDoPush.java): mude os dois juntos. Um canal que não existe no aparelho não mostra nada.
 */
export type AssuntoDoPush = 'COMUNIDADE' | 'LOJA' | 'ESTUDOS';

export interface Assunto {
  id: AssuntoDoPush;
  /** O canal do Android (nos ajustes do sistema, a pessoa vê o nome e a descrição). */
  canal: string;
  nome: string;
  descricao: string;
  icone: NomeDoIcone;
}

export const ASSUNTOS: Assunto[] = [
  {
    id: 'COMUNIDADE',
    canal: 'comunidade',
    nome: 'Comunidade',
    descricao: 'Respostas às suas conversas e conversas novas no que você segue.',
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
    descricao: 'Certificado pronto, a estreia que você espera e o que você pediu para lembrar.',
    icone: 'certificado',
  },
];

// ------------------------------------------------------------------ o convite

/** De onde veio o convite para ativar: o texto fala do que a pessoa acabou de fazer. */
export type MotivoDoConvite = 'lembrete' | 'comunidade' | 'loja' | 'avisos';

export const CONVITES: Record<MotivoDoConvite, { titulo: string; texto: string }> = {
  lembrete: {
    titulo: 'Quer o aviso no celular?',
    texto: 'No dia da estreia, avisamos aqui no seu celular. Sem isso, o lembrete aparece só dentro do app.',
  },
  comunidade: {
    titulo: 'Saiba quando responderem',
    texto: 'Quando chegar uma resposta na conversa, avisamos no seu celular, e você continua de onde parou.',
  },
  loja: {
    titulo: 'Acompanhe o seu pedido',
    texto: 'Quando o pedido andar, avisamos no seu celular.',
  },
  avisos: {
    titulo: 'Receba os avisos no celular',
    texto: 'Respostas na comunidade, pedidos da Loja, certificados prontos e as estreias que você espera.',
  },
};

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

/** O que o servidor manda junto da notificação: o caminho do portal e o número do aviso (o resumo não tem número). */
export function dadosDaNotificacao(dados: unknown): { url: string | null; aviso: string | null } {
  const d = (dados && typeof dados === 'object' ? dados : {}) as { url?: unknown; aviso?: unknown };
  return {
    url: typeof d.url === 'string' && d.url.startsWith('/') ? d.url : null,
    aviso: typeof d.aviso === 'string' && /^\d+$/.test(d.aviso) ? d.aviso : null,
  };
}

/** O endereço de uma rota como o expo-router mostra ("/post/12"), para saber se a pessoa já está nela. */
export function caminhoDaRota(rota: Href | null): string | null {
  if (!rota) return null;
  if (typeof rota === 'string') return rota.split('?')[0];
  const parametros = (rota.params ?? {}) as Record<string, unknown>;
  return String(rota.pathname).replace(/\[(\w+)\]/g, (_, nome: string) => String(parametros[nome] ?? ''));
}
