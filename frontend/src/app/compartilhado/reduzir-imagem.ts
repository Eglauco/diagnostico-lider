/**
 * Reduz uma imagem no navegador antes de mandar para o Suporte: um print de tela em PNG passa fácil de 5 MB, e o servidor
 * reduz a 2.000 px de qualquer jeito. Sai em JPEG, com a orientação da câmera aplicada e sem os dados da câmera (onde a foto
 * foi tirada, por exemplo).
 */

/** O maior lado que o servidor guarda e o maior arquivo que ele aceita (ImagensDoSuporte.java). */
const LADO = 2_000;
const BYTES = 5 * 1024 * 1024;
/** Acima disto, nem tenta abrir: travaria o aparelho. */
const ARQUIVO_MAXIMO = 40 * 1024 * 1024;

const NAO_ABRIU = 'Não conseguimos abrir esta imagem. Tente outra, em JPG ou PNG.';

export interface ImagemReduzida {
  arquivo: Blob;
  largura: number;
  altura: number;
}

export async function reduzirImagem(arquivo: File | Blob): Promise<ImagemReduzida> {
  if (arquivo.type && !arquivo.type.startsWith('image/')) {
    throw new Error('Escolha uma imagem, em JPG ou PNG.');
  }
  if (arquivo.size > ARQUIVO_MAXIMO) throw new Error('A imagem passa de 40 MB. Escolha outra.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(NAO_ABRIU);
  }
  try {
    const escala = Math.min(1, LADO / Math.max(bitmap.width, bitmap.height));
    const largura = Math.max(1, Math.round(bitmap.width * escala));
    const altura = Math.max(1, Math.round(bitmap.height * escala));
    const tela = document.createElement('canvas');
    tela.width = largura;
    tela.height = altura;
    const ctx = tela.getContext('2d');
    if (!ctx) throw new Error(NAO_ABRIU);
    // Fundo branco: um PNG com transparência não vira preto no JPEG.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, largura, altura);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, largura, altura);
    for (const qualidade of [0.9, 0.8, 0.65]) {
      const jpeg = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', qualidade));
      if (jpeg && jpeg.size <= BYTES) return { arquivo: jpeg, largura, altura };
    }
    throw new Error('A imagem é grande demais. Mande uma menor.');
  } finally {
    bitmap.close();
  }
}

/** A imagem que a pessoa colou (nula: nenhuma). O Excel e o Word copiam o texto e, junto, um retrato dele: aí vale o texto. */
export function imagemColada(dados: DataTransfer | null): File | null {
  return dados?.types.includes('text/plain') ? null : imagemDe(dados);
}

/** A primeira imagem de um colar ou de um arrastar (nula: não havia nenhuma). */
export function imagemDe(dados: DataTransfer | null): File | null {
  if (!dados) return null;
  for (const item of Array.from(dados.files)) if (item.type.startsWith('image/')) return item;
  return null;
}

/** O que foi solto na conversa: a imagem ou, sem nenhuma, o arquivo que veio (ao abrir, ele explica que só imagens vão). */
export function arquivoSolto(dados: DataTransfer | null): File | null {
  return imagemDe(dados) ?? dados?.files[0] ?? null;
}
