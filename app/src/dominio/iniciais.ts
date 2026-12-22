/**
 * As cores das iniciais (8 tons e a conta sobre o texto) e os nomes curtos do ranking: a mesma regra de
 * `frontend/src/app/portal/ranking/dados-do-ranking.ts` e de `RegrasDaComunidade.java` no servidor (mude as três
 * juntas). A comunidade já manda a cor de cada líder; o ranking manda só o nome, e a cor sai daqui.
 */
const CORES = ['#3d5a8a', '#6f4a86', '#2f6e62', '#85553a', '#4f6a2c', '#8a3f52', '#3f6380', '#6b5a2a'];

/** O fundo de quem mostra só as iniciais. */
export const COR_ANONIMA = '#4a4d55';

export function corDe(nome: string): string {
  let soma = 0;
  for (const letra of nome) soma = (soma * 31 + letra.charCodeAt(0)) >>> 0;
  return CORES[soma % CORES.length];
}

/** "Clara Martins Souza" vira "Clara S.", como os outros nomes do ranking (a mesma conta do servidor). */
export function nomeCurto(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return 'Líder';
  if (partes.length < 2) return partes[0];
  return `${partes[0]} ${[...partes[partes.length - 1]][0].toLocaleUpperCase('pt-BR')}.`;
}

/** "Clara Martins Souza" vira "C. S.": como aparece quem desligou o nome (a mesma conta do servidor). */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return 'Líder';
  const letra = (p: string) => [...p][0].toLocaleUpperCase('pt-BR');
  return partes.length < 2 ? `${letra(partes[0])}.` : `${letra(partes[0])}. ${letra(partes[partes.length - 1])}.`;
}

/** As letras do círculo: "Clara S." vira "CS"; "C. S." vira "CS"; "Clara" vira "C". */
export function letrasDoCirculo(nome: string): string {
  const partes = nome.replace(/\./g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  const letra = (p: string) => [...p][0].toLocaleUpperCase('pt-BR');
  return partes.length < 2 ? letra(partes[0]) : letra(partes[0]) + letra(partes[partes.length - 1]);
}
