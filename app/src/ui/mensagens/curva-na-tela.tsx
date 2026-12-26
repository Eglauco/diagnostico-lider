import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { COLUNA } from '@/ui/medidas';
import { cor, fonte } from '@/ui/tema';

import { CurvaDoCombinado } from './curva-do-combinado';
import { useLarguraDaConversa } from './larga';

/** A curva do combinado de ponta a ponta de um formulário, com os dois dias embaixo. */
export function CurvaNaTela({
  altura,
  onde,
  desenhar,
  de,
  ate,
}: {
  altura: number;
  onde: number;
  desenhar?: boolean;
  de?: string;
  ate?: string;
}) {
  // A medida de verdade vem ao aparecer (no iPad, a folha é mais estreita que a tela).
  const palpite = Math.min(COLUNA, useLarguraDaConversa()) - 40;
  const [largura, setLargura] = useState(palpite);
  return (
    <View onLayout={(e) => setLargura(Math.floor(e.nativeEvent.layout.width) || palpite)}>
      <CurvaDoCombinado largura={largura} altura={altura} onde={onde} desenhar={desenhar} />
      {de && ate ? (
        <View style={estilos.pontas}>
          <Text style={estilos.ponta}>{de}</Text>
          <Text style={[estilos.ponta, { color: cor.texto }]}>{ate}</Text>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pontas: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 4 },
  ponta: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 19, color: cor.texto2 },
});
