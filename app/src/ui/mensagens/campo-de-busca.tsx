import type { ComponentRef, Ref } from 'react';
import { Platform, StyleSheet, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { BotaoDeIcone } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { cor, fonte, raio } from '@/ui/tema';

/** O campo de busca das mensagens: a lupa, o que procurar e o X que limpa. */
export function CampoDeBusca({
  ref,
  texto,
  dica,
  aoMudar,
  focar,
  style,
}: {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  texto: string;
  dica: string;
  aoMudar: (texto: string) => void;
  focar?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[estilos.campo, style]} accessibilityRole="search">
      <Icone nome="buscar" tamanho={20} cor={cor.texto3} />
      <TextInput
        ref={ref}
        value={texto}
        onChangeText={aoMudar}
        placeholder={dica}
        placeholderTextColor={cor.texto3}
        accessibilityLabel={dica}
        selectionColor={cor.destaque}
        autoFocus={focar}
        autoCorrect={false}
        maxLength={80}
        returnKeyType="search"
        style={estilos.entrada}
      />
      {texto ? (
        <BotaoDeIcone
          icone="fechar"
          rotulo="Limpar a busca"
          tamanho={18}
          corDoIcone={cor.texto2}
          aoTocar={() => aoMudar('')}
        />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingLeft: 14,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
  entrada: {
    flex: 1,
    minHeight: 48,
    fontFamily: fonte.texto,
    fontSize: 16,
    color: cor.texto,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
});
