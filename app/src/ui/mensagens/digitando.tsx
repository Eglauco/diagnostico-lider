import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { cor } from '@/ui/tema';

/** A bolha dos três pontos: a outra pessoa está escrevendo. */
export function Digitando({ nome }: { nome: string }) {
  return (
    <View
      style={estilos.bolha}
      accessible
      accessibilityLabel={`${nome} está digitando`}
      accessibilityLiveRegion="polite"
    >
      {[0, 1, 2].map((i) => (
        <Ponto key={i} vez={i} />
      ))}
    </View>
  );
}

function Ponto({ vez }: { vez: number }) {
  const parado = useReducedMotion();
  const brilho = useSharedValue([1, 0.6, 0.3][vez]);
  useEffect(() => {
    if (parado) return;
    brilho.set(
      withDelay(
        vez * 160,
        withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0.3, { duration: 480 })), -1),
      ),
    );
  }, [brilho, parado, vez]);
  const luz = useAnimatedStyle(() => ({ opacity: brilho.get() }));
  return <Animated.View style={[estilos.ponto, luz]} />;
}

const estilos = StyleSheet.create({
  bolha: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    width: 62,
    height: 40,
    marginTop: 12,
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    backgroundColor: cor.camada2,
  },
  ponto: { width: 7, height: 7, borderRadius: 4, backgroundColor: cor.texto2 },
});
