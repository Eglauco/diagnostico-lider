import { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useInicioDaComunidade } from '@/api/consultas';
import { Falha, Toque } from '@/ui/base';
import { Folha } from '@/ui/folha';
import { cor, esp, fonte } from '@/ui/tema';

/** As regras da comunidade, que valem também para as mensagens. */
export function FolhaDasRegras({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const inicio = useInicioDaComunidade();
  const regras = inicio.data?.comunidade.regras ?? [];
  return (
    <Folha aberta={aberta} titulo="Regras da comunidade" aoFechar={aoFechar}>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={estilos.lista}>
        {inicio.isError && !inicio.data ? (
          <Falha mensagem="Não deu para abrir as regras agora." aoTentar={() => void inicio.refetch()} />
        ) : !inicio.data ? (
          <ActivityIndicator color={cor.destaque} style={{ margin: esp.lg }} />
        ) : (
          regras.map((regra, i) => (
            <View key={regra} style={estilos.regra}>
              <Text style={estilos.numero}>{i + 1}</Text>
              <Text style={estilos.texto}>{regra}</Text>
            </View>
          ))
        )}
        <Text style={estilos.nota}>
          Nas mensagens, a conversa é profissional: sem cantada, sem venda e sem ofensa. O que não segue as regras pode
          ser denunciado, e a equipe analisa.
        </Text>
      </ScrollView>
    </Folha>
  );
}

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
  lista: { gap: esp.sm, paddingHorizontal: esp.md, paddingTop: esp.xs, paddingBottom: esp.xs },
  regra: { flexDirection: 'row', gap: esp.sm },
  numero: { width: 20, fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 22, color: cor.destaque },
  texto: { flex: 1, fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto },
  nota: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 19, color: cor.texto3 },
});
