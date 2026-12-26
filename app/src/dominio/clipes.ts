import { indicadoPara, type Clipe, type Faixa, type Titulo } from './catalogo';
import type { Progresso } from './estado';

/** Um clipe na fila da tela Clipes, com o conteúdo de onde ele veio. */
export interface ClipeDaFila {
  id: string;
  clipe: Clipe;
  titulo: Titulo;
}

/** Quem a pessoa ainda não começou vem antes (e, entre eles, os indicados para a faixa dela); o concluído, por último. */
function grupo(t: Titulo, progresso: Progresso | undefined, faixa: Faixa | null): number {
  if (progresso?.concluido) return 3;
  if (progresso) return 2;
  return faixa && indicadoPara(t, faixa) ? 0 : 1;
}

/** Um número fixo para cada texto (FNV-1a): o sorteio do dia, igual em todas as vezes que a tela abre no mesmo dia. */
function sorteio(texto: string): number {
  let n = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) n = Math.imul(n ^ texto.charCodeAt(i), 0x01000193);
  return n >>> 0;
}

/**
 * A ordem dos clipes: um de cada conteúdo e, só depois, o segundo de cada, para dois do mesmo não passarem em seguida.
 * Dentro de cada volta, a ordem é sorteada a cada dia (quem abre todo dia não vê sempre o mesmo primeiro), com o que a
 * pessoa ainda não começou na frente.
 */
export function filaDeClipes(
  titulos: readonly Titulo[],
  progresso: Record<string, Progresso>,
  faixa: Faixa | null,
  dia: string,
): ClipeDaFila[] {
  const comClipes = titulos
    .filter((t) => t.clipes?.length)
    .map((t) => ({ t, grupo: grupo(t, progresso[t.id], faixa), sorte: sorteio(`${dia}:${t.id}`) }))
    .sort((a, b) => a.grupo - b.grupo || a.sorte - b.sorte)
    .map(({ t }) => t);
  const voltas = Math.max(0, ...comClipes.map((t) => t.clipes!.length));
  return Array.from({ length: voltas }, (_, volta) =>
    comClipes.flatMap((titulo) => {
      const clipe = titulo.clipes![volta];
      return clipe ? [{ id: clipe.id, clipe, titulo }] : [];
    }),
  ).flat();
}

/** O catálogo foi lido de novo: os clipes que já estavam na fila ficam no lugar e os novos entram no fim. */
export function continuarFila(atual: readonly ClipeDaFila[], nova: readonly ClipeDaFila[]): ClipeDaFila[] {
  if (!atual.length) return [...nova];
  const porId = new Map(nova.map((c) => [c.id, c]));
  const ficam = atual.flatMap((c) => porId.get(c.id) ?? []);
  const jaEstao = new Set(ficam.map((c) => c.id));
  return [...ficam, ...nova.filter((c) => !jaEstao.has(c.id))];
}
