import { useEffect, useRef, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import type { ParteDoMentor } from '@/dominio/mentores';

import { BotaoDeIcone, tocar, Toque } from './base';
import { voltar } from './cabecalho';
import { useMedidas } from './medidas';
import { cor, esp, fonte, raio } from './tema';

export interface ItemDoIndice {
  id: ParteDoMentor;
  nome: string;
}

/** A altura do índice: a página desce até a parte deixando este espaço para ele. */
export const ALTURA_DO_INDICE = 60;
const LARGURA_DO_VOLTAR = 44;

/**
 * O índice da página do mentor (Conteúdos, Dúvidas, Comunidade, Sobre), fixo no alto enquanto a pessoa rola. Não são
 * abas: está tudo na mesma página, e o toque só desce até a parte. Ao chegar ao alto ele ganha o voltar, que até ali
 * estava sobre a foto.
 */
export function IndiceDoMentor({
  largura,
  partes,
  atual,
  preso,
  aoIr,
}: {
  /** A da coluna da página (a barra vai de ponta a ponta). */
  largura: number;
  partes: ItemDoIndice[];
  atual: ParteDoMentor | null;
  preso: boolean;
  aoIr: (id: ParteDoMentor) => void;
}) {
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const lugares = useRef<Partial<Record<ParteDoMentor, number>>>({});
  const { largura: larguraDaTela } = useMedidas();
  // Com o tablet deitado sobra lugar fora da coluna: o voltar fica no canto da tela, onde estava sobre a foto.
  const noCanto = (larguraDaTela - largura) / 2 >= LARGURA_DO_VOLTAR + esp.xs;
  const espaco = useAnimatedStyle(
    () => ({
      width: withTiming(preso || noCanto ? LARGURA_DO_VOLTAR : 0, { duration: 180 }),
      opacity: withTiming(preso ? 1 : 0, { duration: 180 }),
    }),
    [preso, noCanto],
  );
  const oVoltar = (
    <Animated.View
      style={[estilos.voltar, noCanto && estilos.noCanto, espaco]}
      aria-hidden={!preso}
      pointerEvents={preso ? 'auto' : 'none'}
    >
      <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltar} />
    </Animated.View>
  );

  // Com a letra grande do aparelho (ou numa tela estreita) os nomes não cabem todos: o marcado vem para a vista.
  useEffect(() => {
    if (atual) lista.current?.scrollTo({ x: Math.max(0, (lugares.current[atual] ?? 0) - 48), animated: true });
  }, [atual]);

  return (
    <View style={estilos.barra} accessibilityLabel="Partes desta página">
      {noCanto ? oVoltar : null}
      <View style={[estilos.linha, { width: largura }]}>
        {noCanto ? null : oVoltar}
        <ScrollView
          ref={lista}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={estilos.lista}
        >
          {partes.map((p) => {
            const ativa = p.id === atual;
            return (
              <Toque
                key={p.id}
                accessibilityRole="button"
                accessibilityState={{ selected: ativa }}
                accessibilityHint="Desce até esta parte da página"
                hitSlop={{ top: 4, bottom: 4 }}
                onLayout={(e) => {
                  lugares.current[p.id] = e.nativeEvent.layout.x;
                }}
                onPress={() => {
                  tocar();
                  aoIr(p.id);
                }}
                style={[estilos.item, ativa && estilos.ativo]}
              >
                <Text style={[estilos.nome, ativa && { color: cor.fundo }]}>{p.nome}</Text>
              </Toque>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  barra: {
    alignItems: 'center',
    height: ALTURA_DO_INDICE,
    backgroundColor: cor.fundo,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: cor.linhaForte,
  },
  voltar: { overflow: 'hidden' },
  noCanto: { position: 'absolute', left: esp.xs, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1 },
  lista: { alignItems: 'center', paddingHorizontal: esp.xs, flexGrow: 1 },
  item: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: esp.sm,
    borderRadius: raio.pilula,
  },
  ativo: { backgroundColor: cor.texto },
  nome: { fontFamily: fonte.textoForte, fontSize: 14.5, lineHeight: 20, color: cor.texto2 },
});
