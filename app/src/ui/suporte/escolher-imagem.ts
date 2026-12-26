import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import type { ImagemPronta } from '@/dominio/suporte';

/**
 * As mesmas medidas do servidor (ImagensDoSuporte) e do navegador (frontend/src/app/compartilhado/reduzir-imagem.ts): mude as
 * três juntas. O print de um celular cabe inteiro, com o texto ainda legível.
 */
const LADO_MAIOR = 2_000;
const BYTES = 5 * 1024 * 1024;
const QUALIDADES = [0.9, 0.8, 0.65];

const NAO_ABRIU = 'Não conseguimos abrir esta imagem. Tente outra, em JPG ou PNG.';
const SEM_GALERIA = 'Não deu para abrir as suas imagens agora. Tente de novo.';

const pesoDe = async (uri: string): Promise<number> =>
  Platform.OS === 'web' ? (await (await fetch(uri)).blob()).size : (new File(uri).size ?? 0);

/**
 * A imagem que a pessoa escolheu na galeria, já pronta para o envio: em JPEG, sem os dados da câmera (o lugar, o aparelho). O
 * seletor é o do sistema, que só entrega a foto escolhida, sem pedir permissão. Null: a pessoa desistiu.
 */
export async function escolherImagem(aoComecar: () => void): Promise<ImagemPronta | null> {
  const resultado = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    exif: false,
  }).catch(() => {
    throw new Error(SEM_GALERIA);
  });
  const escolhida = resultado.canceled ? null : resultado.assets?.[0];
  if (!escolhida) return null;
  aoComecar();
  try {
    return await preparar(escolhida);
  } catch (e) {
    throw e instanceof GrandeDemais ? e : new Error(NAO_ABRIU);
  }
}

class GrandeDemais extends Error {}

async function preparar({ uri, width, height }: ImagePicker.ImagePickerAsset): Promise<ImagemPronta> {
  const contexto = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > LADO_MAIOR)
    contexto.resize(width >= height ? { width: LADO_MAIOR } : { height: LADO_MAIOR });
  const imagem = await contexto.renderAsync();
  try {
    for (const compress of QUALIDADES) {
      const jpeg = await imagem.saveAsync({ format: SaveFormat.JPEG, compress });
      if ((await pesoDe(jpeg.uri)) <= BYTES) return { uri: jpeg.uri, largura: jpeg.width, altura: jpeg.height };
    }
    throw new GrandeDemais('A imagem é grande demais. Mande uma menor.');
  } finally {
    imagem.release();
    contexto.release();
  }
}
