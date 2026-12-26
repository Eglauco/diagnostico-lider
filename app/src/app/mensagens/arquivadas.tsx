import { StyleSheet, View } from 'react-native';

import { BarraDasMensagens } from '@/ui/mensagens/barra';
import { ConversasArquivadas } from '@/ui/mensagens/lista';
import { cor } from '@/ui/tema';

/** As conversas que saíram da lista: voltam quando a pessoa quiser. */
export default function Arquivadas() {
  return (
    <View style={estilos.tela}>
      <BarraDasMensagens titulo="Arquivadas" />
      <ConversasArquivadas />
    </View>
  );
}

const estilos = StyleSheet.create({ tela: { flex: 1, backgroundColor: cor.fundo } });
