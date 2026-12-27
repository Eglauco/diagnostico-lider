import type { AulaDaFila, AvisoPorEmail, ItemDaFila, PerguntaAoMentor, Pessoa, QuemVeONome } from '@/api/tipos';

import { numero } from './formatos';

/*
 * As perguntas das aulas como o site as mostra: CÓPIA de frontend/src/app/portal/comunidade/perguntas-do-portal.ts (os
 * limites e quem escreve), quem-ve-o-nome.ts, pergunta-ao-mentor.ts, perguntas-da-aula.ts (a ordem) e de
 * frontend/src/app/compartilhado/fila-de-perguntas.ts (a fila do mentor). Mude juntos. No servidor, os limites estão em
 * RegrasDaComunidade.java e quem vê o nome em QuemVeONome.java.
 */

/** Até onde vai uma pergunta e uma resposta (o servidor recusa acima disso). */
export const LIMITE_DA_PERGUNTA = 600;
export const LIMITE_DA_RESPOSTA_DA_AULA = 4000;
/** Quantas perguntas cabem numa conversa, com as do "Perguntar de novo". */
export const PERGUNTAS_POR_CONVERSA = 10;

// ------------------------------------------------------------------ quem é quem

type Quem = Pick<Pessoa, 'papeis' | 'mentor'> | null | undefined;

/** O mentor desta conta (nulo para quem não é). */
export const mentorDe = (pessoa: Quem) => pessoa?.mentor ?? null;

/**
 * O cadastro de mentor que aparece no lugar do perfil da pessoa, nas respostas e na comunidade. O da conta de demonstração não tem página:
 * nela, o que os outros veem é o perfil.
 */
export const cadastroDeMentor = (pessoa: (Quem & Partial<Pick<Pessoa, 'demonstracao'>>) | null | undefined) =>
  pessoa?.demonstracao ? null : mentorDe(pessoa);

const ehLider = (pessoa: Quem) => !!pessoa?.papeis.includes('LIDER');
const ehEquipe = (pessoa: Quem) => !!pessoa?.papeis.includes('EQUIPE');

/** Só mentor: fica fora do ranking e da Loja (os créditos são dos líderes). */
export const soMentor = (pessoa: Quem) => !!mentorDe(pessoa) && !ehLider(pessoa) && !ehEquipe(pessoa);

/** Perguntar e marcar: o líder e o mentor (a equipe do painel só lê). */
export const podePerguntar = (pessoa: Quem) => !!mentorDe(pessoa) || (ehLider(pessoa) && !ehEquipe(pessoa));

// ------------------------------------------------------------------ perguntar

export const QUEM_VE_O_NOME: readonly { id: QuemVeONome; nome: string; explica: string }[] = [
  { id: 'NINGUEM', nome: 'Ninguém', explica: 'Seu nome não aparece para ninguém, nem para o mentor.' },
  { id: 'MENTOR', nome: 'Só o mentor', explica: 'O mentor vê o seu nome. Na aula, a pergunta aparece sem ele.' },
  {
    id: 'TODOS',
    nome: 'Todos na aula',
    explica: 'Seu nome aparece na pergunta para todos que assistem a esta aula.',
  },
];

/** A linha do alto da sua pergunta: quem pode ver que ela é sua. */
export const SUA_PERGUNTA: Record<QuemVeONome, string> = {
  NINGUEM: 'Sua pergunta · sem o seu nome',
  MENTOR: 'Sua pergunta · só o mentor vê o nome',
  TODOS: 'Sua pergunta · com o seu nome',
};

/** As perguntas de uma aula: as suas primeiro (a mais nova no topo) e as dos colegas na ordem do servidor. */
export const perguntasNaOrdem = (perguntas: readonly PerguntaAoMentor[]): PerguntaAoMentor[] => [
  ...perguntas.filter((p) => p.sua).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)),
  ...perguntas.filter((p) => !p.sua),
];

/** Quem ainda vai responder, para a linha de espera. */
export function quemVaiResponder(p: Pick<PerguntaAoMentor, 'para' | 'passada'>, mentorResponde: boolean): string {
  if (p.para === 'MENTOR' && mentorResponde) return 'Esperando a resposta do mentor';
  if (p.para === 'EQUIPE' && p.passada) return 'O mentor passou para a equipe responder';
  return 'Esperando a resposta da equipe';
}

const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });
const DIA_MES_E_ANO = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const diaDoCalendario = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;

/** Quando a resposta saiu, para "respondeu hoje", "respondeu ontem" e "respondeu em 8 de dezembro". */
export function diaDaResposta(iso: string, agora: number): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  const hoje = new Date(agora);
  const dias = diaDoCalendario(hoje) - diaDoCalendario(data);
  if (dias <= 0) return 'hoje';
  if (dias === 1) return 'ontem';
  return `em ${(data.getFullYear() === hoje.getFullYear() ? DIA_E_MES : DIA_MES_E_ANO).format(data)}`;
}

/** 134 → "02:14" (ou "1:02:14"): o ponto do vídeo. */
export function pontoDoVideo(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// ------------------------------------------------------------------ a fila do mentor

/** A chave de um item da fila: a resposta, quando há; senão, a aula e o tipo. */
export function chaveDoItem(item: ItemDaFila): string {
  if (item.resposta) return `resposta-${item.resposta.id}`;
  const aula = item.aula ? `${item.aula.conteudo}#${item.aula.id}` : 'plataforma';
  return `aula-${aula}${item.particular ? '-particular' : ''}${item.daEquipe ? '-equipe' : ''}`;
}

/** "Aula 2: Situação e impacto" (sem o número quando a aula saiu do conteúdo). */
export const nomeDaAula = (aula: AulaDaFila | null) =>
  !aula ? 'Sobre a plataforma' : aula.numero ? `Aula ${aula.numero}: ${aula.nome}` : aula.nome;

/** "Feedback que move · Aula 2: Situação e impacto". */
export const conteudoEAula = (aula: AulaDaFila | null) =>
  aula ? `${aula.conteudoNome} · ${nomeDaAula(aula)}` : nomeDaAula(aula);

/** "Chegou hoje", "Espera há 1 dia", "Espera há 4 dias": conta os dias do calendário. */
export function esperaDesde(chegouEm: string, agora: number): string {
  const dias = Math.max(0, diaDoCalendario(new Date(agora)) - diaDoCalendario(new Date(chegouEm)));
  if (!dias) return 'Chegou hoje';
  return `Espera há ${numero(dias)} ${dias === 1 ? 'dia' : 'dias'}`;
}

export const temNaFila = (itens: readonly ItemDaFila[], id: string) =>
  itens.some((i) => i.resposta?.id === id || i.perguntas.some((p) => p.id === id));

/** Como o mentor quer os e-mails das perguntas novas (o sino e o celular avisam sempre). */
export const AVISOS_POR_EMAIL: readonly { id: AvisoPorEmail; nome: string; explica: string }[] = [
  {
    id: 'NA_HORA',
    nome: 'Na hora',
    explica: 'A primeira pergunta chega logo; as seguintes vêm juntas, no máximo a cada 3 horas.',
  },
  { id: 'UMA_VEZ_POR_DIA', nome: 'Uma vez por dia', explica: 'Às 8h, só quando houver pergunta nova.' },
  { id: 'DESLIGADO', nome: 'Não enviar', explica: 'As perguntas continuam nos avisos do app e no celular.' },
];
