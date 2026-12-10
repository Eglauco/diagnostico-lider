/**
 * A curva da carreira: sobe, estabiliza no platô e, se nada muda, começa a cair.
 * Mesmas funções do backend (CurvaCarreira.java). Se mudar aqui, mude lá também,
 * para a tela e o PDF mostrarem o mesmo desenho.
 */

const ALTURA_MAXIMA = 1.25;
const T_INDICE_100 = 0.28;
const T_INDICE_0 = 0.92;
const AMOSTRAS = 96;

export function alturaNaCurva(t: number): number {
  const subida = 1 / (1 + Math.exp(-11 * (t - 0.3)));
  const queda = t > 0.66 ? ((t - 0.66) / 0.34) ** 2 * 0.42 : 0;
  return subida - queda;
}

export function alturaNaProximaCurva(t: number): number {
  return 0.55 + 0.68 / (1 + Math.exp(-13 * (t - 0.8)));
}

/** Índice alto fica na subida; índice baixo, depois do platô, já perdendo altura. */
export function posicaoNaCurva(indice: number): number {
  return T_INDICE_0 - (indice / 100) * (T_INDICE_0 - T_INDICE_100);
}

export interface Ponto {
  x: number;
  y: number;
}

export interface GeometriaCurva {
  largura: number;
  altura: number;
  base: number;
  margemX: number;
  curva: string;
  proximaCurva: string;
  area: string;
  x: (t: number) => number;
  ponto: (t: number) => Ponto;
  rotulos: { texto: string; x: number }[];
}

export function geometriaCurva(largura: number, altura: number): GeometriaCurva {
  const margemX = 8;
  const margemTopo = 14;
  const margemBase = 34;
  const base = altura - margemBase;
  const x = (t: number) => margemX + t * (largura - 2 * margemX);
  const y = (v: number) => base - (v / ALTURA_MAXIMA) * (altura - margemTopo - margemBase);

  const caminho = (inicio: number, fim: number, f: (t: number) => number) =>
    Array.from({ length: AMOSTRAS + 1 }, (_, i) => {
      const t = inicio + ((fim - inicio) * i) / AMOSTRAS;
      return `${i === 0 ? 'M' : 'L'}${x(t).toFixed(1)} ${y(f(t)).toFixed(1)}`;
    }).join(' ');

  const curva = caminho(0, 1, alturaNaCurva);
  return {
    largura,
    altura,
    base,
    margemX,
    curva,
    proximaCurva: caminho(0.55, 1, alturaNaProximaCurva),
    area: `${curva} L${x(1).toFixed(1)} ${base} L${x(0).toFixed(1)} ${base} Z`,
    x,
    ponto: (t) => ({ x: x(t), y: y(alturaNaCurva(t)) }),
    rotulos: [
      { texto: 'Subida', x: x(0.24) },
      { texto: 'Platô', x: x(0.62) },
      { texto: 'Queda', x: x(0.91) },
    ],
  };
}

// ------------------------------------------------------------------ o grupo na curva

/** O índice dividido em 10 trechos: de 0 a 9, de 10 a 19, … e de 90 a 100. */
export const TRECHOS = 10;

/** Em que trecho (0 a 9) fica um índice. */
export function trechoDoIndice(indice: number): number {
  return Math.min(TRECHOS - 1, Math.max(0, Math.floor(indice / 10)));
}

/** "de 40 a 49", "de 90 a 100". */
export function textoDoTrecho(trecho: number): string {
  return `de ${trecho * 10} a ${trecho === TRECHOS - 1 ? 100 : trecho * 10 + 9}`;
}

/** O meio do trecho na curva (0–1). */
function posicaoDoTrecho(trecho: number): number {
  return posicaoNaCurva(trecho * 10 + 5);
}

const NUMERO = new Intl.NumberFormat('pt-BR');

/** "7", "1.250": o número que vai ao lado da bolinha. */
export function textoDaQuantidade(quantidade: number): string {
  return NUMERO.format(quantidade);
}

/** O espaço que um número ocupa (com uma folga em volta) numa fonte desse tamanho. */
export function tamanhoDoNumero(texto: string, fonte: number): Tamanho {
  let em = 0.4;
  for (const c of texto) em += c >= '0' && c <= '9' ? 0.6 : 0.3;
  return { largura: em * fonte, altura: fonte };
}

export interface Tamanho {
  largura: number;
  altura: number;
}

/** Uma bolinha: todos os líderes de um trecho do índice, em cima da curva. */
export interface Bolinha extends Ponto {
  /** De 0 (índice de 0 a 9) a 9 (de 90 a 100). */
  trecho: number;
  quantidade: number;
  r: number;
}

export interface MedidasDasBolinhas {
  /** A menor bolinha: abaixo disso ela para de diminuir, para continuar visível. */
  minimo: number;
  /** A maior bolinha, quando sobra espaço em volta dela. */
  maximo: number;
  /** O vão mínimo entre duas bolinhas. */
  vao: number;
}

/**
 * Medidas proporcionais à distância entre o meio de dois trechos vizinhos. A maior bolinha tem o
 * mesmo teto num grupo de 5 ou de 5 mil líderes (um grupo pequeno não ganha bolinhas gigantes) e
 * respeita a altura do desenho, para o número ainda caber em cima dela.
 */
export function medidasDasBolinhas(g: GeometriaCurva): MedidasDasBolinhas {
  const espaco = g.x(posicaoDoTrecho(0)) - g.x(posicaoDoTrecho(1));
  return { minimo: 0.18 * espaco, maximo: Math.min(0.55 * espaco, 0.12 * g.altura), vao: 0.15 * espaco };
}

/**
 * O grupo na curva, seja de 5 ou de 10 mil líderes: uma bolinha por trecho do índice, em cima do
 * traço, no meio do trecho, com a área proporcional à quantidade de líderes. A maior fica com o maior
 * raio que couber sem encostar nas vizinhas; nenhuma fica menor que o mínimo (o número ao lado,
 * de rotularBolinhas, diz quantos são). Trecho vazio não tem bolinha.
 * É a mesma conta do PDF (CurvaCarreira.bolinhas): mude as duas juntas.
 */
export function bolinhasNaCurva(quantidades: readonly number[], g: GeometriaCurva, medidas: MedidasDasBolinhas): Bolinha[] {
  const maior = Math.max(0, ...quantidades);
  const cheias = quantidades.flatMap((quantidade, trecho) =>
    quantidade > 0 ? [{ trecho, quantidade, ...g.ponto(posicaoDoTrecho(trecho)) }] : [],
  );
  const raio = (quantidade: number, escala: number) => Math.max(medidas.minimo, escala * Math.sqrt(quantidade / maior));
  const encostam = (escala: number) =>
    cheias.some((a, i) =>
      cheias.some(
        (b, j) => j > i && Math.hypot(a.x - b.x, a.y - b.y) < raio(a.quantidade, escala) + raio(b.quantidade, escala) + medidas.vao,
      ),
    );
  let escala = medidas.maximo;
  while (escala > medidas.minimo && encostam(escala)) escala *= 0.97;
  return cheias.map((b) => ({ ...b, r: raio(b.quantidade, escala) }));
}

/**
 * Onde vai o número de cada bolinha (o centro do texto, na ordem das bolinhas): colado nela, do lado
 * de fora da curva. Se ali ele esbarrar em outro número, numa bolinha, no traço ou na borda do
 * desenho, vai para o lado de dentro e depois um pouco mais longe. A fila anda da esquerda para a
 * direita: quando os números são largos (milhares), eles se alternam em cima e embaixo do traço.
 * É a mesma conta do PDF (CurvaCarreira.rotular), que ainda desvia da etiqueta da média.
 */
export function rotularBolinhas(
  bolinhas: readonly Bolinha[],
  tamanhos: readonly Tamanho[],
  g: GeometriaCurva,
  { vao, traco }: { vao: number; traco: number },
): Ponto[] {
  const linha = Array.from({ length: AMOSTRAS + 1 }, (_, i) => g.ponto(i / AMOSTRAS));
  const tomadas: Caixa[] = [];
  const centros: Ponto[] = new Array(bolinhas.length);
  const fila = bolinhas.map((_, i) => i).sort((a, b) => bolinhas[a].x - bolinhas[b].x);
  for (const i of fila) {
    const b = bolinhas[i];
    const { largura, altura } = tamanhos[i];
    let melhor: { centro: Ponto; caixa: Caixa; esbarros: number } | null = null;
    for (const centro of lugaresDoNumero(b, normalNaCurva(g, posicaoDoTrecho(b.trecho)), largura, altura, vao)) {
      const caixa = { x: centro.x - largura / 2, y: centro.y - altura / 2, largura, altura };
      const esbarros = esbarrosDoNumero(caixa, g, linha, bolinhas, tomadas, vao, traco);
      if (!melhor || esbarros < melhor.esbarros) melhor = { centro, caixa, esbarros };
      if (!esbarros) break;
    }
    centros[i] = melhor!.centro;
    tomadas.push(melhor!.caixa);
  }
  return centros;
}

interface Caixa extends Tamanho {
  x: number;
  y: number;
}

/** A normal da curva em t, apontando para fora (para cima). */
function normalNaCurva(g: GeometriaCurva, t: number): Ponto {
  const a = g.ponto(t - 0.002);
  const b = g.ponto(t + 0.002);
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: (b.y - a.y) / d, y: (a.x - b.x) / d };
}

/** Os lugares que o número tenta, na ordem: fora da curva, dentro, acima e abaixo; cada volta, uma fileira mais longe. */
function lugaresDoNumero(b: Bolinha, normal: Ponto, largura: number, altura: number, vao: number): Ponto[] {
  const direcoes = [normal, { x: -normal.x, y: -normal.y }, { x: 0, y: -1 }, { x: 0, y: 1 }];
  const lugares: Ponto[] = [];
  for (let fileira = 0; fileira < 4; fileira++) {
    for (const d of direcoes) {
      // Até a borda da caixa do número, na direção d (para a caixa não encostar na bolinha).
      const alcance = (Math.abs(d.x) * largura) / 2 + (Math.abs(d.y) * altura) / 2;
      const distancia = b.r + vao + alcance + fileira * (altura + vao);
      lugares.push({ x: b.x + d.x * distancia, y: b.y + d.y * distancia });
    }
  }
  return lugares;
}

/** Em quanta coisa a caixa do número esbarra (a borda pesa mais: o número sairia cortado). */
function esbarrosDoNumero(
  caixa: Caixa,
  g: GeometriaCurva,
  linha: readonly Ponto[],
  bolinhas: readonly Bolinha[],
  tomadas: readonly Caixa[],
  vao: number,
  traco: number,
): number {
  let esbarros = 0;
  if (caixa.x < 0 || caixa.x + caixa.largura > g.largura || caixa.y < 0 || caixa.y + caixa.altura > g.base - 2) esbarros += 3;
  for (const b of bolinhas) if (distanciaAteACaixa(caixa, b) < b.r + vao / 2) esbarros += 2;
  for (const t of tomadas) if (sobrepoem(caixa, t, vao / 2)) esbarros += 2;
  if (cruzaALinha(linha, caixa, traco / 2 + vao / 2)) esbarros += 2;
  return esbarros;
}

function distanciaAteACaixa(c: Caixa, p: Ponto): number {
  const dx = Math.max(c.x - p.x, 0, p.x - (c.x + c.largura));
  const dy = Math.max(c.y - p.y, 0, p.y - (c.y + c.altura));
  return Math.hypot(dx, dy);
}

function sobrepoem(a: Caixa, b: Caixa, folga: number): boolean {
  return a.x < b.x + b.largura + folga && b.x < a.x + a.largura + folga && a.y < b.y + b.altura + folga && b.y < a.y + a.altura + folga;
}

/** Algum trecho da curva passa pela caixa (aumentada da folga)? */
function cruzaALinha(linha: readonly Ponto[], c: Caixa, folga: number): boolean {
  const x0 = c.x - folga;
  const y0 = c.y - folga;
  const x1 = c.x + c.largura + folga;
  const y1 = c.y + c.altura + folga;
  for (let i = 1; i < linha.length; i++) {
    if (segmentoCruza(linha[i - 1], linha[i], x0, y0, x1, y1)) return true;
  }
  return false;
}

/** O segmento a–b passa pelo retângulo (x0, y0)–(x1, y1)? (recorte de Liang–Barsky) */
function segmentoCruza(a: Ponto, b: Ponto, x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const p = [-dx, dx, -dy, dy];
  const q = [a.x - x0, x1 - a.x, a.y - y0, y1 - a.y];
  let entra = 0;
  let sai = 1;
  for (let k = 0; k < 4; k++) {
    if (p[k] === 0) {
      if (q[k] < 0) return false;
      continue;
    }
    const r = q[k] / p[k];
    if (p[k] < 0) {
      if (r > sai) return false;
      entra = Math.max(entra, r);
    } else {
      if (r < entra) return false;
      sai = Math.min(sai, r);
    }
  }
  return true;
}
