/**
 * Os Termos de uso. A versão vai no cadastro e no aceite de quem já tem conta. Ela se repete em
 * backend/.../portal/TermosDeUso.java e em frontend/src/app/compartilhado/termos.ts: mudam juntas.
 */
export const VERSAO_DOS_TERMOS = '2026-12-27';

/** A frase da caixa. O meio dela é o link que abre os Termos. */
export const FRASE_DA_CAIXA = {
  antes: 'Tenho 18 anos ou mais e li e aceito os ',
  link: 'Termos de uso',
  depois: ', com as regras da comunidade.',
} as const;

export const FALTA_MARCAR_PARA_CRIAR =
  'Para criar a conta, marque que você tem 18 anos ou mais e aceita os Termos de uso.';
export const FALTA_MARCAR = 'Marque que você tem 18 anos ou mais e aceita os Termos de uso.';
