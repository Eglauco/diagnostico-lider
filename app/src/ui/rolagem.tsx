import { useEffect, useEffectEvent, useImperativeHandle, useRef, type ComponentRef, type Ref } from 'react';
import { Platform, ScrollView, TextInput, useWindowDimensions, type ViewProps } from 'react-native';
import {
  KeyboardAvoidingView,
  KeyboardAwareScrollView,
  KeyboardEvents,
  type KeyboardAwareScrollViewProps,
} from 'react-native-keyboard-controller';

const NA_WEB = Platform.OS === 'web';
const Rolagem = (NA_WEB ? ScrollView : KeyboardAwareScrollView) as typeof KeyboardAwareScrollView;

/** O que aparece embaixo do campo em uso: a ajuda ou o erro dele e o começo do que vem depois. */
const EMBAIXO_DO_CAMPO = 88;
/** Quando refazer a conta depois de um giro: a tela para de mudar de tamanho, o teclado reabre e a biblioteca ainda rola. */
const DEPOIS_DO_GIRO = [300, 700, 1_200];

export type RefDaRolagem = ComponentRef<typeof KeyboardAwareScrollView>;

/** A altura do teclado agora. A do `KeyboardController` não serve: no giro, o Android às vezes o reabre sem avisar antes. */
let teclado = 0;
if (!NA_WEB) {
  KeyboardEvents.addListener('keyboardDidShow', (e) => {
    teclado = e.height;
  });
  KeyboardEvents.addListener('keyboardDidHide', () => {
    teclado = 0;
  });
}

/**
 * A rolagem das telas com campos: o que a pessoa escreve fica sempre à vista, acima do teclado e do que estiver preso
 * embaixo (`bottomOffset`). No navegador, quem cuida do teclado é ele.
 */
export function RolagemDeCampos({
  ref,
  bottomOffset = EMBAIXO_DO_CAMPO,
  ...props
}: KeyboardAwareScrollViewProps & { ref?: Ref<RefDaRolagem> }) {
  const rolagem = useRef<RefDaRolagem>(null);
  useImperativeHandle(ref, () => rolagem.current as RefDaRolagem, []);
  const { width } = useWindowDimensions();
  const antes = useRef(width);

  /** Desce do alto só o que falta para o fim do campo em uso aparecer acima do teclado. A rolagem vai até o fim da tela. */
  const mostrarOCampo = useEffectEvent(() => {
    const dentro = rolagem.current?.getInnerViewRef();
    if (!dentro || !teclado) return;
    TextInput.State.currentlyFocusedInput()?.measureLayout(dentro, (_x, y, _largura, altura) =>
      rolagem.current?.measureInWindow((_dela, _dela2, _dela3, tela) => {
        const cabe = tela - teclado - bottomOffset;
        // Animada: é o que cancela a rolagem que a biblioteca ainda estiver fazendo.
        rolagem.current?.scrollTo({ y: Math.max(0, y + altura - cabe), animated: true });
      }),
    );
  });

  // Girou com o teclado aberto: ele reabre no fim do giro, e a biblioteca rola com o lugar que o campo tinha antes. A conta
  // que vale é a de depois disso.
  useEffect(() => {
    if (NA_WEB || antes.current === width) return;
    antes.current = width;
    const relogios = DEPOIS_DO_GIRO.map((ms) => setTimeout(() => mostrarOCampo(), ms));
    return () => relogios.forEach(clearTimeout);
  }, [width]);

  return (
    <Rolagem
      ref={rolagem}
      bottomOffset={bottomOffset}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      {...props}
    />
  );
}

/**
 * A tela com algo preso no pé (o campo de responder): ele sobe junto com o teclado. `barra` é o espaço que o pé guarda para
 * a barra do aparelho: com o teclado aberto, ele a cobre, e o vão não faz falta.
 */
export function SobeComOTeclado({ barra, ...props }: ViewProps & { barra: number }) {
  return <KeyboardAvoidingView behavior={NA_WEB ? undefined : 'padding'} keyboardVerticalOffset={-barra} {...props} />;
}
