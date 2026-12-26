import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BotaoDeIcone, Toque } from './base';
import { POSICOES } from './folha';
import { cor, esp, fonte, raio } from './tema';

export interface Opcao {
  chave: string;
  rotulo: string;
  ativa?: boolean;
  aoEscolher: () => void;
}

/**
 * Uma lista de escolha por cima de tudo, com os nomes no centro e o X embaixo, ao alcance do polegar (como a escolha
 * de categoria e de temporada dos apps de vídeo). Escolher fecha a lista.
 */
export function Escolha({
  aberta,
  rotulo,
  opcoes,
  aoFechar,
}: {
  aberta: boolean;
  rotulo: string;
  opcoes: Opcao[];
  aoFechar: () => void;
}) {
  const margens = useSafeAreaInsets();
  return (
    <Modal
      visible={aberta}
      transparent
      animationType="fade"
      onRequestClose={aoFechar}
      statusBarTranslucent
      supportedOrientations={POSICOES}
    >
      <View style={[estilos.fundo, { paddingTop: margens.top + esp.xl, paddingBottom: margens.bottom + esp.md }]}>
        <ScrollView
          style={estilos.rolagem}
          contentContainerStyle={estilos.lista}
          accessibilityRole="menu"
          accessibilityLabel={rotulo}
        >
          {opcoes.map((o) => (
            <Toque
              key={o.chave}
              accessibilityRole="menuitem"
              accessibilityState={{ selected: !!o.ativa }}
              onPress={() => {
                aoFechar();
                o.aoEscolher();
              }}
              style={[estilos.item, o.ativa && estilos.itemAtivo]}
            >
              <Text style={[estilos.nome, o.ativa && estilos.ativa]}>{o.rotulo}</Text>
            </Toque>
          ))}
        </ScrollView>
        <BotaoDeIcone
          icone="fechar"
          rotulo="Fechar"
          aoTocar={aoFechar}
          fundo={cor.texto}
          corDoIcone={cor.fundo}
          tamanho={26}
          style={estilos.fechar}
        />
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: 'rgba(5, 14, 11, 0.95)', alignItems: 'center' },
  rolagem: { alignSelf: 'stretch' },
  lista: {
    alignItems: 'center',
    justifyContent: 'center',
    flexGrow: 1,
    paddingVertical: esp.lg,
    paddingHorizontal: esp.lg,
  },
  item: {
    minHeight: 52,
    width: '100%',
    maxWidth: 580,
    justifyContent: 'center',
    paddingHorizontal: esp.xl,
    borderRadius: raio.botao,
  },
  itemAtivo: { backgroundColor: cor.camada2 },
  nome: { fontFamily: fonte.textoMedio, fontSize: 19, color: cor.texto2, textAlign: 'center' },
  ativa: { fontFamily: fonte.textoNegrito, color: cor.texto, fontSize: 22 },
  fechar: { width: 60, height: 60, borderRadius: 30, marginTop: esp.md },
});
