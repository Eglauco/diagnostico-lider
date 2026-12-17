/**
 * As fotos dos itens da Store, preparadas no navegador antes do envio: o painel recorta em 4:3 no
 * enquadramento que a equipe escolhe e gera um JPEG em cada largura, com a orientação da câmera aplicada e
 * sem ampliar (ampliar só borra). O servidor recebe só os JPEGs prontos.
 */

/**
 * As larguras de cada foto: o cartão, a miniatura e a galeria no celular (480) e a galeria no computador e
 * nas telas densas (1200). É o par de `ArquivosDaLoja.LARGURAS` no backend: mude as duas juntas, porque o
 * servidor espera exatamente estes dois arquivos (os campos `tamanho480` e `tamanho1200`).
 */
export const LARGURAS_DA_FOTO_DA_LOJA = [480, 1200] as const;

export type LarguraDaFoto = (typeof LARGURAS_DA_FOTO_DA_LOJA)[number];

/** O máximo de fotos por item (ArquivosDaLoja.MAXIMO_DE_FOTOS). */
export const MAXIMO_DE_FOTOS = 5;

/** A legenda: obrigatória, até 160 letras (LojaDoPainel). */
export const LEGENDA_MAXIMA = 160;

/** Deitada, 4 por 3: o cartão e a galeria do portal. */
export const PROPORCAO_DA_FOTO = 4 / 3;

/** Abaixo disso o recorte fica borrado até no cartão. */
const LARGURA_MINIMA = 640;
/** A partir daqui a galeria do computador fica nítida. */
export const LARGURA_IDEAL = LARGURAS_DA_FOTO_DA_LOJA[LARGURAS_DA_FOTO_DA_LOJA.length - 1];
const APROXIMACAO_MAXIMA = 3;
const TAMANHO_MAXIMO = 30 * 1024 * 1024;
/** O servidor aceita até 2,5 MB por tamanho: comprime mais se passar. */
const BYTES_MAXIMO = 2_300_000;
/** A cópia para enquadrar na tela (a foto inteira, mais leve que o original). */
const LADO_DA_PREVIA = 1600;

/** Uma foto aberta no navegador, pronta para enquadrar. */
export interface FotoAberta {
  bitmap: ImageBitmap;
  largura: number;
  altura: number;
  /** A foto inteira, já com a orientação da câmera, para a tela (URL.createObjectURL). */
  previa: string;
}

/** O enquadramento: o quanto aproximou (1 = o maior 4:3 que cabe) e o centro do recorte (0 a 1 da foto). */
export interface Enquadramento {
  zoom: number;
  x: number;
  y: number;
}

export const CENTRALIZADO: Enquadramento = { zoom: 1, x: 0.5, y: 0.5 };

/** O retângulo da foto original que vira a imagem 4:3. */
export interface Recorte {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export async function abrirFoto(arquivo: File): Promise<FotoAberta> {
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
    throw new Error('Não conseguimos abrir essa foto. Tente outra, em JPG, PNG ou WebP.');
  }
  const foto = { bitmap, largura: bitmap.width, altura: bitmap.height };
  if (recorteBase(foto).largura < LARGURA_MINIMA) {
    bitmap.close();
    throw new Error(
      'A foto é pequena demais e ficaria borrada: use uma com pelo menos 640 × 480 pixels (o ideal é 1.600 × 1.200 ou maior).',
    );
  }
  try {
    return { ...foto, previa: URL.createObjectURL(await jpegInteiro(bitmap)) };
  } catch (e) {
    bitmap.close();
    throw e;
  }
}

export function fecharFoto(foto: FotoAberta | null): void {
  if (!foto) return;
  foto.bitmap.close();
  URL.revokeObjectURL(foto.previa);
}

/** O maior 4:3 que cabe na foto. */
function recorteBase(foto: { largura: number; altura: number }): {
  largura: number;
  altura: number;
} {
  return foto.largura / foto.altura > PROPORCAO_DA_FOTO
    ? { largura: foto.altura * PROPORCAO_DA_FOTO, altura: foto.altura }
    : { largura: foto.largura, altura: foto.largura / PROPORCAO_DA_FOTO };
}

/** O quanto dá para aproximar sem o recorte ficar mais estreito que o mínimo (até 3 vezes). */
export function zoomMaximo(foto: { largura: number; altura: number }): number {
  return Math.max(1, Math.min(APROXIMACAO_MAXIMA, recorteBase(foto).largura / LARGURA_MINIMA));
}

/** O enquadramento dentro dos limites: a aproximação entre 1 e o máximo, e o recorte sem sair da foto. */
export function limitar(
  foto: { largura: number; altura: number },
  e: Enquadramento,
): Enquadramento {
  const zoom = Math.min(zoomMaximo(foto), Math.max(1, e.zoom));
  const base = recorteBase(foto);
  const meiaLargura = base.largura / zoom / 2 / foto.largura;
  const meiaAltura = base.altura / zoom / 2 / foto.altura;
  return {
    zoom,
    x: Math.min(1 - meiaLargura, Math.max(meiaLargura, e.x)),
    y: Math.min(1 - meiaAltura, Math.max(meiaAltura, e.y)),
  };
}

export function recorteDe(foto: { largura: number; altura: number }, e: Enquadramento): Recorte {
  const ok = limitar(foto, e);
  const base = recorteBase(foto);
  const largura = base.largura / ok.zoom;
  const altura = base.altura / ok.zoom;
  return {
    x: ok.x * foto.largura - largura / 2,
    y: ok.y * foto.altura - altura / 2,
    largura,
    altura,
  };
}

/** Os dois JPEGs do recorte, um em cada largura (a de 1200 fica menor se o recorte for mais estreito). */
export async function recortarFoto(
  foto: FotoAberta,
  e: Enquadramento,
): Promise<Record<LarguraDaFoto, Blob>> {
  const r = recorteDe(foto, e);
  const tamanhos = {} as Record<LarguraDaFoto, Blob>;
  for (const largura of LARGURAS_DA_FOTO_DA_LOJA) {
    const l = Math.min(largura, Math.round(r.largura));
    tamanhos[largura] = await jpeg(foto.bitmap, r, l, Math.round(l / PROPORCAO_DA_FOTO));
  }
  return tamanhos;
}

/** A foto inteira, reduzida, para enquadrar na tela. */
function jpegInteiro(bitmap: ImageBitmap): Promise<Blob> {
  const escala = Math.min(1, LADO_DA_PREVIA / Math.max(bitmap.width, bitmap.height));
  const largura = Math.max(1, Math.round(bitmap.width * escala));
  const altura = Math.max(1, Math.round(bitmap.height * escala));
  return jpeg(
    bitmap,
    { x: 0, y: 0, largura: bitmap.width, altura: bitmap.height },
    largura,
    altura,
  );
}

async function jpeg(
  bitmap: ImageBitmap,
  r: Recorte,
  largura: number,
  altura: number,
): Promise<Blob> {
  const tela = document.createElement('canvas');
  tela.width = largura;
  tela.height = altura;
  const ctx = tela.getContext('2d');
  if (!ctx)
    throw new Error('Seu navegador não conseguiu preparar a foto. Tente em outro navegador.');
  // Fundo branco: um PNG com transparência não vira preto no JPEG.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, largura, altura);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, r.x, r.y, r.largura, r.altura, 0, 0, largura, altura);
  for (const qualidade of [0.86, 0.78, 0.7, 0.62]) {
    const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', qualidade));
    if (!blob)
      throw new Error('Seu navegador não conseguiu preparar a foto. Tente em outro navegador.');
    if (blob.size <= BYTES_MAXIMO) return blob;
  }
  throw new Error('A foto ficou pesada demais mesmo comprimida. Escolha outra.');
}
