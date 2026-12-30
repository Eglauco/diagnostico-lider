/**
 * O que o plano pago abre, em números e em nomes: a matéria da tela dele (app/planos.tsx) e dos convites. CÓPIA de
 * frontend/src/app/portal/planos/o-que-abre.ts: mude os dois juntos. Só o que está no catálogo: nenhum número daqui é promessa.
 */
import type { CatalogoDaApi, Pessoa } from '@/api/tipos';

import { aulasDe, disponivel, minutosTotais, qualAula, umVideoSo, type Titulo } from './catalogo';

/** O que uma lista de conteúdos soma: os números das vantagens do plano. */
export interface Contas {
  conteudos: number;
  /** Horas de aulas, inteiras. */
  horas: number;
  materiais: number;
  avaliacoes: number;
}

export function contasDe(titulos: readonly Titulo[]): Contas {
  const provas = titulos.flatMap((t) => t.modulos ?? []).filter((m) => m.perguntas?.length || m.perguntasFechadas);
  return {
    conteudos: titulos.length,
    horas: Math.floor(titulos.reduce((soma, t) => soma + minutosTotais(t), 0) / 60),
    materiais: titulos
      .flatMap(aulasDe)
      .reduce((soma, a) => soma + (a.materiais?.length ?? 0) + (a.materiaisFechados?.length ?? 0), 0),
    avaliacoes: provas.length,
  };
}

/**
 * A ordem das capas numa parede do catálogo: as que já abrem espalhadas entre as outras, para a parede de hoje ser escura com alguns
 * pontos de luz.
 */
export function espalhados(titulos: readonly Titulo[]): Titulo[] {
  const porGosto = [...titulos].sort((a, b) => b.popularidade - a.popularidade);
  const abertos = porGosto.filter((t) => !t.bloqueado);
  const passo = Math.max(1, Math.floor(titulos.length / (abertos.length || 1)));
  const parede = porGosto.filter((t) => t.bloqueado);
  abertos.forEach((t, i) => parede.splice(Math.min(parede.length, 1 + i * passo), 0, t));
  return parede;
}

/** "a, b e c". (O site usa Intl.ListFormat, que o motor do app não tem.) */
const emLista = (partes: string[]): string =>
  partes.length < 2 ? (partes[0] ?? '') : `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;

/** Onde a pessoa parou num conteúdo que se fechou quando o plano dela acabou: "no módulo 2, aula 1" (nulo: não começou, ou é um vídeo só). */
export function ondeFicou(t: Titulo, aulaId: string | null | undefined): string | null {
  const aula = umVideoSo(t) ? undefined : aulasDe(t).find((a) => a.id === aulaId);
  if (!aula) return null;
  const qual = qualAula(t, aula);
  return `${qual.startsWith('módulo') ? 'no' : 'na'} ${qual}`;
}

/** Os nomes que cabem embaixo de um número: os dois primeiros e quantos faltam. */
export const algunsNomes = (nomes: string[]): string =>
  emLista(nomes.length <= 2 ? nomes : [...nomes.slice(0, 2), `mais\u00a0${nomes.length - 2}`]);

/** Os outros conteúdos que o plano abre junto (primeiro os que têm a ver com a pessoa) e quantas horas eles somam. */
export function oQueAbreJunto(
  todos: readonly Titulo[],
  este: Titulo | null,
  temasDela: readonly string[] = [],
): { titulos: Titulo[]; horas: number } {
  const dela = (t: Titulo) => Number(t.temas.some((tema) => temasDela.includes(tema)));
  const titulos = todos
    .filter((t) => t.bloqueado && disponivel(t) && t.id !== este?.id)
    .sort((a, b) => dela(b) - dela(a) || b.popularidade - a.popularidade);
  const minutos = titulos.reduce((soma, t) => soma + minutosTotais(t), 0);
  return { titulos, horas: Math.floor(minutos / 60) };
}

/** Os temas que trabalham o que o diagnóstico dela mostrou de mais fraco. */
export const temasDaDimensao = (temas: CatalogoDaApi['temas'], pessoa: Pessoa | null): string[] =>
  pessoa?.dimensaoFracaCodigo
    ? (temas ?? []).filter((x) => x.dimensao === pessoa.dimensaoFracaCodigo).map((x) => x.nome)
    : [];
