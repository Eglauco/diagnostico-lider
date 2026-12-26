/** O que este aparelho e esta rede aguentam. Lido uma vez, no navegador. */
export interface Aparelho {
  /** A pessoa pediu menos movimento no sistema: nada anda sozinho nem com a rolagem. */
  semMovimento: boolean;
  /** Economia de dados ligada ou rede lenta: ficam as fotos, sem os filmes. */
  economia: boolean;
}

let lido: Aparelho | undefined;

export function lerAparelho(): Aparelho {
  if (lido) return lido;
  const rede = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } })
    .connection;
  return (lido = {
    semMovimento: matchMedia('(prefers-reduced-motion: reduce)').matches,
    economia: !!rede?.saveData || /2g|3g/.test(rede?.effectiveType ?? ''),
  });
}

/** Um endereço dos arquivos do build ("./media/…" ou "media/…"), a partir da raiz do site. */
export const daRaiz = (url: string): string =>
  /^(\/|https?:)/.test(url) ? url : `/${url.replace(/^\.?\//, '')}`;

export const entre = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
/** De 0 a 1 enquanto x vai de a até b, com começo e fim suaves. */
export const suave = (x: number, a: number, b: number): number => {
  const t = entre((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** De 0 a 1 enquanto x vai de a até b, em linha reta. */
export const reto = (x: number, a: number, b: number): number => entre((x - a) / (b - a), 0, 1);
export const mistura = (a: number, b: number, t: number): number => a + (b - a) * t;
