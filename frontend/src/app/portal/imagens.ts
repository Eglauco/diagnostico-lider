import { ImageLoaderConfig } from '@angular/common';
import { computed, Directive, input } from '@angular/core';

/** Uma imagem enviada no painel (as de um conteúdo, a foto de um mentor), como o catálogo entrega. */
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

/**
 * O "object-position" que põe o ponto de foco no meio de um recorte bem mais estreito que a foto, que mostra só esta fração da largura
 * dela. Com o foco de sempre, um rosto na beirada da foto fica na beirada do recorte, e metade dele some.
 */
export function focoNoMeio(src: string | null | undefined, fracao: number): string | null {
  const foco = focoDaFoto(src);
  if (!foco || fracao >= 1) return foco;
  const [x, y] = foco.split(' ').map((n) => parseFloat(n) / 100);
  const doMeio = Math.min(1, Math.max(0, (x - fracao / 2) / (1 - fracao)));
  return `${Math.round(doMeio * 100)}% ${Math.round(y * 100)}%`;
}

/**
 * As capas dos conteúdos de exemplo do Desenvolvimento do painel ("arquivo:exemplo-{id}"): a do conteúdo publicado
 * com o mesmo id. Sem ele, a imagem fica vazia e o fundo do cartão aparece (nada vem de fora da S3).
 */
export function registrarExemplos(titulos: readonly { id: string; foto: string | null }[]): void {
  for (const t of titulos) {
    const real = t.foto ? REGISTRO.get(chaveDe(t.foto)) : undefined;
    if (real) REGISTRO.set(`arquivo:exemplo-${t.id}`, real);
  }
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
 *   estreito que a foto (o pôster 5:7 tirado de um cartão 16:9), pede uma maior, porque o recorte usa a altura.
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
  return src;
}

/**
 * Põe o ponto de foco de uma imagem enviada no painel no recorte (object-position): onde o espaço não tem a
 * proporção dela, o corte não passa pelo rosto.
 */
@Directive({
  selector: 'img[focoDe]',
  host: { '[style.object-position]': 'posicao()' },
})
export class FocoDaFoto {
  readonly focoDe = input.required<string | null | undefined>();
  protected readonly posicao = computed(() => focoDaFoto(this.focoDe()));
}
