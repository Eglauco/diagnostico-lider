/**
 * Uma foto preparada no navegador antes do envio: o painel a recorta na proporção exata do lugar em que ela aparece, no enquadramento que a
 * equipe escolhe, e gera um JPEG em cada largura, com a orientação da câmera aplicada e sem ampliar (ampliar só borra). O servidor recebe só
 * os JPEGs prontos. Quem usa: as fotos dos itens da Loja e as imagens dos conteúdos.
 */

/** O que o lugar pede de uma foto. */
export interface MedidaDoRecorte {
  /** A largura dividida pela altura. */
  proporcao: number;
  /** A menor largura do recorte: abaixo dela, a foto fica borrada até no celular. */
  minima: number;
  /** A largura com que ela fica nítida na maior tela em que aparece. */
  ideal: number;
}

/** Uma foto pronta para recortar. */
export interface Foto {
  bitmap: ImageBitmap;
  largura: number;
  altura: number;
  medida: MedidaDoRecorte;
}

/** Uma foto pronta para enquadrar na tela. */
export interface FotoAberta extends Foto {
  /** A foto inteira, já com a orientação da câmera (URL.createObjectURL). */
  previa: string;
}

/** O enquadramento: o quanto aproximou (1 = o maior recorte que cabe) e o centro do recorte (0 a 1 da foto). */
export interface Enquadramento {
  zoom: number;
  x: number;
  y: number;
}

export const CENTRALIZADO: Enquadramento = { zoom: 1, x: 0.5, y: 0.5 };

/** O retângulo da foto original que vira a imagem. */
export interface Recorte {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

const APROXIMACAO_MAXIMA = 3;
const TAMANHO_MAXIMO = 30 * 1024 * 1024;
/** O servidor aceita até 2,5 MB por tamanho: comprime mais se passar. */
const BYTES_MAXIMO = 2_300_000;
/** A cópia para enquadrar na tela (a foto inteira, mais leve que o original). */
const LADO_DA_PREVIA = 1600;

const NAO_PREPAROU = 'Seu navegador não conseguiu preparar a foto. Tente em outro navegador.';

export async function lerFoto(arquivo: File): Promise<ImageBitmap> {
  if (arquivo.type && !arquivo.type.startsWith('image/')) {
    throw new Error('Escolha uma foto (JPG, PNG ou WebP).');
  }
  if (arquivo.size > TAMANHO_MAXIMO) {
    throw new Error('A foto passa de 30 MB. Escolha outra.');
  }
  try {
    return await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Não conseguimos abrir essa foto. Tente outra, em JPG, PNG ou WebP.');
  }
}

/** A foto lida, para um lugar. Recusa a que ficaria borrada nele. */
export function fotoPara(bitmap: ImageBitmap, medida: MedidaDoRecorte): Foto {
  const foto = { bitmap, largura: bitmap.width, altura: bitmap.height, medida };
  if (recorteBase(foto).largura < medida.minima - 0.5) {
    const lado = (largura: number) => `${largura} × ${Math.round(largura / medida.proporcao)}`;
    throw new Error(
      `A foto é pequena demais e ficaria borrada: use uma com pelo menos ${lado(medida.minima)} pixels (o ideal é ${lado(medida.ideal)}).`,
    );
  }
  return foto;
}

export async function abrirFoto(arquivo: File, medida: MedidaDoRecorte): Promise<FotoAberta> {
  const bitmap = await lerFoto(arquivo);
  try {
    return await comPrevia(fotoPara(bitmap, medida));
  } catch (e) {
    bitmap.close();
    throw e;
  }
}

export async function comPrevia(foto: Foto): Promise<FotoAberta> {
  return { ...foto, previa: URL.createObjectURL(await jpegInteiro(foto.bitmap)) };
}

export function fecharFoto(foto: FotoAberta | null): void {
  if (!foto) return;
  foto.bitmap.close();
  URL.revokeObjectURL(foto.previa);
}

/** O maior recorte, na proporção do lugar, que cabe na foto. */
function recorteBase({ largura, altura, medida: { proporcao } }: Omit<Foto, 'bitmap'>): {
  largura: number;
  altura: number;
} {
  return largura / altura > proporcao
    ? { largura: altura * proporcao, altura }
    : { largura, altura: largura / proporcao };
}

/** O quanto dá para aproximar sem o recorte ficar mais estreito que o mínimo (até 3 vezes). */
export function zoomMaximo(foto: Omit<Foto, 'bitmap'>): number {
  return Math.max(1, Math.min(APROXIMACAO_MAXIMA, recorteBase(foto).largura / foto.medida.minima));
}

/** O enquadramento dentro dos limites: a aproximação entre 1 e o máximo, e o recorte sem sair da foto. */
export function limitar(foto: Omit<Foto, 'bitmap'>, e: Enquadramento): Enquadramento {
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

export function recorteDe(foto: Omit<Foto, 'bitmap'>, e: Enquadramento): Recorte {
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

/** Um JPEG do recorte em cada largura (menor que ela, se o recorte for mais estreito). */
export async function recortarFoto<L extends number>(
  foto: Foto,
  e: Enquadramento,
  larguras: readonly L[],
): Promise<Record<L, Blob>> {
  const r = recorteDe(foto, e);
  const tamanhos = {} as Record<L, Blob>;
  for (const largura of larguras) {
    const l = Math.min(largura, Math.round(r.largura));
    tamanhos[largura] = await jpeg(foto.bitmap, r, l, Math.round(l / foto.medida.proporcao));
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
  if (!ctx) throw new Error(NAO_PREPAROU);
  // Fundo branco: um PNG com transparência não vira preto no JPEG.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, largura, altura);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, r.x, r.y, r.largura, r.altura, 0, 0, largura, altura);
  for (const qualidade of [0.86, 0.78, 0.7, 0.62]) {
    const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, 'image/jpeg', qualidade));
    if (!blob) throw new Error(NAO_PREPAROU);
    if (blob.size <= BYTES_MAXIMO) return blob;
  }
  throw new Error('A foto ficou pesada demais mesmo comprimida. Escolha outra.');
}
