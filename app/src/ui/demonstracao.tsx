import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useSessao } from '@/api/sessao';

import { Icone } from './icones';
import { cor, esp, fonte, raio } from './tema';

/**
 * A conta de demonstração (a que as lojas usam para analisar o app) diz o que é, no perfil e no menu da conta. Fora desta
 * etiqueta e do aviso de baixo, ela é igual a qualquer outra. Nas outras contas, nada aparece.
 */
export function EtiquetaDeDemonstracao({ style }: { style?: StyleProp<ViewStyle> }) {
  const { pessoa } = useSessao();
  if (!pessoa?.demonstracao) return null;
  return (
    <View style={[estilos.etiqueta, style]}>
      <Icone nome="info" tamanho={16} cor={cor.destaque} />
      <Text style={estilos.nome}>Conta de demonstração</Text>
    </View>
  );
}

/** Onde aparecem outras pessoas (a comunidade, o ranking e as mensagens). */
export function AvisoDeDemonstracao({ style }: { style?: StyleProp<ViewStyle> }) {
  const { pessoa } = useSessao();
  if (!pessoa?.demonstracao) return null;
  return (
    <View style={[estilos.aviso, style]} role="note">
      <Icone nome="info" tamanho={20} cor={cor.destaque} />
      <Text style={estilos.texto}>
        Esta é uma conta de demonstração: as pessoas e as conversas que aparecem aqui são fictícias.
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  etiqueta: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    minHeight: 28,
    paddingHorizontal: esp.sm,
    borderRadius: raio.pilula,
    backgroundColor: 'rgba(63, 208, 201, 0.14)',
  },
  nome: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: cor.texto },
  aviso: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderRadius: raio.campo,
    backgroundColor: 'rgba(63, 208, 201, 0.12)',
  },
  texto: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.texto },
});
