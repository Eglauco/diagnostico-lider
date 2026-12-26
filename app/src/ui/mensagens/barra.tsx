import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BotaoDeIcone } from '@/ui/base';
import { cor, esp, fonte } from '@/ui/tema';

import { voltarParaAsMensagens } from './na-frente';

/** O alto das telas de dentro das mensagens: o voltar (que, aberto por um aviso, leva à lista) e o título. */
export function BarraDasMensagens({ titulo, acao }: { titulo: string; acao?: ReactNode }) {
  const margens = useSafeAreaInsets();
  return (
    <View style={[estilos.barra, { paddingTop: margens.top, minHeight: margens.top + 56 }]}>
      <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltarParaAsMensagens} />
      <Text style={estilos.titulo} accessibilityRole="header" numberOfLines={1}>
        {titulo}
      </Text>
      {acao}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: esp.xxs, backgroundColor: cor.fundo },
  titulo: { flex: 1, marginLeft: esp.xxs, fontFamily: fonte.titulo, fontSize: 19, lineHeight: 24, color: cor.texto },
});
