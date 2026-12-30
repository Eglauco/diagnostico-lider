import { useEffect, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import {
  Easing,
  useAnimatedReaction,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { numero } from '@/dominio/formatos';

/** Quanto a contagem leva (ms). */
const SUBIDA = 1300;

/**
 * Um número que sobe do que a pessoa tem hoje até o que o plano abre, junto com a luz da tela. Vai dentro de um texto, que diz ao leitor de
 * tela o número final. Quem pediu menos movimento já o vê pronto.
 */
export function NumeroQueSobe({
  de,
  ate,
  atraso = 0,
  style,
}: {
  de: number;
  ate: number;
  /** Quanto a contagem espera para começar (ms). */
  atraso?: number;
  style?: StyleProp<TextStyle>;
}) {
  const parado = useReducedMotion();
  const [mostrado, setMostrado] = useState(parado ? ate : de);
  const conta = useSharedValue(parado ? ate : de);
  useEffect(() => {
    conta.value = parado
      ? ate
      : withDelay(atraso, withTiming(ate, { duration: SUBIDA, easing: Easing.out(Easing.cubic) }));
  }, [ate, atraso, parado, conta]);
  // O texto só muda quando o número inteiro muda: são poucas trocas, e não uma por quadro.
  useAnimatedReaction(
    () => Math.round(conta.value),
    (agora, antes) => {
      if (antes !== null && agora !== antes) scheduleOnRN(setMostrado, agora);
    },
  );
  return <Text style={style}>{numero(mostrado)}</Text>;
}
