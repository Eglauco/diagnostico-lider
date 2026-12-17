/**
 * Prepara a foto de perfil no navegador antes do envio: um quadrado em JPEG em duas larguras (128 para o
 * topo do portal, 480 para a página do perfil), com a orientação da câmera aplicada e sem ampliar (ampliar
 * só borra). O servidor recebe só os JPEGs prontos, como no painel.
 */

/** As larguras que o servidor espera (PerfilDoPortal.LARGURAS_DA_FOTO): mude as duas juntas. */
export const LARGURAS_DA_FOTO = [128, 480] as const;

export interface FotoPreparada {
  tamanhos: Record<(typeof LARGURAS_DA_FOTO)[number], Blob>;
}

/** Abaixo disso a foto fica borrada mesmo no avatar pequeno das telas de alta densidade. */
const LADO_MINIMO = 160;
const TAMANHO_MAXIMO = 30 * 1024 * 1024;
/** O servidor aceita até 1,5 MB por tamanho: comprime mais se passar (uma foto de 480 px fica perto de 60 KB). */
const BYTES_MAXIMO = 1_400_000;

export async function prepararFoto(arquivo: File): Promise<FotoPreparada> {
  if (arquivo.type && !arquivo.type.startsWith('image/')) {
    throw new Error('Escolha uma foto (JPG, PNG ou WebP).');
  }
  if (arquivo.size > TAMANHO_MAXIMO) {
    throw new Error('A foto passa de 30 MB. Escolha outra.');
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Não conseguimos abrir essa foto. Tente outra, em JPG ou PNG.');
  }
  try {
    const lado = Math.min(bitmap.width, bitmap.height);
    if (lado < LADO_MINIMO) {
      throw new Error(`A foto é pequena demais e ficaria borrada: use uma com pelo menos ${LADO_MINIMO} × ${LADO_MINIMO} pixels.`);
    }
    // O quadrado do meio. Na foto em pé, um pouco acima do meio: o rosto costuma estar no terço de cima.
    const x = (bitmap.width - lado) / 2;
    const y = bitmap.height > bitmap.width ? (bitmap.height - lado) * 0.3 : (bitmap.height - lado) / 2;
    const [pequena, grande] = LARGURAS_DA_FOTO;
    return {
      tamanhos: {
        [pequena]: await jpeg(bitmap, x, y, lado, Math.min(pequena, lado)),
        [grande]: await jpeg(bitmap, x, y, lado, Math.min(grande, lado)),
      } as FotoPreparada['tamanhos'],
    };
  } finally {
    bitmap.close();
  }
}

async function jpeg(bitmap: ImageBitmap, x: number, y: number, lado: number, largura: number): Promise<Blob> {
  const tela = document.createElement('canvas');
  tela.width = largura;
  tela.height = largura;
  const ctx = tela.getContext('2d');
  if (!ctx) throw new Error('Seu navegador não conseguiu preparar a foto. Tente em outro navegador.');
  // Fundo branco: um PNG com transparência não vira preto no JPEG.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, largura, largura);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, x, y, lado, lado, 0, 0, largura, largura);
  for (const qualidade of [0.86, 0.78, 0.7]) {
    const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', qualidade));
    if (!blob) throw new Error('Seu navegador não conseguiu preparar a foto. Tente em outro navegador.');
    if (blob.size <= BYTES_MAXIMO) return blob;
  }
  throw new Error('A foto ficou pesada demais mesmo comprimida. Escolha outra.');
}
