export const SENHA_MINIMA = 8;

/** Sem caracteres que se confundem (0/O, 1/l/I): a senha costuma ser ditada ou copiada à mão. */
const ALFABETO = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function sortear(quantas: number): string {
  const numeros = crypto.getRandomValues(new Uint32Array(quantas));
  return Array.from(numeros, (n) => ALFABETO[n % ALFABETO.length]).join('');
}

/** Senha aleatória em três blocos de quatro (ex.: "k7Rm-x2Pq-9tWe"), ~70 bits. */
export function gerarSenha(): string {
  const letras = sortear(12);
  return `${letras.slice(0, 4)}-${letras.slice(4, 8)}-${letras.slice(8)}`;
}

/**
 * A das contas dos revisores das lojas: 14 letras e números, sem símbolo (o revisor digita num celular), sempre com maiúscula,
 * minúscula e número. ~80 bits.
 */
export function gerarSenhaDosRevisores(): string {
  let senha: string;
  do {
    senha = sortear(14);
  } while (!/[a-z]/.test(senha) || !/[A-Z]/.test(senha) || !/\d/.test(senha));
  return senha;
}
