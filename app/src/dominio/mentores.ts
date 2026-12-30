import type { Href } from 'expo-router';

import type { CatalogoDaApi, Membro } from '@/api/tipos';

import { aulasDe, duracao, type Aula, type Mentor, type Titulo } from './catalogo';
import { faltaTempo, quantoFalta } from './contas-da-jornada';
import type { Progresso } from './estado';

/*
 * As contas da página do mentor, copiadas do site (frontend/src/app/portal/paginas/mentor-conteudos.ts e
 * mentor-pagina.ts): quem muda uma confere a outra. Aqui não há os conteúdos "em breve", que só o site mostra.
 */

/** As partes da página do mentor (o índice fixo desce até elas; um link pode pedir uma). */
export type ParteDoMentor = 'conteudos' | 'duvidas' | 'comunidade' | 'sobre';

/** O mentor tem uma página só. parte: já na parte pedida (quem vem da comunidade chega na dela). */
export const rotaDaPaginaDoMentor = (id: string, parte?: ParteDoMentor): Href => ({
  pathname: '/mentores/[id]',
  params: { id, ...(parte ? { parte } : {}) },
});

/**
 * Para onde vai o nome de alguém na comunidade: o líder, ao perfil dele; o mentor, à página dele, na parte da
 * comunidade. O mentor sem conteúdo no app fica com o perfil comum.
 */
export function rotaDoPerfil(m: Pick<Membro, 'codigo' | 'mentor'>, mentores: Mentor[] | undefined): Href {
  return m.mentor && mentores?.some((x) => x.id === m.mentor)
    ? rotaDaPaginaDoMentor(m.mentor, 'comunidade')
    : { pathname: '/lider/[codigo]', params: { codigo: m.codigo } };
}

/** Um conteúdo do mentor com o caminho da pessoa por ele. */
export interface ConteudoDoMentor {
  titulo: Titulo;
  situacao: 'andamento' | 'concluido' | 'novo';
  /** A parte já vista do conteúdo inteiro (0 a 1), só do que está em andamento. */
  vista: number | null;
  /** "Trilha · faltam 1 h 4 min". */
  linha: string;
}

/** Os conteúdos do mentor: o que a pessoa começou, na frente, com o que falta; os outros, com o tamanho. */
export function caminhoPelosConteudos(
  conteudos: Titulo[],
  progresso: Record<string, Progresso>,
  continuar: ReadonlySet<string>,
  catalogo: CatalogoDaApi | undefined,
): ConteudoDoMentor[] {
  const itens = conteudos.map((titulo): ConteudoDoMentor => {
    const categoria = catalogo?.categorias?.find((c) => c.id === titulo.categoria)?.nome;
    const linha = (resto: string) => [categoria, resto].filter(Boolean).join(' · ');
    const p = progresso[titulo.id];
    if (continuar.has(titulo.id)) {
      const { faltam, fracao } = quantoFalta(titulo, p ?? null);
      return {
        titulo,
        situacao: 'andamento',
        vista: Math.max(0.02, fracao),
        linha: linha(p?.concluido ? 'revendo' : faltaTempo(faltam)),
      };
    }
    if (p?.concluido) return { titulo, situacao: 'concluido', vista: null, linha: linha('você concluiu') };
    return { titulo, situacao: 'novo', vista: null, linha: linha(duracao(titulo)) };
  });
  return [...itens.filter((i) => i.situacao === 'andamento'), ...itens.filter((i) => i.situacao !== 'andamento')];
}

/** "Você concluiu 1 de 4" (vazio enquanto não concluiu nenhum). */
export function quantosConcluiu(conteudos: Titulo[], progresso: Record<string, Progresso>): string {
  const n = conteudos.filter((t) => progresso[t.id]?.concluido).length;
  if (!n) return '';
  if (n < conteudos.length) return `Você concluiu ${n} de ${conteudos.length}`;
  return n === 1 ? 'Você concluiu este conteúdo' : `Você concluiu todos os ${n}`;
}

/** A bio completa em parágrafos (sem ela, a mini bio). */
export function paragrafosDoSobre(m: Mentor): string[] {
  return (m.bio || m.miniBio || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export interface LinkDoMentor {
  rotulo: string;
  url: string;
  icone: 'linkedin' | 'instagram' | 'globo';
}

export function linksDoMentor(m: Mentor): LinkDoMentor[] {
  const links: LinkDoMentor[] = [];
  if (m.linkedin) links.push({ rotulo: 'LinkedIn', url: m.linkedin, icone: 'linkedin' });
  if (m.instagram) links.push({ rotulo: 'Instagram', url: m.instagram, icone: 'instagram' });
  // "https://www.exemplo.com.br/" → "exemplo.com.br": o que se lê no botão do site.
  if (m.site)
    links.push({
      rotulo: m.site.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '') || 'Site',
      url: m.site,
      icone: 'globo',
    });
  return links;
}

/** Pergunta quem assiste: o conteúdo que o plano dela não abre fica de fora. */
export const daParaPerguntar = (t: Titulo): boolean => !t.bloqueado && aulasDe(t).length > 0;

/** A aula de onde a pergunta parte: a em que a pessoa parou naquele conteúdo; senão, a primeira. Nenhuma, se ele não abre para ela. */
export function aulaParaPerguntar(t: Titulo, progresso: Record<string, Progresso>): Aula | undefined {
  if (t.bloqueado) return undefined;
  const aulas = aulasDe(t);
  return aulas.find((a) => a.id === progresso[t.id]?.aula) ?? aulas[0];
}
