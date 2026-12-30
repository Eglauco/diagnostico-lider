import { SITE } from '@/api/cliente';

import type { Video } from './catalogo';

/** Qual vídeo, para a página do player: quem o toca, o código, a chave e quantos segundos ele tem no nosso cadastro. */
export function qualVideo({ provedor, id, chave }: Video, segundos = 0) {
  return { em: provedor, v: id, h: chave ?? '', d: segundos };
}

/** A página do player (frontend/src/player-do-app/pagina.ts), com o que ela abre no hash. O que estiver vazio não vai. */
export function paginaDoPlayer(abre: Record<string, string | number | boolean>): string {
  const cheios = Object.entries(abre).filter(([, valor]) => valor);
  const hash = new URLSearchParams(cheios.map(([nome, valor]) => [nome, valor === true ? '1' : String(valor)]));
  return `${SITE}/player-do-app.html#${hash}`;
}
