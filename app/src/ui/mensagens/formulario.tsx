import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardStickyView, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { numero } from '@/dominio/formatos';
import { Botao, BotaoDeIcone } from '@/ui/base';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { COLUNA, useColuna } from '@/ui/medidas';
import { RolagemDeCampos } from '@/ui/rolagem';
import { cor, esp, fonte, raio } from '@/ui/tema';

import { useTelaAlta } from './larga';
import { voltarParaAsMensagens } from './na-frente';

const NA_WEB = Platform.OS === 'web';
/** No navegador, quem cuida do teclado é ele. */
const Preso = (NA_WEB ? View : KeyboardStickyView) as typeof KeyboardStickyView;

const FOLGA = 12;
const ALTURA_DO_BOTAO = 48;
/** O que vem acima do botão, na tela alta: até duas linhas e o vão. */
const ALTURA_DO_QUE_FICA = 48;

export interface BotaoDoFormulario {
  rotulo: string;
  tipo?: 'destaque' | 'primario';
  icone?: NomeDoIcone;
  carregando?: boolean;
  desligado?: boolean;
  aoTocar: () => void;
}

/**
 * Uma tarefa das mensagens numa tela só para ela (o combinado, o "Como foi?", os dois olhares, a denúncia): o X, o que
 * preencher e o botão preso embaixo, que sobe com o teclado. No tablet em pé, o botão vem logo depois do conteúdo, se ele
 * couber na tela.
 */
export function Formulario({
  titulo,
  naPilha,
  seta,
  aoFechar = voltarParaAsMensagens,
  acao,
  acimaDoBotao,
  botao,
  erro,
  children,
}: {
  titulo?: string;
  /** Uma tela como as outras. Sem isto, no iPhone ela é uma folha, que já começa abaixo da barra de status. */
  naPilha?: boolean;
  /** Mais um passo de onde a pessoa estava: a seta, em vez do X. */
  seta?: boolean;
  aoFechar?: () => void;
  /** À direita do título. */
  acao?: ReactNode;
  /** O que fica à vista com o botão o tempo todo (os telefones de ajuda, numa denúncia). */
  acimaDoBotao?: ReactNode;
  botao?: BotaoDoFormulario;
  erro?: string | null;
  children: ReactNode;
}) {
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  // Com folga dos lados, o botão fica na mesma linha dos campos.
  const colunaDoPe = useColuna(COLUNA - 16);
  const alta = useTelaAlta();
  const { progress } = useReanimatedKeyboardAnimation();
  const pe = margens.bottom;
  const noPe = useAnimatedStyle(() => ({ paddingBottom: interpolate(progress.get(), [0, 1], [pe + FOLGA, FOLGA]) }));
  const [altura, setAltura] = useState(72 + pe);

  const [area, setArea] = useState(Infinity);
  const [preenchido, setPreenchido] = useState(0);
  const alturaDoBotao = ALTURA_DO_BOTAO + (acimaDoBotao ? ALTURA_DO_QUE_FICA : 0);
  /** O botão logo depois do conteúdo. Com mais conteúdo do que tela, ele ficaria escondido lá embaixo. */
  const junto = alta && preenchido + alturaDoBotao + esp.xl * 2 + pe <= area;
  const oBotao = botao ? (
    <>
      {acimaDoBotao}
      {erro ? (
        <Text style={estilos.erroNoPe} role="alert" accessibilityLiveRegion="polite">
          {erro}
        </Text>
      ) : null}
      <Botao
        rotulo={botao.rotulo}
        tipo={botao.tipo ?? 'destaque'}
        icone={botao.icone}
        carregando={botao.carregando}
        desligado={botao.desligado}
        aoTocar={botao.aoTocar}
        cheio
      />
    </>
  ) : null;
  return (
    <View style={[estilos.tela, { paddingTop: Platform.OS === 'ios' && !naPilha ? esp.xs : margens.top }]}>
      <View style={estilos.barra}>
        <BotaoDeIcone icone={seta ? 'voltar' : 'fechar'} rotulo={seta ? 'Voltar' : 'Fechar'} aoTocar={aoFechar} />
        <Text style={estilos.titulo} accessibilityRole={titulo ? 'header' : undefined} numberOfLines={1}>
          {titulo ?? ''}
        </Text>
        {acao}
      </View>
      <RolagemDeCampos
        style={{ flex: 1 }}
        contentContainerStyle={[
          estilos.conteudo,
          coluna,
          { paddingBottom: botao && !junto ? altura + esp.md : pe + esp.xl },
        ]}
        bottomOffset={botao ? (junto ? alturaDoBotao + esp.xl : altura - pe) + esp.sm : esp.lg}
        onLayout={(e) => setArea(e.nativeEvent.layout.height)}
      >
        <View onLayout={(e) => setPreenchido(e.nativeEvent.layout.height)}>{children}</View>
        {junto && oBotao ? <View style={estilos.junto}>{oBotao}</View> : null}
      </RolagemDeCampos>
      {oBotao && !junto ? (
        <Preso style={estilos.preso} pointerEvents="box-none">
          <Animated.View
            style={[estilos.rodape, colunaDoPe, noPe]}
            onLayout={(e) => setAltura(Math.max(e.nativeEvent.layout.height, 72 + pe))}
          >
            <LinearGradient colors={['rgba(5, 14, 11, 0)', cor.fundo]} style={estilos.sombra} pointerEvents="none" />
            {oBotao}
          </Animated.View>
        </Preso>
      ) : null}
    </View>
  );
}

/** Um campo de texto grande, com o nome em cima e o que falta embaixo quando o fim está perto. */
export function AreaDeTexto({
  ref,
  rotulo,
  semRotulo,
  valor,
  aoMudar,
  limite,
  dica,
  erro,
  minima = 84,
  grande,
  focar,
  desligado,
  style,
}: {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  /** O nome do campo, lido pelo leitor de tela mesmo quando já está no título da tela (semRotulo). */
  rotulo: string;
  semRotulo?: boolean;
  valor: string;
  aoMudar: (texto: string) => void;
  limite: number;
  dica?: string;
  erro?: string | null;
  minima?: number;
  /** A letra maior do campo que é o centro da tela. */
  grande?: boolean;
  focar?: boolean;
  desligado?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [emUso, setEmUso] = useState(false);
  const faltam = limite - valor.length;
  const mostrar = faltam <= Math.max(40, limite * 0.2);
  return (
    <View style={[{ gap: 8 }, style]}>
      {semRotulo ? null : <Text style={estilos.rotulo}>{rotulo}</Text>}
      <TextInput
        ref={ref}
        value={valor}
        onChangeText={aoMudar}
        accessibilityLabel={rotulo}
        placeholder={dica}
        placeholderTextColor={cor.texto3}
        selectionColor={cor.destaque}
        multiline
        autoFocus={focar}
        editable={!desligado}
        autoCapitalize="sentences"
        maxLength={limite}
        textAlignVertical="top"
        onFocus={() => setEmUso(true)}
        onBlur={() => setEmUso(false)}
        style={[
          estilos.campo,
          { minHeight: minima },
          grande && estilos.grande,
          emUso && { borderColor: cor.texto },
          !!erro && { borderColor: cor.erro },
        ]}
      />
      {erro || mostrar ? (
        <View style={estilos.sobOCampo}>
          <Text style={estilos.erro} role={erro ? 'alert' : undefined}>
            {erro ?? ''}
          </Text>
          {mostrar ? (
            <Text
              style={estilos.contador}
              accessibilityLabel={`${numero(valor.length)} de ${numero(limite)} caracteres`}
            >
              {numero(valor.length)} de {numero(limite)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Quem vê o que a pessoa escreve, embaixo do campo. */
export function QuemVe({ children }: { children: string }) {
  return (
    <View style={estilos.quemVe}>
      <Icone nome="trancado" tamanho={16} cor={cor.texto3} style={{ marginTop: 1 }} />
      <Text style={estilos.textoDeQuemVe}>{children}</Text>
    </View>
  );
}

/** A pergunta grande do alto da tela. */
export function Pergunta({ children, explica }: { children: string; explica?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={estilos.pergunta} accessibilityRole="header">
        {children}
      </Text>
      {explica ? <Text style={estilos.explica}>{explica}</Text> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, paddingHorizontal: esp.xxs, minHeight: 56 },
  titulo: { flex: 1, fontFamily: fonte.titulo, fontSize: 19, lineHeight: 24, color: cor.texto },
  conteudo: { paddingHorizontal: 20, paddingTop: esp.xs },
  junto: { gap: esp.xs, marginTop: esp.xl },
  preso: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  rodape: {
    gap: esp.xs,
    paddingHorizontal: 12,
    paddingTop: FOLGA,
    backgroundColor: cor.fundo,
  },
  sombra: { position: 'absolute', left: 0, right: 0, top: -20, height: 20 },
  erroNoPe: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  erro: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  rotulo: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  campo: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: raio.campo,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: cor.camada2,
    color: cor.texto,
    fontFamily: fonte.texto,
    fontSize: 16,
    lineHeight: 23,
    // A borda clara já diz qual está em uso.
    ...(NA_WEB ? ({ outlineStyle: 'none' } as object) : null),
  },
  grande: { fontSize: 18, lineHeight: 26, paddingVertical: 14 },
  sobOCampo: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
  contador: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 20, color: cor.texto3 },
  quemVe: { flexDirection: 'row', gap: 8, marginTop: 14 },
  textoDeQuemVe: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 19, color: cor.texto3 },
  pergunta: { fontFamily: fonte.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.8, color: cor.texto },
  explica: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
});
