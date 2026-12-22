import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BotaoDeIcone, Texto } from './base';
import { Marca } from './marca';
import { cor, esp, MARGEM } from './tema';

/**
 * A moldura das telas de fora (entrar, criar conta, esqueci a senha): a marca em cima, o título, o formulário que
 * sobe com o teclado e o voltar quando há para onde voltar. Largura máxima de leitura no tablet.
 */
export function TelaDeFormulario({
  titulo,
  texto,
  voltar,
  children,
  rodape,
}: {
  titulo: string;
  texto?: string;
  voltar?: boolean;
  children: ReactNode;
  rodape?: ReactNode;
}) {
  const margens = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[
          estilos.conteudo,
          { paddingTop: margens.top + esp.xs, paddingBottom: margens.bottom + esp.lg },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={estilos.topo}>
          {voltar ? (
            <BotaoDeIcone
              icone="voltar"
              rotulo="Voltar"
              aoTocar={() => (router.canGoBack() ? router.back() : router.replace('/entrar'))}
            />
          ) : (
            <View style={{ width: 48 }} />
          )}
          <Marca tamanho={34} />
          <View style={{ width: 48 }} />
        </View>
        <View style={estilos.miolo}>
          <View style={{ gap: esp.xs }}>
            <Texto variante="titulo" accessibilityRole="header">
              {titulo}
            </Texto>
            {texto ? <Texto>{texto}</Texto> : null}
          </View>
          {children}
        </View>
        {rodape ? <View style={estilos.rodape}>{rodape}</View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { flexGrow: 1, paddingHorizontal: MARGEM, gap: esp.xl },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 },
  miolo: { gap: esp.lg, width: '100%', maxWidth: 480, alignSelf: 'center' },
  rodape: { marginTop: 'auto', alignItems: 'center', gap: esp.xs, width: '100%', maxWidth: 480, alignSelf: 'center' },
});
