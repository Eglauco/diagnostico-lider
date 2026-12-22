import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/**
 * As larguras que o servidor espera (PerfilDoPortal.LARGURAS_DA_FOTO, e LARGURAS_DA_FOTO em
 * frontend/src/app/portal/perfil/preparar-foto.ts): mude as três juntas.
 */
export const LARGURAS_DA_FOTO = [128, 480] as const;

/** Abaixo disso a foto fica borrada mesmo no avatar pequeno das telas de alta densidade. */
const LADO_MINIMO = 160;

export type OrigemDaFoto = 'galeria' | 'camera';

const OPCOES: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  // O recorte quadrado do próprio sistema (no iOS e no Android); o app ainda corta o meio, se vier fora do quadrado.
  allowsEditing: true,
  aspect: [1, 1],
  quality: 1,
  exif: false,
};

/**
 * A foto escolhida (da galeria, sem pedir permissão: o seletor do sistema só entrega a foto escolhida; ou da câmera,
 * com a permissão). Null quando a pessoa desistiu.
 */
export async function escolherFoto(origem: OrigemDaFoto): Promise<ImagePicker.ImagePickerAsset | null> {
  if (origem === 'camera') {
    const permissao = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissao.granted) {
      throw new Error('O app está sem acesso à câmera. Libere nos ajustes do aparelho ou escolha uma foto da galeria.');
    }
  }
  const resultado =
    origem === 'camera'
      ? await ImagePicker.launchCameraAsync(OPCOES)
      : await ImagePicker.launchImageLibraryAsync(OPCOES);
  if (resultado.canceled || !resultado.assets?.length) return null;
  return resultado.assets[0];
}

/**
 * A foto pronta para o envio, como o site faz: um quadrado em JPEG em duas larguras, sem ampliar (ampliar só borra).
 * Na foto em pé, o quadrado fica um pouco acima do meio: o rosto costuma estar no terço de cima.
 */
export async function prepararFoto(foto: ImagePicker.ImagePickerAsset): Promise<FormData> {
  const lado = Math.floor(Math.min(foto.width, foto.height));
  if (lado < LADO_MINIMO) {
    throw new Error(
      `A foto é pequena demais e ficaria borrada: use uma com pelo menos ${LADO_MINIMO} × ${LADO_MINIMO} pixels.`,
    );
  }
  const x = Math.floor((foto.width - lado) / 2);
  const y = Math.floor(foto.height > foto.width ? (foto.height - lado) * 0.3 : (foto.height - lado) / 2);
  const formulario = new FormData();
  for (const largura of LARGURAS_DA_FOTO) {
    const contexto = ImageManipulator.manipulate(foto.uri)
      .crop({ originX: x, originY: y, width: lado, height: lado })
      .resize({ width: Math.min(largura, lado) });
    const imagem = await contexto.renderAsync();
    try {
      const jpeg = await imagem.saveAsync({ format: SaveFormat.JPEG, compress: 0.86 });
      const nome = `foto-${largura}.jpg`;
      if (Platform.OS === 'web') {
        formulario.append(`tamanho${largura}`, await (await fetch(jpeg.uri)).blob(), nome);
      } else {
        // No React Native, o arquivo vai pelo endereço local (o fetch lê do disco ao enviar).
        formulario.append(`tamanho${largura}`, { uri: jpeg.uri, name: nome, type: 'image/jpeg' } as unknown as Blob);
      }
    } finally {
      imagem.release();
      contexto.release();
    }
  }
  return formulario;
}
