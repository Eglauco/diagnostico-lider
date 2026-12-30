import { Image } from 'expo-image';
import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import type { Titulo } from '@/dominio/catalogo';
import { focoDa, fonteDaImagem } from '@/dominio/imagens';

import { cor } from '../tema';

/** Entre uma diagonal e a próxima, na onda de luz; quando a primeira se acende; quanto cada capa leva; e a cena inteira (ms). */
const PASSO = 95;
const COMECO = 420;
const DA_CAPA = 900;
const DO_CONTORNO = 1100;
const CENA = 2600;
const PROPORCAO = 16 / 9;
const APAGADA = 0.12;
const ACESA = 0.95;

/**
 * O catálogo inteiro numa parede em perspectiva, atrás da chamada da tela do plano. Ela começa como está hoje, escura, com só os gratuitos
 * acesos; a câmera chega, a luz corre a parede em diagonal e tudo se acende. É cenário: os nomes, os números e o que o plano abre ficam no
 * texto. Quem pediu menos movimento a vê parada e acesa. A do site: portal/planos/parede-de-luz.ts.
 */
export function ParedeDeLuz({ titulos, largura, altura }: { titulos: Titulo[]; largura: number; altura: number }) {
  const parado = useReducedMotion();
  const tempo = useSharedValue(parado ? CENA : 0);
  const chegada = useSharedValue(parado ? 1 : 0);
  useEffect(() => {
    if (parado) return;
    tempo.value = withTiming(CENA, { duration: CENA, easing: Easing.linear });
    chegada.value = withTiming(1, { duration: CENA, easing: Easing.bezier(0.16, 1, 0.3, 1) });
  }, [parado, tempo, chegada]);

  const celular = largura < 600;
  const largo = largura >= 1000;
  const colunas = celular ? 4 : largo ? 6 : 5;
  const linhas = celular ? 6 : 5;
  const vao = celular ? 9 : 16;
  const doPlano = largura * (celular ? 1.9 : largo ? 1.36 : 1.55);
  const daCapa = (doPlano - (colunas - 1) * vao) / colunas;
  const alto = (daCapa / PROPORCAO + vao) * linhas - vao;
  const capas = useMemo(
    () =>
      titulos.length
        ? Array.from({ length: linhas }, (_, l) =>
            Array.from({ length: colunas }, (_, c) => ({
              titulo: titulos[(l * colunas + c) % titulos.length],
              // A luz sai de baixo, à esquerda.
              vez: COMECO + (linhas - 1 - l + c) * PASSO,
            })),
          )
        : [],
    [titulos, linhas, colunas],
  );

  // Duas vistas, uma dentro da outra: a de fora deita a parede para longe, e a de dentro a gira. Juntas numa só, o Android erra a conta.
  const deitada = useAnimatedStyle(() => ({
    transform: [
      { perspective: 1100 },
      { translateY: interpolate(chegada.value, [0, 1], [alto * 0.12, 0]) },
      { rotateX: `${interpolate(chegada.value, [0, 1], [50, 32])}deg` },
    ],
  }));
  const girada = useAnimatedStyle(() => ({
    transform: [
      { rotateZ: `${interpolate(chegada.value, [0, 1], [-21, -13])}deg` },
      { scale: interpolate(chegada.value, [0, 1], [1.16, 1]) },
    ],
  }));
  const feixe = useAnimatedStyle(() => ({
    opacity: interpolate(tempo.value, [260, 980, 2360], [0, 1, 0.85], 'clamp'),
    transform: [
      { translateX: interpolate(tempo.value, [260, 2360], [-largura * 0.6, largura * 0.26], 'clamp') },
      { translateY: -altura * 0.12 },
    ],
  }));
  return (
    <View style={[estilos.parede, { width: largura, height: altura }]} aria-hidden pointerEvents="none">
      <Animated.View
        style={[
          { width: doPlano, height: alto, marginLeft: (largura - doPlano) / 2, marginTop: altura * 0.44 - alto / 2 },
          deitada,
        ]}
      >
        <Animated.View style={[{ gap: vao }, girada]}>
          {capas.map((linha, l) => (
            <View key={l} style={{ flexDirection: 'row', gap: vao }}>
              {linha.map((x, c) => (
                <Capa key={c} titulo={x.titulo} vez={x.vez} tempo={tempo} largura={daCapa} />
              ))}
            </View>
          ))}
        </Animated.View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, feixe]}>
        <Svg width={largura} height={altura}>
          <Defs>
            <RadialGradient id="feixe-da-parede" cx="50%" cy="50%" rx="46%" ry="50%">
              <Stop offset="0" stopColor="#FFBE6E" stopOpacity={0.4} />
              <Stop offset="1" stopColor={cor.plano} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={largura} height={altura} fill="url(#feixe-da-parede)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

function Capa({
  titulo: t,
  vez,
  tempo,
  largura,
}: {
  titulo: Titulo;
  vez: number;
  tempo: SharedValue<number>;
  largura: number;
}) {
  const livre = !t.bloqueado;
  const luz = useAnimatedStyle(() => ({
    opacity: livre ? ACESA : interpolate(tempo.value, [vez, vez + DA_CAPA], [APAGADA, ACESA], 'clamp'),
  }));
  const contorno = useAnimatedStyle(() => ({
    opacity: interpolate(tempo.value, [vez, vez + DO_CONTORNO * 0.38, vez + DO_CONTORNO], [0, 1, 0], 'clamp'),
  }));
  const fonte = fonteDaImagem(t.foto, largura, PROPORCAO);
  return (
    <View style={[estilos.capa, { width: largura }]}>
      <Animated.View style={[StyleSheet.absoluteFill, luz]}>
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
      </Animated.View>
      {/* O contorno dourado de cada capa quando a luz chega nela. */}
      <Animated.View style={[StyleSheet.absoluteFill, estilos.contorno, contorno]} />
    </View>
  );
}

const estilos = StyleSheet.create({
  parede: { overflow: 'hidden' },
  capa: { aspectRatio: PROPORCAO, borderRadius: 9, overflow: 'hidden', backgroundColor: '#16241F' },
  contorno: {
    borderRadius: 9,
    borderWidth: 2,
    borderColor: cor.planoClaro,
    backgroundColor: 'rgba(255, 190, 110, 0.22)',
  },
});
