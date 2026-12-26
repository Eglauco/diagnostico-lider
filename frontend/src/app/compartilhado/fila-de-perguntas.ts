/**
 * As perguntas das aulas como quem responde as recebe: a fila do painel (/api/admin/comunidade/fila) e a tela do mentor
 * no portal (/api/portal/mentor/perguntas) usam os mesmos tipos. Ids como texto, datas em ISO-8601.
 */

/** abertas: só as perguntas sem resposta; respondidas: as dos últimos 90 dias, agrupadas pela resposta. */
export type SituacaoDaFila = 'abertas' | 'respondidas';

export interface AulaDaFila {
  /** O endereço do conteúdo (slug). */
  conteudo: string;
  conteudoNome: string;
  /** A posição da aula no conteúdo (0: ela saiu do conteúdo). */
  numero: number;
  nome: string;
  /** O id da aula no player ("a12"). */
  id: string;
}

/** Quem assina uma resposta: o mentor (com a foto) ou a equipe da plataforma. */
export interface Assinatura {
  tipo: 'MENTOR' | 'EQUIPE';
  nome: string;
  foto: string | null;
  foco: string | null;
  /** O id da página do mentor. */
  mentor: string | null;
}

/** Uma pergunta de antes na mesma conversa ("Perguntar de novo"), com a resposta dela. */
export interface Anterior {
  pergunta: string;
  criadoEm: string;
  resposta: string | null;
  autor: Assinatura | null;
}

export interface PerguntaNaFila {
  id: string;
  texto: string;
  /** O título da comunidade de quem perguntou. */
  comunidade: string;
  criadoEm: string;
  /** O ponto do vídeo onde a dúvida surgiu, em segundos. */
  noVideo: number | null;
  euTambem: number;
  /** Desde quando espera quem responde hoje. */
  chegouEm: string;
  /** Quem passou a pergunta adiante (nulo: ninguém). */
  passadaPor: string | null;
  /** Quem perguntou, só quando quem responde pode saber (o e-mail, só para a equipe, nas perguntas feitas a ela). */
  autor: { nome: string; email: string | null; codigo: string } | null;
  antes: Anterior[];
  /** Quem perguntou é uma conta de teste: nenhum mentor de verdade recebe. */
  teste?: boolean;
}

export interface RespostaNaFila {
  id: string;
  texto: string;
  respondidaEm: string;
  /** Quem da equipe escreveu (só no painel). */
  respondidaPor: string | null;
  editadaEm: string | null;
  autor: Assinatura;
  /** Quantos marcaram "Resolveu minha dúvida". */
  resolveu: number;
  podeCorrigir: boolean;
}

/** As perguntas de uma aula: abertas (sem resposta) ou as que uma resposta cobriu. */
export interface ItemDaFila {
  /** Nula nas perguntas à equipe feitas fora de uma aula. */
  aula: AulaDaFila | null;
  perguntas: PerguntaNaFila[];
  resposta: RespostaNaFila | null;
  /** Espera a equipe (ou foi respondida por ela). */
  daEquipe: boolean;
  /** Feita à equipe: só quem perguntou vê a resposta. */
  particular: boolean;
  /** Os mentores do conteúdo que têm acesso (só no painel). */
  mentores: string[];
}

/** Até onde vai a resposta (a mesma conta do servidor). */
export const LIMITE_DA_RESPOSTA = 4000;

/** A chave de uma aula na fila ("delegar-sem-largar#a12"; "plataforma" para o que não é de uma aula). */
export function chaveDaAula(aula: AulaDaFila | null): string {
  return aula ? `${aula.conteudo}#${aula.id}` : 'plataforma';
}

/** As perguntas do item são de contas de teste (o servidor nunca as junta com as dos líderes). */
export function deTeste(item: ItemDaFila): boolean {
  return item.perguntas.some((p) => p.teste);
}

/** A chave de um item: a resposta, quando há; senão, a aula e o tipo (as particulares e as de teste ficam à parte). */
export function chaveDoItem(item: ItemDaFila): string {
  if (item.resposta) return `resposta-${item.resposta.id}`;
  const tipo = `${item.particular ? '-particular' : ''}${item.daEquipe ? '-equipe' : ''}${deTeste(item) ? '-teste' : ''}`;
  return `aula-${chaveDaAula(item.aula)}${tipo}`;
}

/** "Feedback que move · Aula 2: Situação e impacto" (sem o número quando a aula saiu do conteúdo). */
export function nomeDaAula(aula: AulaDaFila | null): string {
  if (!aula) return 'Sobre a plataforma';
  return aula.numero
    ? `${aula.conteudoNome} · Aula ${aula.numero}: ${aula.nome}`
    : `${aula.conteudoNome} · ${aula.nome}`;
}

/** "Chegou hoje", "Espera há 1 dia", "Espera há 4 dias": conta os dias do calendário. */
export function espera(chegouEm: string, agora = new Date()): string {
  const dia = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const dias = Math.max(0, Math.round((dia(agora) - dia(new Date(chegouEm))) / 86_400_000));
  if (!dias) return 'Chegou hoje';
  return `Espera há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

/** 134 → "02:14" (ou "1:02:14"): o ponto do vídeo. */
export function pontoDoVideo(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
