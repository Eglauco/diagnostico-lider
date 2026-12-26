/**
 * Os tipos do painel da Comunidade como a API os manda (/api/admin/comunidade): ids como texto, datas em ISO-8601. Desde
 * 19/12/2026 há uma só comunidade, a de todos os líderes; `comunidade` ainda chega com o título dela.
 */

// ——— Perguntas das aulas: a fila (os tipos são os mesmos da tela do mentor) ———

export * from '../../compartilhado/fila-de-perguntas';

/** De quem é a vez: a equipe ou os mentores. */
export type QuemResponde = 'equipe' | 'mentores';

/** O e-mail com as perguntas que esperam a equipe: se você recebe e se alguém da equipe recebe. */
export interface PerguntasPorEmail {
  ligado: boolean;
  alguemRecebe: boolean;
}

/** As contagens das abas do painel. perguntasAbertas: as que esperam a equipe. */
export interface ContagensDaComunidade {
  perguntasAbertas: number;
  denunciasAbertas: number;
  contestacoesAbertas: number;
  /** As que esperam um mentor. */
  perguntasDosMentores: number;
  /** Quantas pessoas foram bloqueadas por alguém, e a equipe ainda não viu. */
  bloqueios?: number;
}

// ——— Denúncias ———

export type SituacaoDasDenuncias = 'abertas' | 'decididas';

/**
 * O que foi denunciado: "comentario" é uma resposta numa conversa; "pergunta", a que alguém fez numa aula; "mensagens", as que
 * alguém mandou a outro líder.
 */
export type TipoDoDenunciado = 'post' | 'comentario' | 'pergunta' | 'perfil' | 'mensagens';

/** Por quanto tempo a equipe pausa as mensagens de alguém (o servidor confere). */
export type PrazoDaPausa = '7' | '30' | 'sem-prazo';

export interface DenunciaNoPainel {
  id: string;
  motivo: string;
  motivoNome: string;
  comunidade: string;
  /** Quem escreveu o que foi denunciado (no perfil, o próprio líder). Sem código: a conta foi excluída. */
  autor: { nome: string; codigo: string | null; suspensa?: boolean };
  tipo: TipoDoDenunciado;
  /** Onde estava: "no mural", "em Delegar sem medo", "na aula 2 de Delegar sem medo". */
  onde: string;
  /** Uma cópia curta do texto na hora da primeira denúncia. */
  trecho: string;
  /** O que quem denunciou escreveu (sem dizer quem). */
  notas: string[];
  pessoas: number;
  recebida: string;
  /** Até quando a equipe revê (ISO). */
  prazo: string;
  /** O motivo grave escondeu o alvo de todos na hora, até a decisão. Nas mensagens: a pessoa não começa conversas novas. */
  ocultoNaHora: boolean;
  /** aberta, mantido, removido ou restaurado (removido e desfeito pela contestação; o servidor pode mandar em maiúsculas). */
  situacao: string;
  /** Só nas decididas, quando o servidor manda. */
  decididaEm?: string | null;
  decididaPor?: string | null;
  notaDaDecisao?: string | null;
  /** O que a equipe contou, além do motivo: a quem publicou (removido) ou a quem denunciou (mantido). */
  explicacao?: string | null;
  /** Só nas mensagens: quantas foram marcadas por quem denunciou (o texto a equipe abre à parte). */
  mensagens?: number;
  /** Só nas mensagens, depois de remover: por quanto tempo, e quem acabou com a pausa antes. */
  pausa?: PrazoDaPausa | null;
  liberadaEm?: string | null;
  liberadaPor?: string | null;
  /** É de uma conta de teste. */
  teste?: boolean;
}

export type DecisaoDaDenuncia = 'manter' | 'remover';

/** A remoção que o autor contestou: outra revisão em até 24 horas. */
export interface ContestacaoNoPainel {
  id: string;
  denuncia: string;
  comunidade: string;
  autor: string | { nome: string; codigo?: string | null; suspensa?: boolean };
  tipo?: TipoDoDenunciado;
  motivoNome?: string;
  /** A decisão contestada, em texto. */
  decisao: string;
  trecho: string;
  /** O que o autor escreveu ao contestar. */
  argumento: string;
  recebida: string;
  prazo: string;
  mensagens?: number;
  pausa?: PrazoDaPausa | null;
  /** É de uma conta de teste. */
  teste?: boolean;
}

export type DecisaoDaContestacao = 'restaurar' | 'manter';

// ——— Bloqueios e contas suspensas ———

/** Quem outras pessoas bloquearam nos últimos 90 dias. Quem bloqueou, a equipe não fica sabendo. */
export interface PessoaBloqueada {
  codigo: string;
  nome: string;
  /** Quantas pessoas bloquearam. */
  pessoas: number;
  /** O bloqueio mais recente. */
  ultimoEm: string;
  /** Quantos bloqueios a equipe ainda não viu. */
  novos: number;
  suspensa?: boolean;
  teste?: boolean;
}

export interface ContaSuspensa {
  /** O id da suspensão: é por ele que a equipe a desfaz. */
  id: string;
  /** Nulo para quem nunca abriu a comunidade. */
  codigo: string | null;
  nome: string;
  email: string;
  motivoNome: string;
  /** O que a pessoa fez, como foi no e-mail dela. */
  explicacao: string;
  em: string;
  por: string;
  teste?: boolean;
}

/** Até onde vai a explicação de uma suspensão (a mesma conta do servidor). */
export const LIMITE_DA_EXPLICACAO = 500;

/** Quem recebe o e-mail das denúncias graves (e-mails de usuários do painel). */
export interface Plantao {
  titular: string | null;
  substituta: string | null;
}

// ——— Mensagens entre líderes (/api/admin/mensagens) ———

/** Quem pode começar uma conversa: qualquer líder, ou só quem já se falou no mural. */
export type QuemComeca = 'TODOS' | 'JA_SE_FALARAM';

/** As chaves gerais das Mensagens, que valem para todos os líderes. */
export interface ChavesDasMensagens {
  ligadas: boolean;
  /** Dá para começar conversas novas. */
  pedidos: boolean;
  /** Dá para mandar links. */
  links: boolean;
  quemComeca: QuemComeca;
  alteradoEm?: string | null;
  alteradoPor?: string | null;
}

/** Só o que mudou vai ao servidor: outra pessoa da equipe pode ter mexido nas outras chaves. */
export type MudancaNasChaves = Partial<
  Pick<ChavesDasMensagens, 'ligadas' | 'pedidos' | 'links' | 'quemComeca'>
>;

/** Só contagens: nada do que foi escrito nem quem fala com quem. */
export interface NumerosDasMensagens {
  ligadas: number;
  desligadas: number;
  pausadasPelaEquipe: number;
  conversas: number;
  conversasComMensagemEm30Dias: number;
  pedidosEm30Dias: number;
  aceitosEm30Dias: number;
  pedidosEsperando: number;
  mensagensEm7Dias: number;
  mensagensEm30Dias: number;
  aulasEm30Dias: number;
  combinadosAbertos: number;
  combinadosFeitos: number;
  olharesAbertos: number;
  denunciasEm30Dias: number;
}

/** Quem está sem trocar mensagens por decisão da equipe. ate nulo: até a equipe liberar. */
export interface PessoaPausada {
  /** A denúncia decidida: é por ela que a equipe libera. */
  denuncia: string;
  nome: string;
  codigo: string | null;
  motivo: string;
  desde: string;
  por: string | null;
  ate: string | null;
}

/** Uma mensagem que quem denunciou marcou. conversa: 1, 2… (uma denúncia pode juntar as de várias pessoas). */
export interface MensagemDenunciada {
  conversa: number;
  doDenunciado: boolean;
  texto: string;
  em: string;
}

/** As pausas que a equipe pode escolher ao decidir uma denúncia de mensagens. */
export const PAUSAS: readonly { id: PrazoDaPausa; nome: string; explica: string }[] = [
  { id: '7', nome: '7 dias', explica: 'Para um primeiro caso, sem gravidade.' },
  { id: '30', nome: '30 dias', explica: 'Quando a pessoa insistiu ou já teve outra pausa.' },
  { id: 'sem-prazo', nome: 'Até a equipe liberar', explica: 'Nos casos graves.' },
];

/** "por 7 dias", "por 30 dias" ou "até a equipe liberar". */
export function porQuantoTempo(pausa: PrazoDaPausa | null | undefined): string {
  if (pausa === 'sem-prazo') return 'até a equipe liberar';
  return pausa ? `por ${pausa} dias` : '';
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
  pergunta: { nome: 'pergunta', feminino: true },
  perfil: { nome: 'perfil', feminino: false },
  mensagens: { nome: 'mensagens', feminino: true },
};

/** O nome de quem escreveu, venha ele como texto ou como { nome }. */
export function nomeDoAutor(autor: ContestacaoNoPainel['autor'] | null | undefined): string {
  if (!autor) return 'O autor';
  return typeof autor === 'string' ? autor : autor.nome;
}

/** Onde o post fica: há uma só comunidade, a de todos os líderes do portal. */
export function naComunidade(_comunidade?: string): string {
  return 'na comunidade';
}

/** "1 h 20 min", "45 min", "22 h": um tempo em minutos. */
export function tempo(minutos: number): string {
  const total = Math.max(0, Math.round(minutos));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`;
}
