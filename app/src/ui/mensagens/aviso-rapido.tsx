import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { falhaDe } from '@/api/perguntas';
import { Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { cor, fonte } from '@/ui/tema';

export interface Aviso {
  texto: string;
  erro?: boolean;
  acao?: { rotulo: string; aoTocar: () => void };
}

const FICA_POR = 4_000;
/** Com um botão, a pessoa precisa de tempo para ler e decidir. */
const COM_ACAO = 7_000;

/** Quanto tempo o recado fica na tela. */
export const tempoNaTela = (aviso: Aviso) => (aviso.acao ? COM_ACAO : FICA_POR);

const NAO_DEU = 'Não deu agora. Confira a internet e tente de novo.';

/** Um recado curto por cima da tela ("Copiado", "Conversa arquivada. Desfazer"), que some sozinho. */
export function useAvisoRapido() {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(relogio.current), []);

  function avisar(novo: Aviso | null) {
    clearTimeout(relogio.current);
    setAviso(novo);
    if (novo) relogio.current = setTimeout(() => setAviso(null), tempoNaTela(novo));
  }
  /** Para o catch de uma ação: diz o que o servidor respondeu e, se houver, o que dá para fazer. */
  const falhou = (e: unknown, acao?: Aviso['acao']) => avisar({ texto: falhaDe(e, NAO_DEU), erro: true, acao });
  return { aviso, avisar, falhou };
}

export function AvisoRapido({ aviso, aoFechar }: { aviso: Aviso | null; aoFechar: () => void }) {
  const parado = useReducedMotion();
  if (!aviso) return null;
  return (
    <Animated.View
      key={aviso.texto}
      entering={parado ? undefined : FadeInDown.duration(180)}
      exiting={parado ? undefined : FadeOut.duration(140)}
      style={estilos.aviso}
      role={aviso.erro ? 'alert' : 'status'}
      accessibilityLiveRegion="polite"
    >
      <View style={estilos.recado}>
        {aviso.erro ? (
          <View style={estilos.icone}>
            <Icone nome="alerta" tamanho={18} cor={cor.erro} />
          </View>
        ) : null}
        <Text style={estilos.texto}>{aviso.texto}</Text>
      </View>
      {aviso.acao ? (
        <Toque
          accessibilityRole="button"
          onPress={() => {
            aoFechar();
            aviso.acao?.aoTocar();
          }}
          style={estilos.acao}
        >
          <Text style={estilos.rotulo}>{aviso.acao.rotulo}</Text>
        </Toque>
      ) : null}
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  // Uma frase longa fica com a linha toda, e o botão desce para a de baixo, à direita.
  aviso: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignSelf: 'center',
    minHeight: 48,
    maxWidth: 480,
    marginHorizontal: 12,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: 24,
    backgroundColor: cor.camada3,
  },
  recado: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 8, paddingRight: 8 },
  icone: { flexShrink: 0 },
  texto: {
    flexShrink: 1,
    paddingVertical: 10,
    fontFamily: fonte.textoForte,
    fontSize: 14,
    lineHeight: 19,
    color: cor.texto,
  },
  acao: { minHeight: 48, justifyContent: 'center', marginLeft: 'auto', paddingHorizontal: 10 },
  rotulo: { fontFamily: fonte.textoNegrito, fontSize: 14, lineHeight: 19, color: cor.destaque },
});
