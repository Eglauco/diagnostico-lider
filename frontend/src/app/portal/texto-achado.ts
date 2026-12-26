import { normalizar } from './catalogo';

/*
 * O termo buscado em destaque, sem ligar para acentos nem maiúsculas: a busca do portal (aulas e materiais de apoio) e a
 * da Comunidade (líderes, conteúdos e conversas) marcam o que a pessoa digitou com o TextoMarcado.
 */

/** Um pedaço de texto, marcado quando é o que a pessoa digitou. */
export interface Pedaco {
  texto: string;
  marcado: boolean;
}

/** As palavras digitadas, sem acento nem caixa. */
export function termosDe(termo: string): string[] {
  return normalizar(termo).split(/\s+/).filter(Boolean);
}

/**
 * Onde a palavra aparece no texto (os dois já sem acento nem caixa). Sem a palavra exata, vale o começo de uma palavra
 * com a mesma raiz, para o singular achar o plural e o contrário ("difícil" acha "Conversas difíceis", "turnos" acha
 * "turno"): a raiz é a palavra sem as 2 últimas letras (no mínimo 4), e o trecho marcado vai até o fim da palavra.
 */
export function posicoes(texto: string, termo: string): [number, number][] {
  const achadas: [number, number][] = [];
  for (let i = texto.indexOf(termo); i >= 0; i = texto.indexOf(termo, i + termo.length))
    achadas.push([i, i + termo.length]);
  if (achadas.length || termo.length < 5) return achadas;
  const raiz = termo.slice(0, Math.max(4, termo.length - 2));
  const palavra = new RegExp(`(?<![\\p{L}\\p{N}])${escapar(raiz)}[\\p{L}\\p{N}]*`, 'gu');
  for (const m of texto.matchAll(palavra)) achadas.push([m.index, m.index + m[0].length]);
  return achadas;
}

function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, (c) => '\\' + c);
}

/** Cada letra sem acento nem caixa, uma por uma (o texto plano tem o mesmo tamanho do original). */
function plano(letras: string[]): string {
  return letras.map((l) => normalizar(l).charAt(0) || l).join('');
}

/**
 * O trecho começando perto da primeira palavra achada, para listas que mostram só 2 linhas (o menu da busca): com mais de
 * `antes` letras antes dela, o começo vira "…" e o corte cai num espaço. Sem palavra achada, fica como está.
 */
export function pertoDaPalavra(pedacos: Pedaco[], antes = 30): Pedaco[] {
  const primeiro = pedacos.findIndex((p) => p.marcado);
  if (primeiro <= 0) return pedacos;
  const comeco = pedacos
    .slice(0, primeiro)
    .map((p) => p.texto)
    .join('');
  if (comeco.length <= antes + 1) return pedacos;
  const resto = comeco.slice(comeco.length - antes);
  const espaco = resto.indexOf(' ');
  const corte = (espaco >= 0 ? resto.slice(espaco + 1) : resto).replace(/^[…\s]+/, '');
  return [{ texto: '…' + corte, marcado: false }, ...pedacos.slice(primeiro)];
}

/**
 * O que a pessoa buscou em destaque: a frase inteira, quando ela aparece inteira; senão, cada palavra, menos as de 1 ou 2
 * letras ("a", "de"), que marcariam o texto todo (elas só ficam quando são tudo o que foi buscado). Repetida em
 * app/src/dominio/texto-achado.ts.
 */
export function marcar(texto: string, termo: string): Pedaco[] {
  const termos = termosDe(termo);
  const frase = termos.join(' ');
  if (termos.length > 1 && normalizar(texto).includes(frase)) return destacar(texto, [frase]);
  const longas = termos.filter((p) => p.length >= 3);
  return destacar(texto, longas.length ? longas : termos);
}

/** O texto em pedaços, com as palavras digitadas marcadas, sem ligar para acentos nem maiúsculas. */
export function destacar(texto: string, termos: string[] | string): Pedaco[] {
  const partes = typeof termos === 'string' ? termosDe(termos) : termos;
  const letras = [...texto];
  const simples = plano(letras);
  const marcadas = letras.map(() => false);
  for (const parte of partes) {
    for (const [inicio, fim] of posicoes(simples, parte)) marcadas.fill(true, inicio, fim);
  }
  const pedacos: Pedaco[] = [];
  letras.forEach((letra, i) => {
    const ultimo = pedacos.at(-1);
    if (ultimo && ultimo.marcado === marcadas[i]) ultimo.texto += letra;
    else pedacos.push({ texto: letra, marcado: marcadas[i] });
  });
  return pedacos;
}
