/** Contagens com ponto de milhar ("10.000"), como no site (frontend/src/app/compartilhado/formatos.ts). */
const MILHAR = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export const numero = (n: number) => MILHAR.format(n);

/** "1 conteúdo", "3 conteúdos" (com o ponto de milhar). */
export const contagem = (n: number, singular: string, plural: string) => `${numero(n)} ${n === 1 ? singular : plural}`;

/** O tempo de um vídeo: "0:17", "12:05" ou "1:02:09". */
export const formatarTempo = (segundos: number) => {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
