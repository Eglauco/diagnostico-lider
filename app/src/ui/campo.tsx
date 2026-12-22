import { useState, type ComponentRef, type Ref } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { BotaoDeIcone } from './base';
import { cor, esp, fonte, raio, tipo } from './tema';

interface PropsDoCampo extends Omit<TextInputProps, 'style'> {
  rotulo: string;
  erro?: string | null;
  ajuda?: string;
  /** Campo de senha: com o botão de mostrar e esconder. */
  senha?: boolean;
  /** Um texto longo (várias linhas, com 120 de altura). */
  alto?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

/**
 * Um campo de formulário: o rótulo sempre visível em cima (nunca só o texto de exemplo), o erro embaixo dele, a
 * ajuda quando o formato pede, e o teclado e o preenchimento automático certos para cada tipo.
 */
export function Campo({ rotulo, erro, ajuda, senha, alto, ref, ...props }: PropsDoCampo) {
  const [visivel, setVisivel] = useState(false);
  const [foco, setFoco] = useState(false);
  return (
    <View style={estilos.grupo}>
      <Text style={estilos.rotulo} nativeID={`rotulo-${rotulo}`}>
        {rotulo}
      </Text>
      <View style={[estilos.caixa, foco && estilos.caixaComFoco, !!erro && estilos.caixaComErro]}>
        <TextInput
          {...props}
          ref={ref}
          accessibilityLabel={rotulo}
          accessibilityLabelledBy={`rotulo-${rotulo}`}
          secureTextEntry={senha && !visivel}
          placeholderTextColor={cor.texto3}
          selectionColor={cor.destaque}
          onFocus={(e) => {
            setFoco(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFoco(false);
            props.onBlur?.(e);
          }}
          multiline={alto || props.multiline}
          textAlignVertical={alto ? 'top' : props.textAlignVertical}
          style={[estilos.entrada, alto && estilos.alta, senha && !visivel && !!props.value && estilos.escondida]}
        />
        {senha ? (
          <BotaoDeIcone
            icone={visivel ? 'esconder' : 'mostrar'}
            rotulo={visivel ? 'Esconder a senha' : 'Mostrar a senha'}
            corDoIcone={cor.texto2}
            tamanho={22}
            aoTocar={() => setVisivel((v) => !v)}
          />
        ) : null}
      </View>
      {erro ? (
        <Text style={estilos.erro} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {erro}
        </Text>
      ) : ajuda ? (
        <Text style={tipo.legenda}>{ajuda}</Text>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: 6 },
  rotulo: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 18, color: cor.texto },
  caixa: {
    minHeight: 52,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
    borderWidth: 1.5,
    borderColor: cor.linha,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: esp.md,
  },
  caixaComFoco: { borderColor: cor.destaque },
  caixaComErro: { borderColor: cor.erro },
  entrada: { flex: 1, minHeight: 50, fontFamily: fonte.texto, fontSize: 16, color: cor.texto, paddingRight: esp.md },
  // As bolinhas da senha na letra do aparelho: na nossa, no Android, saem pequenas e baixas.
  escondida: Platform.select({ android: { fontFamily: 'sans-serif' }, default: {} }),
  erro: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.erro },
  alta: { minHeight: 120, paddingTop: esp.sm, paddingBottom: esp.sm, lineHeight: 22 },
});
