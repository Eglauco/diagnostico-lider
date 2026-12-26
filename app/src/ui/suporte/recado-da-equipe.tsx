import { StyleSheet, Text, View } from 'react-native';

import { Icone } from '@/ui/icones';
import { cor, fonte } from '@/ui/tema';

/**
 * O recado que a equipe deixou para todos ("O login está fora do ar. Já estamos resolvendo."). No início, poupa quem ia
 * perguntar; na espera, conta para quem já perguntou.
 */
export function RecadoDaEquipe({ texto }: { texto: string }) {
  return (
    <View style={estilos.recado} accessible role="status">
      <Icone nome="info" tamanho={20} cor={cor.destaque} />
      <Text style={estilos.texto}>{texto}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  recado: {
    flexDirection: 'row',
    gap: 10,
    alignSelf: 'stretch',
    padding: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(63, 208, 201, 0.12)',
  },
  texto: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14.5, lineHeight: 20, color: cor.texto },
});
