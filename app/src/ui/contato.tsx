import { StyleSheet, Text } from 'react-native';

import { Toque } from './base';
import { CONTATO, escreverParaNos } from './paginas-da-marca';
import { ALVO, cor, esp, fonte } from './tema';

/** O contato público, perto das regras, dos Termos e do perfil: a linha toda abre o e-mail. */
export function FaleComAGente({
  aoAbrir = (abrir) => abrir(),
  noMeio,
}: {
  /** Dentro de uma folha: ela fecha antes. */
  aoAbrir?: (abrir: () => void) => void;
  noMeio?: boolean;
}) {
  return (
    <Toque
      accessibilityRole="link"
      accessibilityHint="Abre o e-mail"
      onPress={() => aoAbrir(escreverParaNos)}
      style={[estilos.linha, noMeio && { alignItems: 'center' }]}
    >
      <Text style={[estilos.texto, noMeio && { textAlign: 'center' }]}>
        Fale com a gente: <Text style={estilos.endereco}>{CONTATO}</Text>
      </Text>
    </Toque>
  );
}

const estilos = StyleSheet.create({
  linha: { minHeight: ALVO, justifyContent: 'center', paddingHorizontal: esp.xs },
  texto: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  endereco: { fontFamily: fonte.textoForte, color: cor.texto, textDecorationLine: 'underline' },
});
