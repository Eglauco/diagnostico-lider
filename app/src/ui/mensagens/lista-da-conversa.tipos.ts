import type { ReactElement, Ref } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import type { LinhaDaConversa } from '@/dominio/mensagens';

export interface ControleDaLista {
  /** Ao fim do que está montado (com temDepois, o fim da conversa é outro lugar: quem chama muda o pedaço). */
  irAoFim: (animado?: boolean) => void;
  /** Até uma linha, no meio da tela. Falso: ela não está montada. */
  irPara: (chave: string) => boolean;
  /**
   * A pessoa escreve num campo dentro de uma linha (o comentário da avaliação): com o teclado aberto, a conversa para nele, e não
   * no fim. `ponto` diz quantos pontos abaixo do alto da linha ele começa. Nulo: terminou.
   */
  manterAVista: (campo: CampoNaLinha | null) => void;
  /** Diz de novo o que está na tela: a conversa voltou à vista, e o que chegou enquanto ela estava coberta aparece agora. */
  conferir: () => void;
}

export interface CampoNaLinha {
  chave: string;
  ponto: () => number;
}

/** Onde a lista se põe: ao abrir e a cada vez que o pedaço montado passa para outro ponto da conversa. */
export interface LugarNaConversa {
  /** Muda a cada pedido: o mesmo lugar, pedido de novo, vale de novo. */
  vez: number;
  /** A linha que a pessoa vai ver. Nula: o fim. */
  chave: string | null;
  /** No alto da tela (a das novas) ou no meio. */
  onde: 'alto' | 'meio';
}

/** O que a lista precisa saber de uma linha: a chave dela e se é uma mensagem. O Suporte tem as linhas dele. */
export interface LinhaDaLista {
  chave: string;
  tipo: string;
}

/** A lista das mensagens é uma no aparelho (o teclado empurra) e outra no navegador; as duas têm estas propriedades. */
export interface PropsDaLista<L extends LinhaDaLista = LinhaDaConversa> {
  ref: Ref<ControleDaLista>;
  /** Só o pedaço da conversa que fica montado. */
  linhas: L[];
  desenhar: (linha: L) => ReactElement;
  /** O começo da conversa (ou o "carregando" das mais antigas). */
  cabecalho: ReactElement;
  /** Quem está digitando, embaixo da última. */
  rodape: ReactElement | null;
  lugar: LugarNaConversa;
  /**
   * A linha de que a lista não passa ao acompanhar o fim, até ela aparecer: a marca das que a pessoa não viu chegar ou a que
   * acabou de chegar. Se não couber tudo na tela, a conversa para ali, e o botão diz quantas há embaixo.
   */
  pararEm: string | null;
  /** A mensagem mais nova da conversa inteira, montada ou não, e se fui eu que mandei. */
  fim: string | undefined;
  minha: boolean;
  /** Há mais antigas para montar (ou para buscar) ao chegar perto do começo, e mais novas ao chegar perto do fim. */
  temAntes: boolean;
  temDepois: boolean;
  aoPedirAntes: () => void;
  aoPedirDepois: () => void;
  /** As linhas que estão na tela (para marcar como lidas). */
  aoVer: (linhas: L[]) => void;
  aoMudarPerto: (pertoDoFim: boolean) => void;
  /** A altura do campo de escrever com uma linha só, e o quanto ele passou disso (as linhas a mais, a resposta citada). */
  base: number;
  extra: SharedValue<number>;
  /** A altura inteira do campo (no navegador, onde ela é um estado comum). */
  altura: number;
  /** O espaço embaixo do campo até a borda da tela. */
  pe: number;
}

/** Até aqui do fim, a mensagem nova rola a conversa; mais longe, aparece o botão "novas mensagens". */
export const PERTO_DO_FIM = 100;
/** Onde a linha "novas" para ao abrir: com um pouco do que já foi lido em cima. */
export const NOVAS_NO_ALTO = 96;
/** O tempo de uma rolagem até uma linha: as mais antigas esperam, para não mudar o destino no meio do caminho. */
export const NO_CAMINHO = 700;
/**
 * O que pode faltar embaixo de uma mensagem para ela já contar como vista: ao abrir, a lista para a um ou dois pontos do fim
 * (o campo de escrever acaba de se medir), e sem esta folga a última não seria lida.
 */
export const QUASE_INTEIRA = 8;
/** Um crescimento pequeno embaixo (a reação, a hora) não solta a conversa do fim. */
export const CRESCE_POUCO = 80;
/** A quantas telas da beirada pedir mais mensagens: numa rolagem rápida, elas chegam antes do dedo. Parada no fim, basta uma. */
export const TELAS_DE_FOLGA = 2;
/** Entre um pedido de mais mensagens e o seguinte: a posição da tela leva um instante para contar as que entraram. */
export const ENTRE_PEDIDOS = 160;
/** Depois de entrarem ou saírem linhas, quando conferir se ainda falta conversa para encher a tela. */
export const MEDIR = 320;
