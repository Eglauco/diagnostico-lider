import { Cargo } from './dados-da-comunidade';

/**
 * O perfil de cada líder na comunidade, como o do LinkedIn, mas com as regras do estudo da comunidade: o que o
 * próprio líder escreve (a linha do perfil, o "Sobre", o "Pergunte-me sobre" e a trajetória), o momento de
 * liderança que ele declara, as conversas e respostas dele e os certificados que ele escolheu mostrar. Nunca
 * aparecem a faixa da curva da carreira, a posição no ranking, o e-mail e o WhatsApp; na comunidade aberta, a
 * empresa também não. Não há mensagem direta nem contagem de seguidores ou de visitas.
 */

/** Quantos temas cabem no "Pergunte-me sobre". */
export const MAXIMO_DE_TEMAS = 5;

/** Quantos cargos cabem na trajetória (o servidor recusa mais). */
export const MAXIMO_DE_CARGOS = 10;

/** "2024 – hoje · 2 anos": o período de um cargo, com o tempo que durou. */
export function periodo(c: Cargo, anoAtual: number): string {
  const anos = (c.fim ?? anoAtual) - c.inicio;
  const tempo = anos <= 0 ? 'menos de 1 ano' : anos === 1 ? '1 ano' : `${anos} anos`;
  return `${c.inicio} – ${c.fim ?? 'hoje'} · ${tempo}`;
}

/** Os cargos do mais recente ao mais antigo (os atuais primeiro). */
export function emOrdem(cargos: readonly Cargo[]): Cargo[] {
  return [...cargos].sort((a, b) => (b.fim ?? 9999) - (a.fim ?? 9999) || b.inicio - a.inicio);
}
