import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BotaoDeIcone, useLetraGrande } from './base';
import { TELA_ESTREITA } from './medidas';
import { cor, esp, fonte } from './tema';

/** Volta para a tela de antes; aberta direto (por um link ou um aviso), vai para o Início. */
export function voltar() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** O topo das páginas de dentro: o voltar, o título e, se houver, uma ação à direita. */
export function Cabecalho({ titulo, acao, semVoltar }: { titulo: string; acao?: ReactNode; semVoltar?: boolean }) {
  const margens = useSafeAreaInsets();
  const letraGrande = useLetraGrande();
  return (
    <View style={[estilos.barra, { paddingTop: margens.top }]}>
      {semVoltar ? (
        <View style={{ width: esp.sm }} />
      ) : (
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltar} />
      )}
      <Text
        style={estilos.titulo}
        numberOfLines={letraGrande ? 2 : 1}
        maxFontSizeMultiplier={1.5}
        accessibilityRole="header"
      >
        {titulo}
      </Text>
      {acao ?? <View style={{ width: 48 }} />}
    </View>
  );
}

/**
 * O título de uma aba, na mesma linha dos botões dela. Já é grande: não cresce com a letra do aparelho e, numa tela estreita, encolhe
 * para a palavra não quebrar no meio.
 */
export function TituloDaAba({ children }: { children: string }) {
  const { width } = useWindowDimensions();
  return (
    <Text
      style={[estilos.tituloDaAba, width < TELA_ESTREITA && { fontSize: 17 }]}
      numberOfLines={1}
      allowFontScaling={false}
      accessibilityRole="header"
    >
      {children}
    </Text>
  );
}

const estilos = StyleSheet.create({
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: esp.xxs,
    minHeight: 56,
    backgroundColor: cor.fundo,
  },
  titulo: { flex: 1, fontFamily: fonte.titulo, fontSize: 19, color: cor.texto, marginLeft: esp.xxs },
  tituloDaAba: { flex: 1, fontFamily: fonte.titulo, fontSize: 22, color: cor.texto },
});
