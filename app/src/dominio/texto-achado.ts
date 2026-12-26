import { normalizar } from './catalogo';

/*
 * O que a pessoa procurou, em destaque dentro do texto achado, sem ligar para acentos nem maiúsculas. Repete
 * frontend/src/app/portal/texto-achado.ts.
 */

/** Um pedaço de texto, marcado quando é o que a pessoa digitou. */
export interface Pedaco {
  texto: string;
  marcado: boolean;
}

const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, (c) => '\\' + c);

/**
 * Onde a palavra aparece no texto (os dois já sem acento nem caixa). Sem a palavra exata, vale o começo de uma palavra
 * com a mesma raiz, para o singular achar o plural e o contrário ("difícil" acha "Conversas difíceis").
 */
function posicoes(texto: string, termo: string): [number, number][] {
  const achadas: [number, number][] = [];
  for (let i = texto.indexOf(termo); i >= 0; i = texto.indexOf(termo, i + termo.length))
    achadas.push([i, i + termo.length]);
  if (achadas.length || termo.length < 5) return achadas;
  const raiz = termo.slice(0, Math.max(4, termo.length - 2));
  const palavra = new RegExp(`(?<![\\p{L}\\p{N}])${escapar(raiz)}[\\p{L}\\p{N}]*`, 'gu');
  for (const m of texto.matchAll(palavra)) achadas.push([m.index, m.index + m[0].length]);
  return achadas;
}

/** As palavras digitadas, sem acento nem caixa. */
const termosDe = (busca: string) => normalizar(busca).split(/\s+/).filter(Boolean);

/**
 * O que a pessoa buscou em destaque: a frase inteira, quando ela aparece inteira; senão, cada palavra, menos as de 1 ou 2
 * letras ("a", "de"), que marcariam o texto todo (elas só ficam quando são tudo o que foi buscado).
 */
export function marcar(texto: string, busca: string): Pedaco[] {
  const termos = termosDe(busca);
  const frase = termos.join(' ');
  if (termos.length > 1 && normalizar(texto).includes(frase)) return destacar(texto, [frase]);
  const longas = termos.filter((p) => p.length >= 3);
  return destacar(texto, longas.length ? longas : termos);
}

/** O texto em pedaços, com estas palavras marcadas. */
function destacar(texto: string, termos: string[]): Pedaco[] {
  const letras = [...texto];
  // Letra por letra: o texto sem acento fica do mesmo tamanho.
  const simples = letras.map((l) => normalizar(l).charAt(0) || l).join('');
  const marcadas = letras.map(() => false);
  for (const parte of termos) for (const [inicio, fim] of posicoes(simples, parte)) marcadas.fill(true, inicio, fim);
  const pedacos: Pedaco[] = [];
  letras.forEach((letra, i) => {
    const ultimo = pedacos.at(-1);
    if (ultimo && ultimo.marcado === marcadas[i]) ultimo.texto += letra;
    else pedacos.push({ texto: letra, marcado: marcadas[i] });
  });
  return pedacos;
}

/**
 * O trecho começando perto da primeira palavra achada, para as listas que mostram poucas linhas: com mais de `antes`
 * letras antes dela, o começo vira "…" e o corte cai num espaço. Sem palavra achada, fica como está.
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
