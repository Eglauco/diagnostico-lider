import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BotaoDeIcone, Texto } from './base';
import { cor, esp, MARGEM } from './tema';

/** O lugar de uma tela que ainda está sendo construída (só durante o desenvolvimento). */
export function Provisoria({ titulo }: { titulo: string }) {
  const margens = useSafeAreaInsets();
  return (
    <View
      style={{ flex: 1, backgroundColor: cor.fundo, paddingTop: margens.top, paddingHorizontal: MARGEM, gap: esp.md }}
    >
      {router.canGoBack() ? <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={() => router.back()} /> : null}
      <Texto variante="titulo">{titulo}</Texto>
    </View>
  );
}
