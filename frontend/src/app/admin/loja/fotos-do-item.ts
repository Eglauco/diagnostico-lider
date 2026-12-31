import { MedidaDoRecorte } from '../recorte/recortar-foto';

/**
 * As larguras de cada foto de um item da Loja: o cartão, a miniatura e a galeria no celular (480) e a galeria
 * no computador e nas telas densas (1200). É o par de `ArquivosDaLoja.LARGURAS` no backend: mude as duas
 * juntas, porque o servidor espera exatamente estes dois arquivos (os campos `tamanho480` e `tamanho1200`).
 */
export const LARGURAS_DA_FOTO_DA_LOJA = [480, 1200] as const;

export type LarguraDaFoto = (typeof LARGURAS_DA_FOTO_DA_LOJA)[number];

/** O máximo de fotos por item (ArquivosDaLoja.MAXIMO_DE_FOTOS). */
export const MAXIMO_DE_FOTOS = 5;

/** A legenda: obrigatória, até 160 letras (LojaDoPainel). */
export const LEGENDA_MAXIMA = 160;

/** Deitada, 4 por 3: o cartão e a galeria do portal. */
export const MEDIDA_DA_FOTO: MedidaDoRecorte = {
  proporcao: 4 / 3,
  minima: 640,
  ideal: LARGURAS_DA_FOTO_DA_LOJA[LARGURAS_DA_FOTO_DA_LOJA.length - 1],
};
