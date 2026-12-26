import { StyleSheet, Text, View } from 'react-native';

import type { Funcionamento } from '@/dominio/suporte';
import { tocar, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { cor, fonte } from '@/ui/tema';

/** A equipe está atendendo agora? A luz diz de longe, e o texto, sem ela. Um toque mostra a semana inteira. */
export function HorarioDeAgora({ f, aoTocar }: { f: Funcionamento; aoTocar: () => void }) {
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={`${f.titulo}. ${f.frase} Ver os horários e como funciona`}
      onPress={() => {
        tocar();
        aoTocar();
      }}
      style={estilos.pilula}
    >
      <View style={[estilos.anel, f.aberto && { backgroundColor: 'rgba(91, 227, 160, 0.22)' }]}>
        <View style={[estilos.luz, { backgroundColor: f.aberto ? cor.sucesso : cor.texto3 }]} />
      </View>
      <View style={{ flexShrink: 1 }}>
        <Text style={estilos.titulo}>{f.titulo}</Text>
        {f.frase ? <Text style={estilos.frase}>{f.frase}</Text> : null}
      </View>
      <Icone nome="info" tamanho={18} cor={cor.texto3} />
    </Toque>
  );
}

const estilos = StyleSheet.create({
  pilula: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 10,
    minHeight: 48,
    paddingVertical: 7,
    paddingLeft: 13,
    paddingRight: 15,
    borderRadius: 24,
    backgroundColor: cor.camada,
  },
  anel: { width: 17, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  luz: { width: 9, height: 9, borderRadius: 5 },
  titulo: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 18, color: cor.texto },
  frase: { fontFamily: fonte.texto, fontSize: 13, lineHeight: 17, color: cor.texto2 },
});
