import { useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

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
/** Abaixo desta largura, a tela é estreita: um celular pequeno, ou o zoom de tela do aparelho ligado (quem aumenta a letra costuma usar os dois). */
export const TELA_ESTREITA = 350;
/**
 * A coluna das telas de lista, de texto e de formulário no tablet deitado: uma linha de texto não atravessa a tela
 * inteira. É a mesma em todas. As telas de fotos e de vídeos usam a largura toda também deitado.
 */
export const COLUNA = 840;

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

/**
 * O cartão de uma aula nas fileiras de aulas: a miniatura é 16:9, então ele é mais largo que o cartaz. Cabem quase dois no celular, três e um
 * pedaço no tablet em pé e quatro e meio deitado.
 */
export function medidasDaAula(largura: number): { largura: number; vao: number } {
  const cabem = largura < LARGURA_DO_TABLET ? 1.82 : largura < 960 ? 3.32 : 4.6;
  const vao = largura < LARGURA_DO_TABLET ? 8 : 10;
  return { largura: Math.round((largura - MARGEM - Math.floor(cabem) * vao) / cabem), vao };
}

export function useMedidas(): Medidas {
  const { width, height } = useWindowDimensions();
  return medidasDe(width, height);
}

/** A largura do miolo de uma tela, em pontos: em pé, a tela toda; com o tablet deitado, a coluna. */
export function useLarguraDaColuna(maxima = COLUNA): number {
  const { width, height } = useWindowDimensions();
  return width > height ? Math.min(width, maxima) : width;
}

/** O estilo do miolo das telas de lista, de texto e de formulário, no lugar de um `maxWidth` em cada uma. */
export function useColuna(maxima = COLUNA): ViewStyle {
  return { width: '100%', maxWidth: useLarguraDaColuna(maxima), alignSelf: 'center' };
}

/** A largura de cada cartaz numa grade que ocupa `largura` com `colunas` colunas. */
export const larguraNaGrade = (largura: number, colunas: number) =>
  Math.floor((largura - MARGEM * 2 - VAO * (colunas - 1)) / colunas);

/** A barra de abas flutua sobre as telas: a altura dela e a folga até a borda de baixo. */
export const ALTURA_DA_BARRA = 64;
export const FOLGA_DA_BARRA = 8;

/** O que mais flutua embaixo agora (a barra do Suporte, com um atendimento aberto): quem desenha diz a altura. */
const useFlutuando = create<{ altura: number; noAlto: number }>(() => ({ altura: 0, noAlto: 0 }));
export const flutuaEmbaixo = (altura: number) => useFlutuando.setState({ altura });
/** No alto ficam o voltar e os botões de cada tela: nada flutua sobre eles, as telas é que descem (app/_layout.tsx). */
export const ocupaOAlto = (noAlto: number) => useFlutuando.setState({ noAlto });
export const useOAltoOcupado = () => useFlutuando((e) => e.noAlto);

/** Quanto a mais o fim de uma tela sobe para nada ficar embaixo do que flutua ali. */
export const useOQueFlutua = () => useFlutuando((e) => e.altura);

/** O espaço que as telas deixam embaixo para a barra de abas, e o que mais flutua ali, não cobrir o fim do conteúdo. */
export function useEspacoDaBarra(): number {
  return useSafeAreaInsets().bottom + FOLGA_DA_BARRA + ALTURA_DA_BARRA + 24 + useOQueFlutua();
}
