export const SENHA_MINIMA = 8;

/** Sem caracteres que se confundem (0/O, 1/l/I): a senha costuma ser ditada ou copiada à mão. */
const ALFABETO = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Senha aleatória em três blocos de quatro (ex.: "k7Rm-x2Pq-9tWe"), ~70 bits. */
export function gerarSenha(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  const letras = Array.from(bytes, (n) => ALFABETO[n % ALFABETO.length]).join('');
  return `${letras.slice(0, 4)}-${letras.slice(4, 8)}-${letras.slice(8)}`;
}
