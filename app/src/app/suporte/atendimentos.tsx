import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BotaoDeIcone } from '@/ui/base';
import { voltar } from '@/ui/cabecalho';
import { useDuasColunas } from '@/ui/mensagens/larga';
import { ListaDeAtendimentos, NovoAtendimento } from '@/ui/suporte/atendimentos';
import { TelaDoSuporte } from '@/ui/suporte/tela';
import { cor, fonte } from '@/ui/tema';

/** Meus atendimentos. No tablet deitado, eles já estão ao lado: aqui fica o que a tela do Suporte mostra. */
export default function MeusAtendimentos() {
  const margens = useSafeAreaInsets();
  if (useDuasColunas()) return <TelaDoSuporte />;
  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]}>
      <View style={estilos.barra}>
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltar} />
        <Text style={estilos.titulo} accessibilityRole="header">
          Meus atendimentos
        </Text>
      </View>
      <ListaDeAtendimentos />
      <NovoAtendimento />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingLeft: 2 },
  titulo: { fontFamily: fonte.titulo, fontSize: 21, lineHeight: 27, color: cor.texto },
});
