import { ImageLoaderConfig } from '@angular/common';
import { computed, Directive, input } from '@angular/core';

/** Uma imagem enviada no painel (capa de conteúdo ou foto de mentor), como o catálogo entrega. */
export interface ImagemDoCatalogo {
  chave: string;
  /** Largura → endereço (no S3, já assinado). */
  urls: Record<number, string>;
  largura: number;
  altura: number;
  /** O ponto de foco, de 0 a 100: o que não pode sair do recorte. */
  focoX: number;
  focoY: number;
}

interface Registrada {
  tamanhos: [largura: number, url: string][];
  proporcao: number;
  foco: string;
}

/** As imagens do catálogo, pela chave ("arquivo:capa-15-v2"). O catálogo registra antes de mostrar. */
const REGISTRO = new Map<string, Registrada>();

/**
 * Guarda as imagens do catálogo e, com o documento, já abre a conexão com o lugar de onde elas vêm
 * (o bucket): a primeira capa ou foto da página chega mais cedo, sobretudo no celular.
 */
export function registrarImagens(lista: ImagemDoCatalogo[], documento?: Document): void {
  const origens = new Set<string>();
  for (const imagem of lista) {
    const tamanhos = Object.entries(imagem.urls)
      .map(([largura, url]): [number, string] => [Number(largura), url])
      .sort((a, b) => a[0] - b[0]);
    if (!tamanhos.length) continue;
    REGISTRO.set(imagem.chave, {
      tamanhos,
      proporcao: imagem.altura > 0 ? imagem.largura / imagem.altura : 16 / 9,
      foco: `${imagem.focoX}% ${imagem.focoY}%`,
    });
    const origem = origemDe(tamanhos[0][1]);
    if (origem?.startsWith('https://')) origens.add(origem);
  }
  if (documento) for (const origem of origens) preconectarA(documento, origem);
}

/** "https://bucket…/pasta/foto.jpg?…" → "https://bucket…" (URL.parse ainda falta em iPhones mais antigos). */
function origemDe(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

const chaveDe = (src: string) => src.split('?')[0];

/** O "object-position" de uma imagem enviada no painel (nulo nas outras). */
export function focoDaFoto(src: string | null | undefined): string | null {
  return src ? (REGISTRO.get(chaveDe(src))?.foco ?? null) : null;
}

/** As fotos e os vídeos do portal vêm de fora: a conexão já abre antes da primeira imagem. */
export function preconectar(documento: Document): void {
  for (const origem of ['https://images.unsplash.com', 'https://videos.pexels.com']) preconectarA(documento, origem);
}

function preconectarA(documento: Document, origem: string): void {
  if (documento.head.querySelector(`link[rel="preconnect"][href="${origem}"]`)) return;
  const link = documento.createElement('link');
  link.rel = 'preconnect';
  link.href = origem;
  documento.head.append(link);
}

/** Uma imagem transparente, para quando a chave ainda não está no registro (não quebra a tela). */
const VAZIA = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

/**
 * Carregador do NgOptimizedImage para o portal, pelo começo do endereço:
 * - "arquivo:…": as imagens enviadas no painel, no menor tamanho que cobre a tela. Num recorte mais
 *   estreito que a foto (o pôster 7:10 de uma capa 16:9), pede uma maior, porque o recorte usa a altura.
 * - "photo-…": as fotos de exemplo, do Unsplash no tamanho certo (aceita os parâmetros do imgix).
 * - miniaturas do Vimeo: troca o tamanho no próprio endereço.
 * - o resto (o logo em public/) passa direto.
 */
export function carregarImagem(config: ImageLoaderConfig): string {
  const { src, width } = config;
  if (src.startsWith('arquivo:')) {
    const imagem = REGISTRO.get(chaveDe(src));
    if (!imagem) return VAZIA;
    const ar = new URLSearchParams(src.split('?')[1] ?? '').get('ar');
    const [a, b] = (ar ?? '').split(':').map(Number);
    const recorte = a && b ? a / b : imagem.proporcao;
    const precisa = Math.ceil((width ?? 960) * Math.max(1, imagem.proporcao / recorte));
    const escolhido = imagem.tamanhos.find(([largura]) => largura >= precisa) ?? imagem.tamanhos[imagem.tamanhos.length - 1];
    return escolhido[1];
  }
  if (src.includes('vimeocdn.com/video/')) {
    return src.replace(/-d_\d+(x\d+)?/, `-d_${Math.min(1920, width ?? 640)}`);
  }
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

/**
 * Põe o ponto de foco de uma imagem enviada no painel no recorte (object-position): a mesma capa
 * aparece em 16:9, 21:9 e 7:10 sem cortar o rosto. Nas fotos de exemplo, não faz nada.
 */
@Directive({
  selector: 'img[focoDe]',
  host: { '[style.object-position]': 'posicao()' },
})
export class FocoDaFoto {
  readonly focoDe = input.required<string | null | undefined>();
  protected readonly posicao = computed(() => focoDaFoto(this.focoDe()));
}
