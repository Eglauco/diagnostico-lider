import { Image } from 'expo-image';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { Titulo } from '@/dominio/catalogo';
import { focoDa, fonteDaImagem } from '@/dominio/imagens';

import { cor } from '../tema';

/** Quanto se vê de uma capa antes de a luz chegar nela. */
const APAGADA = 0.26;
/** Quantas capas a luz alcança ao mesmo tempo. */
const DE_UMA_VEZ = 3;

/**
 * A luz que passa pelas capas, uma depois da outra: de 0 (todas apagadas) até o fim. É a assinatura do plano pago. Quem pediu menos
 * movimento já as vê acesas.
 */
function useLuzNasCapas(quantas: number, { acesas = true, atraso = 0, porCapa = 90 } = {}): SharedValue<number> {
  const parado = useReducedMotion();
  const fim = quantas + DE_UMA_VEZ;
  const luz = useSharedValue(parado && acesas ? fim : 0);
  useEffect(() => {
    if (!acesas) return;
    luz.value = parado
      ? fim
      : withDelay(atraso, withTiming(fim, { duration: fim * porCapa, easing: Easing.out(Easing.quad) }));
  }, [acesas, parado, fim, atraso, porCapa, luz]);
  return luz;
}

/** Uma capa que se acende quando a luz chega nela. */
function Acende({
  luz,
  ordem,
  style,
  children,
}: {
  luz: SharedValue<number>;
  ordem: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const estilo = useAnimatedStyle(() => ({
    opacity: interpolate(luz.value, [ordem, ordem + DE_UMA_VEZ], [APAGADA, 1], 'clamp'),
  }));
  return <Animated.View style={[style, estilo]}>{children}</Animated.View>;
}

const PROPORCAO = 16 / 9;
const VAO = 8;

/** O mural inclinado de capas, atrás do convite do Início e de "Tudo aberto". É cenário: os nomes estão em outro lugar. */
export function MuralDeCapas({
  titulos,
  largura,
  altura,
  acesas,
  atraso,
}: {
  titulos: Titulo[];
  largura: number;
  altura: number;
  acesas?: boolean;
  atraso?: number;
}) {
  const porLinha = largura >= 700 ? 5 : 3;
  // Inclinado, o mural precisa sobrar dos lados e embaixo para não deixar canto vazio.
  const larguraDoMural = largura * 1.24;
  const daCapa = Math.round((larguraDoMural - (porLinha - 1) * VAO) / porLinha);
  const linhas = Math.ceil((altura * 1.3) / (daCapa / PROPORCAO + VAO));
  const luz = useLuzNasCapas(linhas + porLinha, { acesas, atraso, porCapa: 120 });
  if (!titulos.length) return null;
  return (
    <View style={[estilos.mural, { width: largura, height: altura }]} aria-hidden pointerEvents="none">
      <View style={[estilos.inclinado, { width: larguraDoMural, left: (largura - larguraDoMural) / 2 }]}>
        {Array.from({ length: linhas }, (_, l) => (
          <View key={l} style={[estilos.linha, { marginLeft: l % 2 ? -daCapa * 0.34 : 0 }]}>
            {Array.from({ length: porLinha + (l % 2) }, (_, c) => {
              const t = titulos[(l * (porLinha + 1) + c) % titulos.length];
              const fonte = fonteDaImagem(t.foto, daCapa, PROPORCAO);
              return (
                <Acende key={c} luz={luz} ordem={l + c} style={[estilos.capa, { width: daCapa }]}>
                  {fonte ? (
                    <Image
                      source={fonte}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      contentPosition={focoDa(t.foto)}
                      recyclingKey={t.id}
                      accessible={false}
                    />
                  ) : null}
                </Acende>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  mural: { overflow: 'hidden', backgroundColor: cor.camada },
  inclinado: { position: 'absolute', top: -34, gap: VAO, transform: [{ rotate: '-7deg' }] },
  linha: { flexDirection: 'row', gap: VAO },
  capa: { aspectRatio: PROPORCAO, borderRadius: 6, overflow: 'hidden', backgroundColor: cor.camada2 },
});
