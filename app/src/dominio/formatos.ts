/** Contagens com ponto de milhar ("10.000"), como no site (frontend/src/app/compartilhado/formatos.ts). */
const MILHAR = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

export const numero = (n: number) => MILHAR.format(n);

/** "1 conteúdo", "3 conteúdos" (com o ponto de milhar). */
export const contagem = (n: number, singular: string, plural: string) => `${numero(n)} ${n === 1 ? singular : plural}`;
