/**
 * Escreve os valores do movimento direto em quem os usa. Postos na raiz da cena, eles passariam de pai para filho, e cada
 * quadro da rolagem recalcularia o estilo de tudo o que há nela. No CSS da cena, estas propriedades são registradas com
 * "inherits: false" (@property): o valor para no elemento. "onde" diz, para cada nome, o seletor de quem o usa.
 */
export function escritor<Nome extends string>(
  cena: HTMLElement,
  onde: Record<Nome, string>,
): (nome: Nome, valor: number) => void {
  const quem = {} as Record<Nome, (HTMLElement | SVGElement)[]>;
  for (const nome in onde) quem[nome] = [...cena.querySelectorAll<HTMLElement>(onde[nome])];
  const antes = new Map<Nome, string>();
  return (nome, valor) => {
    const novo = valor.toFixed(4);
    if (antes.get(nome) === novo) return;
    antes.set(nome, novo);
    for (const el of quem[nome]) el.style.setProperty(`--${nome}`, novo);
  };
}
