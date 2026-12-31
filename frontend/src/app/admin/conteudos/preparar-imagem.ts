/**
 * Prepara uma imagem inteira no navegador antes do envio (a foto e a capa do mentor, o fundo da coleção): um
 * JPEG para cada largura pedida, com a orientação da câmera aplicada e sem nunca ampliar a foto (ampliar só
 * borra). As que têm um tamanho exato, como as dos conteúdos, passam por `recorte/recortar-foto.ts`.
 */

export interface ImagemPreparada {
  tamanhos: Record<number, Blob>;
  largura: number;
  altura: number;
  /** Endereço local para pré-visualizar (URL.createObjectURL). */
  url: string;
}

const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const TAMANHO_MAXIMO = 25 * 1024 * 1024;
/** O servidor aceita até 2,5 MB por tamanho: comprime mais se passar. */
const BYTES_MAXIMO = 2_300_000;

export async function prepararImagem(
  arquivo: File,
  larguras: number[],
  minimo: { largura: number; altura: number },
  proporcao: 'paisagem' | 'qualquer' = 'qualquer',
  ondeAparece = 'nos cartões e no destaque do portal',
): Promise<ImagemPreparada> {
  if (!TIPOS_ACEITOS.includes(arquivo.type)) {
    throw new Error('Use uma imagem em JPG, PNG ou WebP.');
  }
  if (arquivo.size > TAMANHO_MAXIMO) {
    throw new Error('A imagem passa de 25 MB. Use um arquivo menor.');
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Não conseguimos abrir essa imagem. Tente outro arquivo.');
  }
  try {
    if (bitmap.width < minimo.largura || bitmap.height < minimo.altura) {
      throw new Error(`A imagem é pequena demais e ficaria borrada: use uma com pelo menos ${minimo.largura} × ${minimo.altura} pixels.`);
    }
    if (proporcao === 'paisagem' && bitmap.width < bitmap.height * 1.2) {
      throw new Error(`Use uma imagem deitada (mais larga que alta): ela aparece ${ondeAparece}.`);
    }
    const tamanhos: Record<number, Blob> = {};
    for (const largura of larguras) {
      tamanhos[largura] = await jpeg(bitmap, Math.min(largura, bitmap.width));
    }
    const maior = larguras[larguras.length - 1];
    return {
      tamanhos,
      largura: Math.min(maior, bitmap.width),
      altura: Math.round((Math.min(maior, bitmap.width) / bitmap.width) * bitmap.height),
      url: URL.createObjectURL(tamanhos[maior]),
    };
  } finally {
    bitmap.close();
  }
}

async function jpeg(bitmap: ImageBitmap, largura: number): Promise<Blob> {
  const altura = Math.round((largura / bitmap.width) * bitmap.height);
  const tela = document.createElement('canvas');
  tela.width = largura;
  tela.height = altura;
  const ctx = tela.getContext('2d');
  if (!ctx) throw new Error('Seu navegador não conseguiu processar a imagem.');
  // Fundo branco: um PNG com transparência não vira preto no JPEG.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, largura, altura);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, largura, altura);
  for (const qualidade of [0.84, 0.76, 0.68, 0.6]) {
    const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', qualidade));
    if (!blob) throw new Error('Seu navegador não conseguiu processar a imagem.');
    if (blob.size <= BYTES_MAXIMO) return blob;
  }
  throw new Error('A imagem ficou pesada demais mesmo comprimida. Tente outra.');
}
