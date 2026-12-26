import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { fonteDaImagem } from '@/dominio/imagens';
import type { Fala } from '@/dominio/suporte';
import { BotaoDeIcone } from '@/ui/base';
import { POSICOES } from '@/ui/folha';

const MAIOR = 6;
/** O toque duplo aproxima pelo menos até aqui: o texto de um print fica legível. */
const DE_PERTO = 2.5;
/** Puxar a imagem inteira para cima ou para baixo, até aqui ou depressa, fecha. */
const PUXAR = 110;
const DEPRESSA = 900;

export type ImagemDaFala = NonNullable<Fala['imagem']>;

/** De onde vem a imagem: do aparelho, enquanto sai, ou do servidor (que só a mostra a quem é da conversa). */
const fonteDaFala = (i: ImagemDaFala, largura: number) => (i.uri ? { uri: i.uri } : fonteDaImagem(i.url, largura));

/** Até onde a imagem anda sem deixar tela vazia de um lado enquanto ainda há imagem do outro. */
function caber(valor: number, lado: number, tela: number, escala: number): number {
  'worklet';
  const sobra = Math.max(0, (lado * escala - tela) / 2);
  return Math.min(sobra, Math.max(-sobra, valor));
}

/** A imagem da conversa na tela inteira: dá para aproximar com dois dedos ou com dois toques, e puxar para fechar. */
export function ImagemGrande({ imagem, aoFechar }: { imagem: ImagemDaFala | null; aoFechar: () => void }) {
  // Enquanto a janela sai, a imagem de antes continua nela.
  const [ultima, setUltima] = useState(imagem);
  if (imagem && imagem !== ultima) setUltima(imagem);
  return (
    <Modal
      visible={!!imagem}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={POSICOES}
      onRequestClose={aoFechar}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        {ultima ? <DePerto key={ultima.url ?? ultima.uri} imagem={ultima} aoFechar={aoFechar} /> : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

function DePerto({ imagem, aoFechar }: { imagem: ImagemDaFala; aoFechar: () => void }) {
  const margens = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // O tamanho da imagem inteira na tela.
  const cabe = Math.min(width / Math.max(1, imagem.largura), height / Math.max(1, imagem.altura));
  const largura = imagem.largura * cabe;
  const altura = imagem.altura * cabe;
  // Um print em pé, com o aparelho deitado, aproxima até ocupar a largura.
  const dePerto = Math.min(MAIOR, Math.max(DE_PERTO, width / Math.max(1, largura)));
  const escala = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const puxada = useSharedValue(0);
  /** Como estava quando o gesto começou, e o ponto entre os dedos, a partir do meio da tela. */
  const antes = useSharedValue({ escala: 1, x: 0, y: 0, focoX: 0, focoY: 0 });

  // Ao girar, volta a aparecer inteira: o lugar de antes não vale para a tela nova.
  useEffect(() => {
    escala.set(1);
    x.set(0);
    y.set(0);
    puxada.set(0);
  }, [width, height, escala, x, y, puxada]);

  const pinca = usePinchGesture({
    onActivate: (e) => {
      'worklet';
      puxada.set(0);
      antes.set({
        escala: escala.get(),
        x: x.get(),
        y: y.get(),
        focoX: e.focalX - width / 2,
        focoY: e.focalY - height / 2,
      });
    },
    onUpdate: (e) => {
      'worklet';
      const a = antes.get();
      const nova = Math.min(MAIOR, Math.max(1, a.escala * e.scale));
      const vezes = nova / a.escala;
      // O que estava entre os dedos continua entre eles.
      escala.set(nova);
      x.set(caber(e.focalX - width / 2 - (a.focoX - a.x) * vezes, largura, width, nova));
      y.set(caber(e.focalY - height / 2 - (a.focoY - a.y) * vezes, altura, height, nova));
    },
  });
  const arrasto = usePanGesture({
    maxPointers: 1,
    onActivate: () => {
      'worklet';
      antes.set({ escala: escala.get(), x: x.get(), y: y.get(), focoX: 0, focoY: 0 });
    },
    onUpdate: (e) => {
      'worklet';
      const { escala: agora, x: deX, y: deY } = antes.get();
      if (agora > 1.05) {
        x.set(caber(deX + e.translationX, largura, width, agora));
        y.set(caber(deY + e.translationY, altura, height, agora));
      } else puxada.set(e.translationY);
    },
    onDeactivate: (e) => {
      'worklet';
      if (antes.get().escala > 1.05) return;
      const longe = Math.abs(e.translationY) > PUXAR || Math.abs(e.velocityY) > DEPRESSA;
      if (longe && !e.canceled) scheduleOnRN(aoFechar);
      else puxada.set(withTiming(0));
    },
  });
  const doisToques = useTapGesture({
    numberOfTaps: 2,
    onActivate: (e) => {
      'worklet';
      const nova = escala.get() > 1.05 ? 1 : dePerto;
      escala.set(withTiming(nova));
      x.set(withTiming(caber((width / 2 - e.x) * (nova - 1), largura, width, nova)));
      y.set(withTiming(caber((height / 2 - e.y) * (nova - 1), altura, height, nova)));
    },
  });
  const gestos = useSimultaneousGestures(pinca, arrasto, doisToques);
  const naTela = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() + puxada.get() }, { scale: escala.get() }],
  }));
  const fundo = useAnimatedStyle(() => ({ opacity: 1 - Math.min(0.7, Math.abs(puxada.get()) / 400) }));

  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, estilos.fundo, fundo]} />
      <GestureDetector gesture={gestos}>
        <View style={StyleSheet.absoluteFill} collapsable={false}>
          <Animated.View style={[StyleSheet.absoluteFill, naTela]}>
            <Image
              source={fonteDaFala(imagem, width)}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              // Com todos os pontos, para o texto continuar nítido de perto.
              allowDownscaling={false}
              accessibilityLabel="Imagem da conversa"
            />
          </Animated.View>
        </View>
      </GestureDetector>
      <View style={[estilos.barra, { top: margens.top + 4, right: margens.right + 8 }]}>
        <BotaoDeIcone icone="fechar" rotulo="Fechar a imagem" aoTocar={aoFechar} fundo="rgba(0, 0, 0, 0.6)" />
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  fundo: { backgroundColor: '#000' },
  barra: { position: 'absolute' },
});
