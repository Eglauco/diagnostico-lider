import type { MensagemNaTela } from '@/dominio/mensagens';

/*
 * Uma conversa pode ter milhares de mensagens, e cada uma custa caro para montar: com mil na tela, o aparelho para por
 * segundos. A lista monta só um pedaço por vez, em volta do que a pessoa vê, e ele cresce e anda com a rolagem. O pedaço é
 * marcado pelos números das mensagens, e não pela posição: o que chega no meio não o tira do lugar.
 */
export interface Janela {
  /** O número da primeira mensagem montada. */
  de: number;
  /** O da última. Nulo: até o fim da conversa, com o que chegar. */
  ate: number | null;
}

/*
 * Poucas por vez: num tablet simples, montar trinta de uma vez parava a rolagem por um quinto de segundo. Ao abrir, basta
 * encher a tela; o resto entra logo depois, um pouco de cada vez.
 */
const AO_ABRIR = 28;
const DE_CADA_LADO = 15;
const PASSO = 12;
/** Quantas ficam montadas, no máximo: ao crescer de um lado, o pedaço solta do outro. */
export const MONTADAS = 150;

type Mensagens = readonly MensagemNaTela[];

/** De uma posição até a outra, como no slice. O que ainda está saindo não tem número: fica sempre junto do fim. */
function pedaco(ms: Mensagens, i: number, f: number): Janela {
  let primeira = i;
  while (primeira > 0 && ms[primeira]?.saida) primeira--;
  return { de: ms[primeira]?.seq ?? 0, ate: f >= ms.length || ms[f].saida ? null : ms[f - 1].seq };
}

export const janelaNoFim = (ms: Mensagens): Janela => pedaco(ms, Math.max(0, ms.length - AO_ABRIR), ms.length);

/** O pedaço em volta de uma mensagem. adiante: quantas depois dela (a que abre no alto da tela precisa de uma tela inteira). */
export function janelaEm(ms: Mensagens, seq: number, adiante = DE_CADA_LADO): Janela {
  const i = ms.findIndex((m) => !m.saida && m.seq >= seq);
  if (i < 0) return janelaNoFim(ms);
  return pedaco(ms, Math.max(0, i - DE_CADA_LADO), Math.min(ms.length, i + adiante + 1));
}

/** A conversa aberta na primeira mensagem não lida. */
export const janelaNasNovas = (ms: Mensagens, primeira: number): Janela => janelaEm(ms, primeira, AO_ABRIR);

/** Onde o pedaço começa e acaba na conversa de agora, como no slice. */
export function pontasDa(ms: Mensagens, { de, ate }: Janela): [number, number] {
  const i = ms.findIndex((m) => !!m.saida || m.seq >= de);
  const depois = ate === null ? -1 : ms.findIndex((m) => !!m.saida || m.seq > ate);
  const f = depois < 0 ? ms.length : depois;
  // A conversa foi limpa ou encurtada, e o pedaço não existe mais: o fim dela.
  return i >= 0 && i < f ? [i, f] : [Math.max(0, ms.length - AO_ABRIR), ms.length];
}

export function maisAntigas(ms: Mensagens, janela: Janela): Janela {
  const [i, f] = pontasDa(ms, janela);
  const de = Math.max(0, i - PASSO);
  return pedaco(ms, de, Math.min(f, de + MONTADAS));
}

export function maisNovas(ms: Mensagens, janela: Janela): Janela {
  const [i, f] = pontasDa(ms, janela);
  const ate = Math.min(ms.length, f + PASSO);
  return pedaco(ms, Math.max(i, ate - MONTADAS), ate);
}
