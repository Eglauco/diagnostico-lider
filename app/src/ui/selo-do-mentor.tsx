import { StyleSheet, Text } from 'react-native';

import { cor, fonte, raio } from './tema';

/** O selo "Mentor" ao lado do nome de quem ensina: só os mentores com acesso têm. */
export function SeloDoMentor() {
  return <Text style={estilos.selo}>Mentor</Text>;
}

const estilos = StyleSheet.create({
  selo: {
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: raio.pilula,
    overflow: 'hidden',
    backgroundColor: 'rgba(63, 208, 201, 0.16)',
    fontFamily: fonte.textoNegrito,
    fontSize: 12,
    lineHeight: 16,
    color: cor.destaque,
  },
});
