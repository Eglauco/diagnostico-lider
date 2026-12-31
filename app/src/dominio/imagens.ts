import { PixelRatio } from 'react-native';

import { API, cabecalhoDeAcesso } from '@/api/cliente';
import type { ImagemDoCatalogo } from '@/api/tipos';

interface Registrada {
  tamanhos: [largura: number, url: string][];
  proporcao: number;
  focoX: number;
  focoY: number;
}

/** As imagens do catálogo pela chave ("arquivo:capa-15-v2"). O catálogo registra a cada leitura. */
const REGISTRO = new Map<string, Registrada>();

export function registrarImagens(lista: ImagemDoCatalogo[]): void {
  for (const imagem of lista) {
    const tamanhos = Object.entries(imagem.urls)
      .map(([largura, url]): [number, string] => [Number(largura), url])
      .sort((a, b) => a[0] - b[0]);
    if (!tamanhos.length) continue;
    REGISTRO.set(imagem.chave, {
      tamanhos,
      proporcao: imagem.altura > 0 ? imagem.largura / imagem.altura : 16 / 9,
      focoX: imagem.focoX,
      focoY: imagem.focoY,
    });
  }
}

const chaveDe = (src: string) => src.split('?')[0];

export interface Fonte {
  uri: string;
  /**
   * A chave do cache: os endereços da S3 vêm assinados e mudam a cada leitura do catálogo, e o expo-image guarda pela
   * URI. Com a chave e a largura (a chave já muda quando a imagem muda: "capa-15-v2"), a capa baixa uma vez só.
   */
  cacheKey: string;
  /** O token, nas imagens que só a pessoa conectada vê (a foto de perfil: /api/portal/...). */
  headers?: Record<string, string>;
}

/**
 * O endereço de uma imagem do catálogo para o tamanho na tela: a menor largura que cobre a área (em pixels do
 * aparelho). Num recorte mais estreito que a foto (o cartaz 5:7 tirado de um cartão 16:9), pede uma maior, porque o recorte
 * usa a altura. Os endereços relativos (a foto de perfil, /api/portal/...) ganham o endereço da API.
 */
export function fonteDaImagem(src: string | null | undefined, larguraNaTela: number, recorte?: number): Fonte | null {
  if (!src) return null;
  if (!src.startsWith('arquivo:')) {
    if (src.startsWith('/')) return { uri: API + src, cacheKey: API + src, headers: cabecalhoDeAcesso() };
    // Um endereço da S3 (a foto do mentor) vem assinado e muda a cada leitura: a chave é o arquivo, sem a assinatura.
    return { uri: src, cacheKey: chaveDe(src) };
  }
  const imagem = REGISTRO.get(chaveDe(src));
  if (!imagem) return null;
  const proporcaoDoRecorte = recorte ?? imagem.proporcao;
  const precisa = Math.ceil(
    PixelRatio.getPixelSizeForLayoutSize(larguraNaTela) * Math.max(1, imagem.proporcao / proporcaoDoRecorte),
  );
  const [largura, uri] = imagem.tamanhos.find(([l]) => l >= precisa) ?? imagem.tamanhos[imagem.tamanhos.length - 1];
  return { uri, cacheKey: `${chaveDe(src)}@${largura}` };
}

/** "50% 20%" (o foco da foto de um mentor), no formato do contentPosition do expo-image. */
export function posicaoDe(foco: string | null | undefined): { left: `${number}%`; top: `${number}%` } | 'center' {
  const [, x, y] = /^(\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/.exec(foco?.trim() ?? '') ?? [];
  return x && y ? { left: `${Number(x)}%`, top: `${Number(y)}%` } : 'center';
}

/** O ponto de foco (o que não pode sair do recorte), no formato do contentPosition do expo-image. */
export function focoDa(src: string | null | undefined): { left: `${number}%`; top: `${number}%` } | 'center' {
  const imagem = src ? REGISTRO.get(chaveDe(src)) : undefined;
  return imagem ? { left: `${imagem.focoX}%`, top: `${imagem.focoY}%` } : 'center';
}
