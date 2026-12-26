import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Keyboard, Platform, useWindowDimensions, type TextInput } from 'react-native';

/** O giro acabou, e o campo já tem a largura que vai ficar. */
const GIROU = 350;

/**
 * O campo de escrever uma mensagem: com uma linha, os botões ficam dos lados; quando o texto passa disso, ele ocupa a largura
 * toda, os botões descem e assim fica até esvaziar (voltar no meio da escrita faria o campo piscar).
 */
export function useCampoAberto(umaLinha: number) {
  const { width } = useWindowDimensions();
  const [aberto, setAberto] = useState(false);
  const altura = useRef(umaLinha);
  const largura = useRef(width);
  // No meio do giro do tablet, o campo fica estreito por um instante, e um texto de uma linha contaria como comprido.
  useEffect(() => {
    if (largura.current === width) return;
    largura.current = width;
    const relogio = setTimeout(() => {
      if (altura.current <= umaLinha + 8) setAberto(false);
    }, GIROU);
    return () => clearTimeout(relogio);
  }, [width, umaLinha]);

  function medir(alto: number, temTexto: boolean) {
    altura.current = alto;
    if (alto > umaLinha + 8 && temTexto) setAberto(true);
  }
  return { aberto, setAberto, medir };
}

/** O "voltar" do Android fecha o teclado e deixa o cursor no campo, que assim não o abriria de novo no próximo toque. */
export function useSoltarOCampo(campo: RefObject<ComponentRef<typeof TextInput> | null>) {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const fechou = Keyboard.addListener('keyboardDidHide', () => campo.current?.blur());
    return () => fechou.remove();
  }, [campo]);
}
