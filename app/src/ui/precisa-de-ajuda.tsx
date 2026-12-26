import { Linking, StyleSheet, Text } from 'react-native';

import { PRECISA_DE_AJUDA } from '@/dominio/comunidade';

import { cor, fonte } from './tema';

/** A frase cortada nos telefones: os pedaços ímpares são os números. */
const PARTES = PRECISA_DE_AJUDA.split(/\b(\d{3})\b/);

/** Os telefones de ajuda, sempre à vista no pé de uma denúncia. Tocar num número abre a ligação. */
export function PrecisaDeAjuda() {
  return (
    <Text style={estilos.texto}>
      {PARTES.map((parte, i) =>
        i % 2 ? (
          <Text
            key={i}
            accessibilityRole="link"
            accessibilityLabel={`Ligar para o ${parte}`}
            // Num aparelho sem telefone, nada abre: o número continua escrito.
            onPress={() => void Linking.openURL(`tel:${parte}`).catch(() => undefined)}
            style={estilos.numero}
          >
            {parte}
          </Text>
        ) : (
          parte
        ),
      )}
    </Text>
  );
}

const estilos = StyleSheet.create({
  texto: { fontFamily: fonte.texto, fontSize: 13.5, lineHeight: 20, color: cor.texto2 },
  numero: { fontFamily: fonte.textoNegrito, color: cor.texto, textDecorationLine: 'underline' },
});
