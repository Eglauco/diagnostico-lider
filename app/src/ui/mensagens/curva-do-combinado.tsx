import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { alturaNaCurva } from '@/ui/marca';
import { cor } from '@/ui/tema';

/** Só a subida da curva da carreira: do dia em que combinaram ao dia combinado. */
const DE = 0.02;
const ATE = 0.62;
const PASSOS = 48;
const TRILHA = 'rgba(237, 242, 239, 0.26)';

interface Ponto {
  x: number;
  y: number;
}

function pontoEm(u: number, largura: number, altura: number): Ponto {
  const subiu = (alturaNaCurva(DE + (ATE - DE) * u) - alturaNaCurva(DE)) / (alturaNaCurva(ATE) - alturaNaCurva(DE));
  return { x: 7 + u * (largura - 14), y: altura - 8 - subiu * (altura - 16) };
}

function trilha(ate: number, largura: number, altura: number): { d: string; comprimento: number } {
  const pontos = Array.from({ length: PASSOS + 1 }, (_, i) => pontoEm((ate * i) / PASSOS, largura, altura));
  return {
    d: pontos.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '),
    comprimento: pontos.reduce(
      (soma, p, i) => (i ? soma + Math.hypot(p.x - pontos[i - 1].x, p.y - pontos[i - 1].y) : 0),
      0,
    ),
  };
}

const Traco = Animated.createAnimatedComponent(Path);
const Bolinha = Animated.createAnimatedComponent(Circle);

const DESENHA_EM = 700;

/**
 * A subida da curva da carreira, do dia em que combinaram ao dia combinado: a parte já andada em brasa e o resto
 * pontilhado. desenhar: ela se desenha ao aparecer (menos com o movimento reduzido).
 */
export function CurvaDoCombinado({
  largura,
  altura,
  onde,
  desenhar,
}: {
  largura: number;
  altura: number;
  /** De 0 (o dia em que combinaram) a 1 (chegou o dia, ou a pessoa fez). */
  onde: number;
  desenhar?: boolean;
}) {
  const parado = useReducedMotion() || !desenhar;
  const andou = useSharedValue(parado ? 1 : 0);
  const chegou = useSharedValue(parado ? 1 : 0);
  useEffect(() => {
    if (parado) return;
    andou.set(withTiming(1, { duration: DESENHA_EM, easing: Easing.inOut(Easing.cubic) }));
    chegou.set(withDelay(DESENHA_EM - 120, withTiming(1, { duration: 180 })));
  }, [parado, andou, chegou]);

  const completa = onde >= 1;
  const toda = trilha(1, largura, altura);
  const feita = trilha(onde, largura, altura);
  const fim = pontoEm(1, largura, altura);
  const aqui = pontoEm(onde, largura, altura);
  const comprimento = Math.ceil(feita.comprimento) + 4;

  const traco = useAnimatedProps(() => ({ strokeDashoffset: comprimento * (1 - andou.get()) }));
  const bolinha = useAnimatedProps(() => ({ opacity: chegou.get() }));

  return (
    <View aria-hidden pointerEvents="none">
      <Svg width={largura} height={altura}>
        {completa ? null : (
          <Path d={toda.d} stroke={TRILHA} strokeWidth={3} strokeLinecap="round" strokeDasharray={[1, 7]} fill="none" />
        )}
        {onde > 0.01 ? (
          <Traco
            d={feita.d}
            stroke={cor.brasa}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={[comprimento, comprimento]}
            fill="none"
            animatedProps={traco}
          />
        ) : null}
        {completa ? null : <Circle cx={fim.x} cy={fim.y} r={5} stroke={TRILHA} strokeWidth={2.5} fill="none" />}
        <Bolinha cx={aqui.x} cy={aqui.y} r={completa ? 5 : 6.5} fill={cor.brasa} animatedProps={bolinha} />
      </Svg>
    </View>
  );
}
