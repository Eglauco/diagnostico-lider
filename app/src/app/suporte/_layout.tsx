import { router, Stack, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { lerInicio, useSuporte } from '@/api/suporte';
import { COLUNA_DA_LISTA, useDuasColunas } from '@/ui/mensagens/larga';
import { ColunaDoSuporte } from '@/ui/suporte/atendimentos';
import { cor } from '@/ui/tema';

/**
 * O Suporte. No celular e no tablet em pé, uma tela por vez. No tablet deitado, os atendimentos ficam à esquerda e o que está
 * aberto, à direita: trocar de um para o outro não sai do lugar, e o voltar da lista sai do Suporte.
 */
export default function AreaDoSuporte() {
  const duas = useDuasColunas();
  const navegacao = useNavigation();
  // Quem chega por um aviso do celular abre direto a conversa: os assuntos, o horário, a equipe e o recado vêm da tela inicial.
  const semInicio = useSuporte((s) => !s.inicio);
  useEffect(() => {
    if (semInicio) void lerInicio();
  }, [semInicio]);

  function sair() {
    if (navegacao.canGoBack()) navegacao.goBack();
    else router.replace('/');
  }

  return (
    <View style={estilos.tela}>
      {duas ? (
        <View style={estilos.coluna}>
          <ColunaDoSuporte aoVoltar={sair} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: cor.fundo },
            animation: duas ? 'none' : 'default',
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="atendimentos" />
          <Stack.Screen name="[id]" options={{ fullScreenGestureEnabled: false }} />
        </Stack>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, flexDirection: 'row', backgroundColor: cor.fundo },
  coluna: { width: COLUNA_DA_LISTA, borderRightWidth: 1, borderRightColor: 'rgba(237, 242, 239, 0.14)' },
});
