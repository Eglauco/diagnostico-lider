import { router, Stack, useNavigation } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useAjustesDasMensagens } from '@/api/mensagens';
import { ForaDoAr } from '@/ui/mensagens/fora-do-ar';
import { useMensagensNoAr } from '@/ui/mensagens/icone';
import { COLUNA_DA_LISTA, useDuasColunas } from '@/ui/mensagens/larga';
import { ListaDeMensagens } from '@/ui/mensagens/lista';
import { cor } from '@/ui/tema';

/** Por baixo da conversa que um link ou uma notificação abre fica a lista: é para ela que o voltar leva. */
export const unstable_settings = { anchor: 'index' };

/** Uma tarefa por cima da conversa: no iPhone, uma folha; no Android, a tela inteira que sobe. */
const FOLHA = { presentation: 'modal' } as const;

/**
 * As mensagens. No celular e no tablet em pé, uma tela por vez. No tablet deitado, as conversas ficam à esquerda e o que
 * está aberto, à direita: trocar de conversa não sai do lugar, e o voltar da lista sai das mensagens.
 */
export default function AreaDasMensagens() {
  return useMensagensNoAr() ? <Area /> : <ForaDoAr />;
}

function Area() {
  const duas = useDuasColunas();
  const { data: ajustes } = useAjustesDasMensagens();
  const navegacao = useNavigation();
  // A primeira vez ocupa a tela toda, em qualquer tamanho.
  const lado = duas && ajustes?.ligadas !== null;

  function sair() {
    if (navegacao.canGoBack()) navegacao.goBack();
    else router.replace('/');
  }

  return (
    <View style={estilos.tela}>
      {lado ? (
        <View style={estilos.coluna}>
          <ListaDeMensagens naColuna aoVoltar={sair} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: cor.fundo },
            animation: lado ? 'none' : 'default',
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="[codigo]" options={{ fullScreenGestureEnabled: false }} />
          <Stack.Screen name="pedidos" />
          <Stack.Screen name="arquivadas" />
          <Stack.Screen name="nova" />
          <Stack.Screen name="ajustes" />
          <Stack.Screen name="cuidados" />
          <Stack.Screen name="denunciar" />
          <Stack.Screen name="combinado" options={FOLHA} />
          <Stack.Screen name="como-foi" options={FOLHA} />
          <Stack.Screen name="olhares" options={FOLHA} />
          <Stack.Screen name="responder-olhares" options={FOLHA} />
          <Stack.Screen name="aula" options={FOLHA} />
        </Stack>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, flexDirection: 'row', backgroundColor: cor.fundo },
  coluna: { width: COLUNA_DA_LISTA, borderRightWidth: 1, borderRightColor: 'rgba(237, 242, 239, 0.14)' },
});
