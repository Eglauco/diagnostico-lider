import type { Momento, PostResumo } from '@/api/tipos';
import type { NomeDoIcone } from '@/ui/icones';

import { disponivel, type Titulo } from './catalogo';
import { numero } from './formatos';

/*
 * A Comunidade como o site a mostra: CÓPIA de frontend/src/app/portal/comunidade/dados-da-comunidade.ts e de
 * motivos-da-denuncia.ts (mude juntos). Os motivos também estão em MotivoDaDenuncia.java, e os conteúdos citáveis
 * em CatalogoService.citavel() no servidor.
 */

export const FILTROS_DO_MURAL = [
  { id: null, nome: 'Tudo' },
  { id: 'minhas', nome: 'Minhas postagens' },
  { id: 'respostas', nome: 'Minhas respostas' },
  { id: 'conversas-que-sigo', nome: 'Conversas que sigo' },
  { id: 'conteudos-que-sigo', nome: 'Conteúdos que sigo' },
] as const;
export type FiltroDoMural = (typeof FILTROS_DO_MURAL)[number]['id'];

export const MOMENTOS: Record<Momento, string> = {
  primeira: 'Primeira liderança',
  lideres: 'Líder de líderes',
  gerencia: 'Gerência',
  transicao: 'Em transição',
};

/** A reação de cada post: "Apoio" na Pergunta de segunda, "Ajudou" nas conversas (e em toda resposta). */
export function reacaoDo(post: Pick<PostResumo, 'tipo' | 'apoio' | 'ajudou'>): {
  rotulo: string;
  icone: NomeDoIcone;
  total: number;
} {
  if (post.tipo === 'ritual') return { rotulo: 'Apoio', icone: 'coracao', total: post.apoio };
  return { rotulo: 'Ajudou', icone: 'curtir', total: post.ajudou };
}

/** A pergunta que abre a conversa de um conteúdo quando o mentor ainda não escreveu a dele. */
export const PERGUNTA_PARA_COMECAR =
  'O que deste conteúdo você já tentou com a sua equipe? Conte o que funcionou e o que não funcionou.';

/** Até quantos caracteres cabem (o servidor recusa acima disso). */
export const LIMITE_DO_POST = 3000;
export const LIMITE_DA_RESPOSTA = 2000;
/** O mínimo para publicar (o site pede o mesmo). */
export const MINIMO_DO_POST = 10;
export const MINIMO_DA_RESPOSTA = 2;

const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });
const DIA_MES_E_ANO = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const MES_E_ANO = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

const diaDoCalendario = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;

/** "agora", "há 40 min", "há 3 h", "ontem", "há 2 dias" (até 6), "11 de dezembro" ou "11 de dezembro de 2025". */
export function quando(iso: string, agora: number): string {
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
  return data.getFullYear() === hoje.getFullYear() ? DIA_E_MES.format(data) : DIA_MES_E_ANO.format(data);
}

/** "fevereiro de 2026": o mês em que o líder entrou na comunidade. */
export function mesEAno(iso: string | null | undefined): string {
  if (!iso) return '';
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? '' : MES_E_ANO.format(data);
}

/** A foto de 480 px de um líder, a partir da de 128. */
export const fotoGrande = (foto: string | null | undefined) => (foto ? foto.replace(/\/128\.jpg$/, '/480.jpg') : null);

export const contar = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`;

/** A primeira letra do nome, como o círculo da comunidade mostra. */
export const inicialDe = (nome: string | null | undefined) =>
  nome?.trim() ? [...nome.trim()][0].toLocaleUpperCase('pt-BR') : '?';

/** Os conteúdos que um post pode citar: publicados (sem os em breve) e com aulas. */
export const citaveis = (titulos: Titulo[]) =>
  titulos.filter((t) => disponivel(t) && t.modulos?.some((m) => m.aulas.length));

// ------------------------------------------------------------------ denúncia

/** O que se denuncia: um post, uma resposta, a pergunta de uma aula ou o perfil de um líder (pelo código). */
export type AlvoDaDenuncia = 'post' | 'resposta' | 'pergunta' | 'perfil';

export type MotivoDaDenuncia =
  | 'menor'
  | 'intimo'
  | 'vida'
  | 'mulher'
  | 'crime'
  | 'investida'
  | 'assedio'
  | 'discriminacao'
  | 'falso'
  | 'venda'
  | 'apostas'
  | 'confidencial'
  | 'autoral'
  | 'outro';

export interface Motivo {
  id: MotivoDaDenuncia;
  rotulo: string;
  /** O prazo da revisão, em horas. */
  horas: number;
  ajuda?: string;
  /** Some para todos na hora, até alguém rever. */
  grave?: boolean;
  soPerfil?: boolean;
}

/** Na ordem em que aparecem na folha de denunciar. */
export const MOTIVOS: readonly Motivo[] = [
  { id: 'menor', rotulo: 'Envolve criança ou adolescente', horas: 2, grave: true },
  { id: 'intimo', rotulo: 'Conteúdo íntimo ou sexual', horas: 2, grave: true },
  {
    id: 'vida',
    rotulo: 'Alguém pode estar correndo risco de vida',
    horas: 2,
    grave: true,
    ajuda: 'Se é urgente, ligue 188 (CVV, de graça, 24 horas) ou 192.',
  },
  {
    id: 'mulher',
    rotulo: 'Violência ou ódio contra mulheres',
    horas: 6,
    grave: true,
    ajuda: 'Você também pode ligar 180, a Central de Atendimento à Mulher: de graça, 24 horas.',
  },
  {
    id: 'crime',
    rotulo: 'Crime ou conteúdo ilegal',
    horas: 6,
    grave: true,
    ajuda: 'Se alguém está em perigo agora, ligue 190.',
  },
  { id: 'investida', rotulo: 'Cantada ou investida', horas: 24 },
  { id: 'assedio', rotulo: 'Assédio ou ofensa a alguém', horas: 24 },
  { id: 'discriminacao', rotulo: 'Discriminação ou preconceito', horas: 24 },
  { id: 'falso', rotulo: 'Perfil falso ou se passando por outra pessoa', horas: 24, soPerfil: true },
  { id: 'venda', rotulo: 'Venda, spam ou golpe', horas: 24 },
  { id: 'apostas', rotulo: 'Divulgação de apostas', horas: 24 },
  { id: 'confidencial', rotulo: 'Informação confidencial da empresa', horas: 24 },
  { id: 'autoral', rotulo: 'Usa uma obra ou imagem minha sem permissão', horas: 24 },
  { id: 'outro', rotulo: 'Outro motivo', horas: 24 },
];

export const LIMITE_DA_NOTA_DA_DENUNCIA = 500;

/** Os telefones de ajuda, sempre à vista no pé de uma denúncia (a mesma frase do site). */
export const PRECISA_DE_AJUDA =
  'Precisa de ajuda agora? Violência contra a mulher: 180. Perigo imediato: 190. Apoio emocional (CVV): 188. É de graça, 24 horas.';

/** Quando a equipe revê: os casos graves não esperam o dia seguinte. */
export const prazoDaRevisao = (motivo: MotivoDaDenuncia) =>
  MOTIVOS.find((m) => m.id === motivo)?.grave ? 'em poucas horas' : 'em até 24 horas';

/** O que fica no lugar do que você denunciou, com o prazo da revisão (o mesmo texto do site). */
export function recadoDaDenuncia(alvo: AlvoDaDenuncia, motivo: MotivoDaDenuncia): string {
  const prazo = prazoDaRevisao(motivo);
  const resto: Record<AlvoDaDenuncia, string> = {
    post: `Este post não aparece mais para você, e a equipe revê ${prazo}.`,
    resposta: `Esta resposta não aparece mais para você, e a equipe revê ${prazo}.`,
    pergunta: `Esta pergunta não aparece mais para você, e a equipe revê ${prazo}.`,
    perfil: `A equipe revê este perfil ${prazo}, e ninguém fica sabendo que foi você.`,
  };
  return `Recebemos a sua denúncia. O resultado chega no sino. ${resto[alvo]}`;
}

export const primeiroNomeDe = (nome: string) => nome.trim().split(/\s+/)[0] || nome;

/** Um tema sem acento e sem maiúscula, para não repetir "Escala" e "escala" (o servidor compara do mesmo jeito). */
export const normalizarTema = (tema: string) =>
  tema
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
