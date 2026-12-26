import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { StyleSheet, type StyleProp, type View, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { tocar } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { cor } from '@/ui/tema';

/** Quanto arrastar para responder, e o quanto a bolha ainda cede depois disso. */
const LIMIAR = 56;
const CEDE = 32;
const LONGE = 9999;

export interface PropsDoArrastar {
  /** A mensagem, para saber onde ela está na tela. */
  ref?: Ref<ComponentRef<typeof View>>;
  minha: boolean;
  ligado: boolean;
  aoSoltar: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Arrastar uma mensagem para o lado responde a ela: a da outra pessoa para a direita, a minha para a esquerda. O aparelho
 * vibra quando já vale soltar. Quem não arrasta responde pelo menu (segurar) ou pelo leitor de tela.
 */
export function Arrastar({ ref, minha, ligado, aoSoltar, style, children }: PropsDoArrastar) {
  const sinal = minha ? -1 : 1;
  const volta = useReducedMotion() ? 0 : 200;
  const x = useSharedValue(0);
  const vale = useSharedValue(false);
  const andando = useSharedValue(false);
  // A seta só existe enquanto a pessoa arrasta: cada mensagem com a sua, parada, pesava o dobro para montar e rolar.
  const [comSeta, setComSeta] = useState(false);
  const gesto = usePanGesture({
    enabled: ligado,
    activeOffsetX: minha ? [-16, LONGE] : [-LONGE, 16],
    failOffsetX: minha ? [-LONGE, 12] : [-12, LONGE],
    failOffsetY: [-10, 10],
    onActivate: () => {
      'worklet';
      andando.set(true);
      scheduleOnRN(setComSeta, true);
    },
    onUpdate: (e) => {
      'worklet';
      const andou = Math.max(0, e.translationX * sinal);
      x.set(sinal * (andou <= LIMIAR ? andou : LIMIAR + Math.min(CEDE, (andou - LIMIAR) * 0.3)));
      const agora = andou >= LIMIAR;
      if (agora !== vale.get()) {
        vale.set(agora);
        if (agora) scheduleOnRN(tocar);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (vale.get() && !e.canceled) scheduleOnRN(aoSoltar);
    },
    onFinalize: () => {
      'worklet';
      // Um toque, ou a rolagem da conversa: nada saiu do lugar.
      if (!andando.get()) return;
      andando.set(false);
      vale.set(false);
      x.set(
        withTiming(0, { duration: volta }, (acabou) => {
          'worklet';
          if (acabou) scheduleOnRN(setComSeta, false);
        }),
      );
    },
  });
  const bolha = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <GestureDetector gesture={gesto}>
      <Animated.View ref={ref} style={[style, bolha]}>
        {comSeta ? <Seta x={x} minha={minha} /> : null}
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

/** Fica onde a mensagem estava, atrás dela: desfaz o quanto ela andou. */
function Seta({ x, minha }: { x: SharedValue<number>; minha: boolean }) {
  const seta = useAnimatedStyle(() => {
    const quanto = Math.min(1, Math.abs(x.get()) / LIMIAR);
    return { opacity: quanto, transform: [{ translateX: -x.get() }, { scale: 0.6 + 0.4 * quanto }] };
  });
  return (
    <Animated.View style={[estilos.seta, minha ? { right: 0 } : { left: 0 }, seta]} pointerEvents="none" aria-hidden>
      <Icone nome="responder" tamanho={18} />
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  seta: {
    position: 'absolute',
    top: '50%',
    marginTop: -17,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada3,
  },
});
