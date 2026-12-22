import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';

import { SITE } from '@/api/cliente';
import type { Titulo } from '@/dominio/catalogo';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';

import { BarraDeProgresso, BotaoDeIcone, Toque } from './base';
import { Icone } from './icones';
import { cor } from './tema';
import { VideoDoVimeo, type ControleDoVideo, type EventoDoPlayer } from './video-do-vimeo';

/** A capa fica um instante parada antes de a prévia começar. */
const ESPERA = 1200;

/** O app na frente e a tela à vista: a prévia só existe assim (abrir o player ou outra página para o vídeo). */
function useAVista(): boolean {
  const focada = useIsFocused();
  const [ativo, setAtivo] = useState(true);
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (estado) => setAtivo(estado === 'active'));
    return () => assinatura.remove();
  }, []);
  return focada && ativo;
}

/**
 * O topo da página do conteúdo, como nos apps de vídeo: a capa e, logo depois, o trailer tocando sem som, com o botão
 * do som no canto e a linha fina do tempo. No fim, volta a capa, com o play do conteúdo. Quem pediu menos movimento no
 * aparelho (ou o conteúdo sem trailer) vê só a capa.
 */
export function Previa({
  titulo: t,
  largura,
  aoAssistir,
  rotuloDoPlay,
}: {
  titulo: Titulo;
  largura: number;
  /** Assistir ao conteúdo (nulo nos que ainda vão estrear). */
  aoAssistir: (() => void) | null;
  rotuloDoPlay: string;
}) {
  const aVista = useAVista();
  const menosMovimento = useReducedMotion();
  const [comecou, setComecou] = useState(false);
  const [acabou, setAcabou] = useState(false);
  const [tocando, setTocando] = useState(false);
  const [comSom, setComSom] = useState(false);
  const [fracao, setFracao] = useState(0);
  const video = useRef<ControleDoVideo>(null);
  const trailer = t.video?.vimeo ? t.video : null;
  const pode = !!trailer && !menosMovimento && !acabou && aVista;

  useEffect(() => {
    if (!pode) return;
    const relogio = setTimeout(() => setComecou(true), ESPERA);
    return () => {
      clearTimeout(relogio);
      setComecou(false);
      setTocando(false);
      setFracao(0);
    };
  }, [pode]);

  function aoEvento(e: EventoDoPlayer) {
    if (e.tipo === 'tempo' && (e.segundos ?? 0) > 0.2) {
      if (!tocando) {
        setTocando(true);
        // A pessoa já tinha ligado o som e voltou à página: o trailer recomeça com som.
        if (comSom) video.current?.enviar({ tipo: 'som', ligado: true });
      }
      if (e.duracao) setFracao((e.segundos ?? 0) / e.duracao);
    } else if (e.tipo === 'fim' || e.tipo === 'erro') {
      setAcabou(true);
    }
  }

  const capa = fonteDaImagem(t.foto, largura, 16 / 9);
  const passando = pode && comecou && tocando;
  return (
    <View style={[estilos.area, { width: largura }]}>
      {pode && comecou ? (
        <VideoDoVimeo
          ref={video}
          endereco={`${SITE}/player-do-app.html#${new URLSearchParams({
            v: trailer.vimeo!,
            ...(trailer.hash ? { h: trailer.hash } : {}),
            mudo: '1',
          })}`}
          aoEvento={aoEvento}
        />
      ) : null}
      {passando ? null : (
        <Animated.View entering={comecou || acabou ? FadeIn.duration(250) : undefined} style={StyleSheet.absoluteFill}>
          {capa ? (
            <Image
              source={capa}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              contentPosition={focoDa(t.foto)}
              transition={200}
              accessible={false}
            />
          ) : null}
        </Animated.View>
      )}
      {aoAssistir ? (
        <Toque accessibilityRole="button" accessibilityLabel={rotuloDoPlay} onPress={aoAssistir} style={estilos.centro}>
          {passando ? null : (
            <View style={estilos.play}>
              <Icone nome="play" tamanho={28} cheio />
            </View>
          )}
        </Toque>
      ) : null}
      {passando ? (
        <>
          <BotaoDeIcone
            icone={comSom ? 'comSom' : 'semSom'}
            rotulo={comSom ? 'Tirar o som do trailer' : 'Ligar o som do trailer'}
            tamanho={20}
            fundo="rgba(5, 14, 11, 0.6)"
            aoTocar={() => {
              video.current?.enviar({ tipo: 'som', ligado: !comSom });
              setComSom(!comSom);
            }}
            style={estilos.som}
          />
          <BarraDeProgresso fracao={fracao} style={estilos.tempo} />
        </>
      ) : acabou && trailer ? (
        <BotaoDeIcone
          icone="repetir"
          rotulo="Ver o trailer de novo"
          tamanho={20}
          fundo="rgba(5, 14, 11, 0.6)"
          aoTocar={() => setAcabou(false)}
          style={estilos.som}
        />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  area: { aspectRatio: 16 / 9, backgroundColor: '#000', overflow: 'hidden' },
  centro: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  play: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(5, 14, 11, 0.55)',
    borderWidth: 1.5,
    borderColor: cor.texto,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 3,
  },
  som: { position: 'absolute', right: 10, bottom: 12, minWidth: 40, minHeight: 40, width: 40, height: 40 },
  tempo: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, borderRadius: 0 },
});
