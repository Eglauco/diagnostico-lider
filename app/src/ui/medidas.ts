import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MARGEM } from './tema';

/**
 * As medidas das fileiras e das grades, tiradas dos apps de vídeo (22/12/2026): cabem N cartazes inteiros e um pedaço
 * do próximo, que chama para arrastar. No celular são 3, no tablet em pé 4 e deitado 6; no Top 10, com o número
 * grande ao lado, cabem 2, 3 e 4. Tudo sai da largura da tela: girar o tablet refaz a conta.
 */
export const VAO = 6;
/** O quanto do próximo cartaz aparece na ponta da fileira. */
const PEDACO = 0.26;
export const PROPORCAO_DO_CARTAZ = 5 / 7;

/** A largura a partir da qual a tela é de tablet (a mesma régua do Android: 600 dp). */
export const LARGURA_DO_TABLET = 600;
/** A coluna da página do conteúdo no tablet: o texto não atravessa a tela inteira. */
export const COLUNA = 600;

export interface Medidas {
  largura: number;
  altura: number;
  tablet: boolean;
  deitado: boolean;
  /** Quantos cartazes inteiros cabem na fileira (e as colunas das grades). */
  colunas: number;
  cartaz: number;
  alturaDoCartaz: number;
}

export function medidasDe(largura: number, altura: number): Medidas {
  const tablet = Math.min(largura, altura) >= LARGURA_DO_TABLET;
  const colunas = largura < LARGURA_DO_TABLET ? 3 : largura < 960 ? 4 : 6;
  const cartaz = (largura - MARGEM - colunas * VAO) / (colunas + PEDACO);
  return {
    largura,
    altura,
    tablet,
    deitado: largura > altura,
    colunas,
    cartaz,
    alturaDoCartaz: cartaz / PROPORCAO_DO_CARTAZ,
  };
}

export function useMedidas(): Medidas {
  const { width, height } = useWindowDimensions();
  return medidasDe(width, height);
}

/** A largura de cada cartaz numa grade que ocupa `largura` com `colunas` colunas. */
export const larguraNaGrade = (largura: number, colunas: number) =>
  Math.floor((largura - MARGEM * 2 - VAO * (colunas - 1)) / colunas);

/** A barra de abas flutua sobre as telas: a altura dela e a folga até a borda de baixo. */
export const ALTURA_DA_BARRA = 64;
export const FOLGA_DA_BARRA = 8;

/** O espaço que as telas deixam embaixo para a barra de abas não cobrir o fim do conteúdo. */
export function useEspacoDaBarra(): number {
  return useSafeAreaInsets().bottom + FOLGA_DA_BARRA + ALTURA_DA_BARRA + 24;
}
