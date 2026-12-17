/**
 * Os tipos do painel da Comunidade como a API os manda (/api/admin/comunidade): ids como texto, datas em ISO-8601. Cada
 * empresa tem a sua comunidade e os líderes sem empresa têm a Comunidade aberta; `comunidade` chega já como o título
 * ("Comunidade da Vale Norte", "Comunidade aberta").
 */

// ——— Perguntas ao mentor: a fila ———

/** abertas: só as perguntas sem resposta; respondidas: as dos últimos 90 dias, agrupadas pela resposta. */
export type SituacaoDaFila = 'abertas' | 'respondidas';

export interface AulaDaFila {
  /** O endereço do conteúdo (slug). */
  conteudo: string;
  conteudoNome: string;
  numero: number;
  nome: string;
}

export interface PerguntaNaFila {
  id: string;
  texto: string;
  /** O título da comunidade de quem perguntou (o nome de quem perguntou nunca vem). */
  comunidade: string;
  criadoEm: string;
  /** O ponto do vídeo onde a dúvida surgiu, em segundos. */
  noVideo: number | null;
  euTambem: number;
}

export interface RespostaNaFila {
  id: string;
  texto: string;
  respondidaEm: string;
}

/** As perguntas de uma aula: abertas (sem resposta) ou as que uma resposta cobriu. */
export interface ItemDaFila {
  aula: AulaDaFila;
  perguntas: PerguntaNaFila[];
  resposta: RespostaNaFila | null;
}

/** As contagens das abas do painel. */
export interface ContagensDaComunidade {
  perguntasAbertas: number;
  denunciasAbertas: number;
  contestacoesAbertas: number;
}

/** A chave de uma aula na fila ("delegar-sem-largar#2"). */
export function chaveDaAula(aula: AulaDaFila): string {
  return `${aula.conteudo}#${aula.numero}`;
}

/** A chave de um item: a resposta, quando há; senão, a aula (as abertas vêm numa leva por aula). */
export function chaveDoItem(item: ItemDaFila): string {
  return item.resposta ? `resposta-${item.resposta.id}` : `aula-${chaveDaAula(item.aula)}`;
}

// ——— Denúncias ———

export type SituacaoDasDenuncias = 'abertas' | 'decididas';

/** O que foi denunciado: "comentario" é uma resposta numa conversa. */
export type TipoDoDenunciado = 'post' | 'comentario' | 'perfil';

export interface DenunciaNoPainel {
  id: string;
  motivo: string;
  motivoNome: string;
  comunidade: string;
  /** Quem escreveu o que foi denunciado (no perfil, o próprio líder). */
  autor: { nome: string; codigo: string };
  tipo: TipoDoDenunciado;
  /** Onde estava: "no mural", "em Delegar sem medo". */
  onde: string;
  /** Uma cópia curta do texto na hora da primeira denúncia. */
  trecho: string;
  /** O que quem denunciou escreveu (sem dizer quem). */
  notas: string[];
  pessoas: number;
  recebida: string;
  /** Até quando a equipe revê (ISO). */
  prazo: string;
  /** O motivo grave escondeu o alvo de todos na hora, até a decisão. */
  ocultoNaHora: boolean;
  /** aberta, mantido, removido ou restaurado (removido e desfeito pela contestação; o servidor pode mandar em maiúsculas). */
  situacao: string;
  /** Só nas decididas, quando o servidor manda. */
  decididaEm?: string | null;
  decididaPor?: string | null;
  notaDaDecisao?: string | null;
}

export type DecisaoDaDenuncia = 'manter' | 'remover';

/** A remoção que o autor contestou: outra revisão em até 24 horas. */
export interface ContestacaoNoPainel {
  id: string;
  denuncia: string;
  comunidade: string;
  autor: string | { nome: string; codigo?: string };
  /** A decisão contestada, em texto. */
  decisao: string;
  trecho: string;
  /** O que o autor escreveu ao contestar. */
  argumento: string;
  recebida: string;
  prazo: string;
}

export type DecisaoDaContestacao = 'restaurar' | 'manter';

/** Quem recebe o e-mail das denúncias graves (e-mails de usuários do painel). */
export interface Plantao {
  titular: string | null;
  substituta: string | null;
}

// ——— Pergunta de segunda ———

/** O limite do texto de cada pergunta de segunda. */
export const LIMITE_DA_PERGUNTA_DE_SEGUNDA = 300;

/**
 * Uma pergunta do ritual "Pergunta de segunda" (toda segunda às 8h, fixada no alto do mural de cada comunidade). O id
 * vem como texto e falta (ou é nulo) na pergunta nova; ativa: entra no rodízio.
 */
export interface PerguntaDeSegunda {
  id?: string | null;
  texto: string;
  ativa: boolean;
}

/**
 * GET/PUT /api/admin/comunidade/perguntas-de-segunda: a lista na ordem do rodízio (a semana do ano escolhe a pergunta,
 * a mesma em todas as comunidades) e o id da pergunta desta semana (nulo quando ainda não há; pode não vir).
 */
export interface PerguntasDeSegunda {
  perguntas: PerguntaDeSegunda[];
  destaSemana?: string | null;
}

/** O nome do que foi denunciado e o gênero dele ("o post foi removido", "a resposta foi removida"). */
export const NOMES_DO_DENUNCIADO: Record<TipoDoDenunciado, { nome: string; feminino: boolean }> = {
  post: { nome: 'post', feminino: false },
  comentario: { nome: 'resposta', feminino: true },
  perfil: { nome: 'perfil', feminino: false },
};

/** O nome de quem escreveu, venha ele como texto ou como { nome }. */
export function nomeDoAutor(autor: ContestacaoNoPainel['autor'] | null | undefined): string {
  if (!autor) return 'O autor';
  return typeof autor === 'string' ? autor : autor.nome;
}

/** "na Comunidade aberta" ou "na Comunidade da Vale Norte" (o título já vem com "Comunidade"). */
export function naComunidade(comunidade: string): string {
  return comunidade ? `na ${comunidade}` : 'na comunidade';
}

/** "1 h 20 min", "45 min", "22 h": um tempo em minutos. */
export function tempo(minutos: number): string {
  const total = Math.max(0, Math.round(minutos));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`;
}

/** 134 → "02:14" (ou "1:02:14"): o ponto do vídeo. */
export function pontoDoVideo(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
