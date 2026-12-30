import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

const LARGURA = 90;

/** Uma faixa de luz que atravessa uma vez o botão em que está, quando ele aparece. Quem pediu menos movimento não a vê. */
export function Brilho({ atraso = 700 }: { atraso?: number }) {
  const parado = useReducedMotion();
  const [largura, setLargura] = useState(0);
  const passo = useSharedValue(0);
  useEffect(() => {
    if (!parado && largura)
      passo.value = withDelay(atraso, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }));
  }, [parado, largura, atraso, passo]);
  const luz = useAnimatedStyle(() => ({
    transform: [{ translateX: -LARGURA * 1.4 + passo.value * (largura + LARGURA * 2.4) }, { skewX: '-18deg' }],
  }));
  if (parado) return null;
  return (
    <Animated.View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
      pointerEvents="none"
      aria-hidden
    >
      <Animated.View style={[estilos.faixa, luz]}>
        <LinearGradient
          colors={['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0.55)', 'rgba(255, 255, 255, 0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({ faixa: { position: 'absolute', top: 0, bottom: 0, left: 0, width: LARGURA } });
