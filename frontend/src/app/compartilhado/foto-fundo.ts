/**
 * Como a foto da empresa aparece: cortada para caber (object-fit: cover) com o ponto de foco sempre à vista, e um
 * véu por cima, para o texto branco continuar legível com qualquer foto. Desde 21/12/2026 só a apresentação para a
 * diretoria usa a foto (as telas do RH saíram com o Portal do Gestor); a prévia do painel segue a mesma conta.
 */

const mistura = (cor: string, quanto: number) => `color-mix(in oklab, ${cor} ${quanto}%, transparent)`;

/**
 * O véu da capa da apresentação (o mesmo de .ap-veu-capa em apresentacao/tela-base.css): forte à esquerda, onde
 * fica o título, e embaixo; a foto respira à direita. fundo: a cor das telas (a tinta da marca, mais funda).
 */
export function veuDaApresentacao(fundo: string): string {
  return [
    `linear-gradient(90deg, ${mistura(fundo, 96)} 0%, ${mistura(fundo, 80)} 42%, ${mistura(fundo, 34)} 100%)`,
    `linear-gradient(0deg, ${fundo} 0%, transparent 48%)`,
    `linear-gradient(180deg, ${mistura(fundo, 70)} 0%, transparent 26%)`,
  ].join(', ');
}

/** "30% 45%": o ponto de foco como object-position. */
export function posicaoDaFoto(f: { focoX: number; focoY: number }): string {
  return `${f.focoX}% ${f.focoY}%`;
}
