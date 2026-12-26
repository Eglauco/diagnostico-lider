import { type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { Botao } from '@/ui/base';
import { LARGURA_DO_TABLET } from '@/ui/medidas';
import { useLarguraDaConversa } from '@/ui/mensagens/larga';
import { cor, fonte } from '@/ui/tema';

const LARGO = 620;
/** O espaço entre a conversa e o cartão. */
export const ACIMA_DO_CARTAO = 18;

/** Sobra largura (o tablet e o celular deitado): o que ficava um embaixo do outro cabe lado a lado. */
export const useCartaoLargo = () => useLarguraDaConversa() >= LARGO;

/**
 * O cartão no fim da conversa: a espera, a resposta que falta e como foi o atendimento. Fica no fio, e nunca numa janela por cima:
 * a pessoa lê o que veio antes e escreve quando quiser. No tablet em pé, vai de uma margem à outra, como o resto do app.
 */
export function Cartao({ nome, children }: { nome: string; children: ReactNode }) {
  const parado = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const largura = useLarguraDaConversa();
  const tabletEmPe = width >= LARGURA_DO_TABLET && height > width;
  return (
    <Animated.View
      entering={parado ? undefined : FadeInDown.duration(320)}
      style={[
        estilos.cartao,
        { maxWidth: tabletEmPe ? '100%' : largura >= LARGO ? 620 : 480 },
        largura <= 400 && estilos.apertado,
      ]}
      accessibilityLabel={nome}
      role="region"
    >
      {children}
    </Animated.View>
  );
}

export function TituloDoCartao({ children }: { children: ReactNode }) {
  return (
    <Text style={estilos.titulo} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function TextoDoCartao({ children }: { children: ReactNode }) {
  return <Text style={estilos.texto}>{children}</Text>;
}

/** O que não deu certo, perto do botão que a pessoa tocou. */
export function FalhaDoCartao({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <Text style={estilos.falha} role="alert">
      {children}
    </Text>
  );
}

export function BotoesDoCartao({ children }: { children: ReactNode }) {
  return <View style={[estilos.botoes, useCartaoLargo() && { flexDirection: 'row' }]}>{children}</View>;
}

/** O botão do cartão: de ponta a ponta no celular; onde sobra largura, do tamanho de um botão. */
export function BotaoDoCartao(p: Omit<ComponentProps<typeof Botao>, 'cheio' | 'style'>) {
  return <Botao {...p} cheio style={useCartaoLargo() && { minWidth: 250 }} />;
}

const estilos = StyleSheet.create({
  cartao: {
    alignSelf: 'center',
    width: '100%',
    marginTop: ACIMA_DO_CARTAO,
    padding: 20,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: cor.linha,
    backgroundColor: cor.camada,
  },
  apertado: { paddingVertical: 18, paddingHorizontal: 16 },
  titulo: { fontFamily: fonte.titulo, fontSize: 20, lineHeight: 25, color: cor.texto },
  texto: { marginTop: 4, fontFamily: fonte.texto, fontSize: 15.5, lineHeight: 22.5, color: cor.texto2 },
  falha: { marginTop: 12, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  botoes: { gap: 10, marginTop: 16 },
});
