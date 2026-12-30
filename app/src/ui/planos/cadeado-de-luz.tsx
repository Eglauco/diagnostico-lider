import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { cor } from '../tema';

/** Quanto a luz cresce além do cadeado. */
const ALCANCE = 3.6;

/**
 * O cadeado dourado do plano pago, o mesmo do site (portal/planos/cadeado-de-luz.ts). Ele se abre quando aparece: a alça se solta e uma luz
 * corre para fora. Quem pediu menos movimento já o vê aberto. É só desenho: quem usa diz em palavras o que ele quer dizer.
 */
export function CadeadoDeLuz({
  tamanho = 48,
  atraso = 250,
  fechado,
  style,
}: {
  tamanho?: number;
  atraso?: number;
  /** Fica fechado (quem usa ainda vai acender a cena). */
  fechado?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const parado = useReducedMotion();
  const alca = useSharedValue(parado && !fechado ? 1 : 0);
  const luz = useSharedValue(0);
  useEffect(() => {
    if (fechado || parado) {
      alca.value = fechado ? 0 : 1;
      return;
    }
    alca.value = withDelay(atraso, withSpring(1, { damping: 9, stiffness: 190, mass: 0.7 }));
    luz.value = withDelay(atraso + 180, withTiming(1, { duration: 1000, easing: Easing.out(Easing.cubic) }));
  }, [fechado, parado, atraso, alca, luz]);
  const k = tamanho / 48;
  const estiloDaAlca = useAnimatedStyle(() => ({
    transform: [{ translateY: -4 * k * alca.value }, { rotate: `${24 * alca.value}deg` }],
  }));
  const estiloDaLuz = useAnimatedStyle(() => ({
    opacity: luz.value === 0 ? 0 : interpolate(luz.value, [0, 1], [0.9, 0]),
    transform: [{ scale: interpolate(luz.value, [0, 1], [0.5 / ALCANCE, 1]) }],
  }));
  const lado = tamanho * ALCANCE;
  return (
    <View style={[{ width: tamanho, height: tamanho }, style]} aria-hidden pointerEvents="none">
      <Animated.View
        style={[
          estilos.luz,
          { width: lado, height: lado, left: (tamanho - lado) / 2, top: (tamanho - lado) / 2 },
          estiloDaLuz,
        ]}
      >
        <Svg width={lado} height={lado} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id="luz-do-cadeado" cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={cor.planoClaro} stopOpacity={0.95} />
              <Stop offset="0.66" stopColor={cor.plano} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="50" cy="50" r="50" fill="url(#luz-do-cadeado)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [32.5 * k, 22 * k, 0] }, estiloDaAlca]}>
        <Svg width={tamanho} height={tamanho} viewBox="0 0 48 48" style={estilos.semCorte}>
          <Path
            d="M15.5 23v-7.5a8.5 8.5 0 0 1 17 0V23"
            fill="none"
            stroke={cor.planoClaro}
            strokeWidth={4.6}
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>
      <Svg width={tamanho} height={tamanho} viewBox="0 0 48 48" style={StyleSheet.absoluteFill}>
        <Rect x="8.5" y="21" width="31" height="23" rx="6.5" fill={cor.plano} />
        <Path
          d="M24 28.6a2.9 2.9 0 0 1 1.5 5.38v3.12a1.5 1.5 0 0 1-3 0v-3.12A2.9 2.9 0 0 1 24 28.6z"
          fill={cor.sobrePlano}
        />
      </Svg>
    </View>
  );
}

const estilos = StyleSheet.create({ luz: { position: 'absolute' }, semCorte: { overflow: 'visible' } });
