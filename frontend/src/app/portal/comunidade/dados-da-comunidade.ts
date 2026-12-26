import { numero } from '../../compartilhado/formatos';
import type { Aula, Mentor, Titulo } from '../catalogo';
import type { NomeDoIcone } from '../icone';

/**
 * Os tipos da Comunidade como a API os manda (/api/portal/comunidade): ids sempre como texto, datas em ISO-8601.
 * A comunidade é uma só, de todos os líderes do portal. Ninguém aparece com empresa (desde 20/12/2026: o diagnóstico
 * da empresa é separado do portal), e nenhuma empresa lê o que se escreve aqui.
 */

/** Um conteúdo do catálogo que um post pode citar, com a primeira aula (onde "Assistir" começa) e o primeiro mentor. */
export interface ConteudoLigado {
  titulo: Titulo;
  aula: Aula;
  mentor: Mentor | null;
}

/** Os filtros do mural (?filtro=), embaixo de "Mural" no trilho e nas fichas, para achar as coisas: o que você escreveu,
 * as conversas de colegas em que você respondeu e o que você segue (o "Seguir" de cada conversa e de cada conteúdo). */
export const FILTROS_DO_MURAL = [
  { id: 'minhas', nome: 'Minhas postagens' },
  { id: 'respostas', nome: 'Minhas respostas' },
  { id: 'conversas-que-sigo', nome: 'Conversas que sigo' },
  { id: 'conteudos-que-sigo', nome: 'Conteúdos que sigo' },
] as const;
export type FiltroDoMural = (typeof FILTROS_DO_MURAL)[number]['id'];

/** O momento de liderança que o próprio líder declara (nunca a faixa do diagnóstico). */
export type Momento = 'primeira' | 'lideres' | 'gerencia' | 'transicao';

export const MOMENTOS: Record<Momento, string> = {
  primeira: 'Primeira liderança',
  lideres: 'Líder de líderes',
  gerencia: 'Gerência',
  transicao: 'Em transição',
};

/** Um líder como aparece nos posts, nas respostas, na busca e no perfil. */
export interface Membro {
  /** O endereço do perfil (/portal-lider/comunidade/lider/<codigo>). */
  codigo: string;
  nome: string;
  /** A linha que o próprio líder escreve no perfil (vazia: só o nome aparece). */
  linha: string;
  momento: Momento | null;
  /** A cor do círculo com a inicial e da capa do perfil (fixa por conta). */
  cor: string;
  /** A foto de 128 px (a de 480 troca o "128" do fim), ou nula. A do mentor vem do cadastro dele. */
  foto: string | null;
  /** O id da página do mentor, para quem é um (nulo para os outros): vira o selo "Mentor". */
  mentor: string | null;
  /** Onde está o rosto na foto do mentor ("50% 20%"). */
  foco: string | null;
}

/** Um cargo da trajetória: fim vazio quer dizer "até hoje". */
export interface Cargo {
  cargo: string;
  inicio: number;
  fim?: number | null;
  /** A equipe ou o escopo ("Equipe de 14 pessoas, dois turnos"). */
  detalhe?: string | null;
}

/** Um tipo só para quem escreve (a conversa, sem rótulo); o ritual é o post da própria comunidade. */
export type TipoDePost = 'conversa' | 'ritual';

export const TIPOS: Record<TipoDePost, { rotulo: string; icone: NomeDoIcone }> = {
  conversa: { rotulo: 'Conversa', icone: 'conversa' },
  ritual: { rotulo: 'Pergunta de segunda', icone: 'calendario' },
};

/** Um post como aparece no mural, na busca e no perfil (sem as respostas). */
export interface PostResumo {
  id: string;
  tipo: TipoDePost;
  /** Nulo: o post é da própria comunidade (o ritual da semana). */
  autor: Membro | null;
  criadoEm: string;
  texto: string;
  /** O conteúdo de que o post fala (o id do catálogo), ou nulo. */
  conteudo: string | null;
  ajudou: number;
  apoio: number;
  /** Você marcou a reação principal ("Ajudou" ou, no ritual, "Apoio"). */
  reagiu: boolean;
  /** Quantas respostas, contando as respostas às respostas. */
  respostas: number;
  seguindo: boolean;
  fixado: boolean;
  /** Você escreveu. */
  seu: boolean;
}

export interface Resposta {
  id: string;
  autor: Membro;
  criadoEm: string;
  texto: string;
  ajudou: number;
  reagiu: boolean;
  /** Você escreveu. */
  sua: boolean;
  /** As respostas a esta resposta (um nível só, com @nome a partir do terceiro). */
  respostas: Resposta[];
}

/** A conversa inteira: o post e as respostas do 1º nível, cada uma com as suas. */
export interface Post extends PostResumo {
  lista: Resposta[];
}

/** A quem você está respondendo: a resposta tocada e o fio (a resposta de cima) em que a sua vai entrar. */
export interface AlvoDaResposta {
  fio: Resposta;
  para: Resposta;
}

/** A reação principal do post: "Apoio" no ritual da comunidade, "Ajudou" nas conversas. */
export function reacaoDo(post: Pick<PostResumo, 'tipo' | 'apoio' | 'ajudou'>): {
  rotulo: string;
  icone: NomeDoIcone;
  total: number;
} {
  if (post.tipo === 'ritual') return { rotulo: 'Apoio', icone: 'coracao', total: post.apoio };
  return { rotulo: 'Ajudou', icone: 'polegar', total: post.ajudou };
}

/** A pergunta que abre a conversa de um conteúdo quando o mentor ainda não escreveu a dele. */
export const PERGUNTA_PARA_COMECAR =
  'O que deste conteúdo você já tentou com a sua equipe? Conte o que funcionou e o que não funcionou.';

const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });
const DIA_MES_E_ANO = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const MES_E_ANO = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

/** O dia do calendário (no fuso do aparelho), para contar "ontem" e "há 3 dias" pela data, e não por 24 horas. */
function diaDoCalendario(d: Date): number {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
}

/**
 * Quando algo foi escrito, como o mural mostra: "agora", "há 40 min", "há 3 h", "ontem", "há 2 dias" (até 6),
 * "11 de dezembro" e, de outro ano, "11 de dezembro de 2025".
 */
export function quando(iso: string, agora: number = Date.now()): string {
  const data = new Date(iso);
  const ms = data.getTime();
  if (Number.isNaN(ms)) return '';
  const minutos = Math.max(0, Math.floor((agora - ms) / 60_000));
  if (minutos < 1) return 'agora';
  if (minutos < 60) return `há ${minutos} min`;
  const hoje = new Date(agora);
  const dias = diaDoCalendario(hoje) - diaDoCalendario(data);
  if (dias <= 0) return `há ${Math.floor(minutos / 60)} h`;
  if (dias === 1) return 'ontem';
  if (dias <= 6) return `há ${dias} dias`;
  return data.getFullYear() === hoje.getFullYear()
    ? DIA_E_MES.format(data)
    : DIA_MES_E_ANO.format(data);
}

/** "fevereiro de 2026": o mês em que o líder entrou na comunidade. */
export function mesEAno(iso: string | null | undefined): string {
  if (!iso) return '';
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? '' : MES_E_ANO.format(data);
}

/** A foto de 480 px de um líder (a capa do perfil), a partir da de 128. */
export function fotoGrande(foto: string | null | undefined): string | null {
  return foto ? foto.replace(/\/128\.jpg$/, '/480.jpg') : null;
}

/** "3 conversas", "1 conversa". */
export function contar(n: number, um: string, varios: string): string {
  return `${numero(n)} ${n === 1 ? um : varios}`;
}
