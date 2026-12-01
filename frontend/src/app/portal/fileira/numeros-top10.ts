/**
 * Os números do Top 10, desenhados com a Bricolage (largura normal, peso 800) num SVG de 70 × 100
 * (a metade esquerda do cartão 7:5; 1 unidade = 1% da altura; o cartaz começa em 70).
 *
 * Cada algarismo ocupa o espaço medido na referência (onde o contorno começa e termina): os de um
 * algarismo vão de ~15 a ~93 e passam uns 23 pontos por baixo do cartaz; o 1 sozinho só encosta
 * nele; no 10, o 1 vai de 10,7 a 46,2 e o 0, de 36,5 a 115,7, por cima do 1. A largura de cada
 * peça (textLength) foi calculada pelas medidas da fonte para o contorno caber nesse espaço, com
 * pouca deformação (escala de 0,89 a 1,04).
 *
 * O brilho cai com a posição (0,5 no 1º até 0,3 do 5º em diante), e o degradê vai do começo do
 * número até transparente a 73% da largura dele, por isso some junto do cartaz.
 */
export interface PecaDoNumero {
  texto: string;
  x: number;
  largura: number;
}

export interface NumeroDoTop {
  pecas: PecaDoNumero[];
  opacidade: number;
  /** Onde o degradê começa e onde fica transparente, em % da caixa do número. */
  degradeDe: number;
  degradeAte: number;
}

export const NUMEROS_DO_TOP: NumeroDoTop[] = [
  { pecas: [{ texto: '1', x: 32.09, largura: 41.37 }], opacidade: 0.5, degradeDe: 46.71, degradeAte: 86.99 },
  { pecas: [{ texto: '2', x: 17.81, largura: 76.24 }], opacidade: 0.45, degradeDe: 26.43, degradeAte: 104.34 },
  { pecas: [{ texto: '3', x: 18.92, largura: 71.61 }], opacidade: 0.4, degradeDe: 24.86, degradeAte: 102.87 },
  { pecas: [{ texto: '4', x: 14.48, largura: 84.91 }], opacidade: 0.35, degradeDe: 21.71, degradeAte: 109.69 },
  { pecas: [{ texto: '5', x: 16.71, largura: 78.18 }], opacidade: 0.3, degradeDe: 24.86, degradeAte: 105.07 },
  { pecas: [{ texto: '6', x: 15.2, largura: 78.42 }], opacidade: 0.3, degradeDe: 22.57, degradeAte: 103.84 },
  { pecas: [{ texto: '7', x: 20.52, largura: 70.76 }], opacidade: 0.3, degradeDe: 27.14, degradeAte: 104.84 },
  { pecas: [{ texto: '8', x: 15.28, largura: 77.72 }], opacidade: 0.3, degradeDe: 22.57, degradeAte: 103.2 },
  { pecas: [{ texto: '9', x: 14.62, largura: 79.22 }], opacidade: 0.3, degradeDe: 21.71, degradeAte: 102.34 },
  {
    pecas: [
      { texto: '1', x: 10.26, largura: 37.97 },
      { texto: '0', x: 35.85, largura: 80.48 },
    ],
    opacidade: 0.3,
    degradeDe: 15.29,
    degradeAte: 125.39,
  },
];
