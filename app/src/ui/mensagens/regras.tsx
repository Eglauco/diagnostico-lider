import { useState } from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { Toque } from '@/ui/base';
import { FolhaDasRegras } from '@/ui/regras-da-comunidade';
import { cor, fonte } from '@/ui/tema';

/** Quem ainda não aceitou as regras aceita ao ligar: a frase diz isso perto do botão, e o toque nela abre as regras. */
export function AceiteDasRegras({
  ao,
  style,
  texto,
}: {
  ao: 'ligar' | 'ativar';
  style?: StyleProp<ViewStyle>;
  texto?: StyleProp<TextStyle>;
}) {
  const [abertas, setAbertas] = useState(false);
  return (
    <>
      <Toque accessibilityRole="button" onPress={() => setAbertas(true)} style={[estilos.aceite, style]}>
        <Text style={[estilos.textoDoAceite, texto]}>
          Ao {ao}, você aceita as <Text style={estilos.sublinhado}>regras da comunidade</Text>.
        </Text>
      </Toque>
      <FolhaDasRegras aberta={abertas} aoFechar={() => setAbertas(false)} />
    </>
  );
}

const estilos = StyleSheet.create({
  aceite: { minHeight: 48, justifyContent: 'center' },
  textoDoAceite: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  sublinhado: { color: cor.texto2, textDecorationLine: 'underline' },
});
