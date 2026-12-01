import { ImageLoaderConfig } from '@angular/common';

/** As fotos e os vídeos do portal vêm de fora: a conexão já abre antes da primeira imagem. */
export function preconectar(documento: Document): void {
  for (const origem of ['https://images.unsplash.com', 'https://videos.pexels.com']) {
    if (documento.head.querySelector(`link[rel="preconnect"][href="${origem}"]`)) continue;
    const link = documento.createElement('link');
    link.rel = 'preconnect';
    link.href = origem;
    documento.head.append(link);
  }
}

/**
 * Carregador do NgOptimizedImage para o portal: as fotos do catálogo (photo-…) vêm do Unsplash no
 * tamanho certo para cada tela (o Unsplash aceita os parâmetros do imgix: w, ar, crop, fp-x…). O
 * resto, como o logo em public/, passa direto.
 */
export function carregarImagem(config: ImageLoaderConfig): string {
  const { src, width } = config;
  if (!src.startsWith('photo-')) return src;
  const [id, extras = ''] = src.split('?');
  const parametros = new URLSearchParams(extras);
  parametros.set('auto', 'format');
  if (!parametros.has('fit')) parametros.set('fit', 'crop');
  if (!parametros.has('crop')) parametros.set('crop', 'entropy');
  parametros.set('q', '72');
  parametros.set('w', String(width ?? 960));
  return `https://images.unsplash.com/${id}?${parametros}`;
}
