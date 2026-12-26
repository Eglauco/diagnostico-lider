import { useWindowDimensions } from 'react-native';

import { LARGURA_DO_TABLET } from '@/ui/medidas';

/** A partir desta largura (o tablet deitado), a lista e a conversa ficam lado a lado. */
export const DUAS_COLUNAS = 840;
export const COLUNA_DA_LISTA = 392;

export const useDuasColunas = () => useWindowDimensions().width >= DUAS_COLUNAS;

/** O tablet em pé tem altura de sobra: o botão fica logo depois do que a pessoa preencheu, e não lá na ponta da tela. */
export function useTelaAlta(): boolean {
  const { width, height } = useWindowDimensions();
  return width >= LARGURA_DO_TABLET && height >= 900;
}

/** A largura da conversa: a tela toda, ou o que sobra ao lado da lista. */
export function useLarguraDaConversa(): number {
  const { width } = useWindowDimensions();
  return width >= DUAS_COLUNAS ? width - COLUNA_DA_LISTA : width;
}
