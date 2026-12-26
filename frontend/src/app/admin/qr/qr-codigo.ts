import { correction, generate } from 'lean-qr';

import { SIMBOLO_MINIMO } from '../../compartilhado/desenho-da-marca';
import { TemaMarca } from '../../compartilhado/tema-marca';

/**
 * QR Code com a identidade do Diagnóstico: módulos em abeto, marcadores de canto
 * arredondados e o símbolo da marca no centro. A mesma geometria vira SVG (para a
 * gráfica, sem perder qualidade) e PNG (desenhado em canvas).
 */

export const COR_MODULO = '#0F2B26';

/** Cores do código: módulos escuros (leitura) e o ícone do centro (o fundo, o L e o A do símbolo). */
export interface CoresQr {
  modulo: string;
  fundo: string;
  tinta: string;
  luz: string;
}

/** As da marca: abeto, névoa e a luz do A (scripts/marca/desenho.mjs). */
export const CORES_PADRAO: CoresQr = { modulo: COR_MODULO, fundo: COR_MODULO, tinta: '#EDF2EF', luz: '#F2A65A' };

/**
 * Módulos na tinta da marca (escura, então a leitura não muda). Nas cores de uma empresa, o ícone do centro fica na cor principal dela e
 * o símbolo, de uma cor só, na do texto dos botões.
 */
export function coresDoQr(tema: TemaMarca): CoresQr {
  if (tema.tinta === COR_MODULO) return CORES_PADRAO;
  return { modulo: tema.tinta, fundo: tema.acao, tinta: tema.sobreAcao, luz: tema.sobreAcao };
}

/** O ícone de compartilhado/marca-da-lideranca.ts, numa caixa de 100 × 100: o quadrado e o símbolo no meio dele. */
export const ICONE = { lado: 100, raio: 27, x: 31.25, y: 12.5, escala: 0.75, L: SIMBOLO_MINIMO.L, A: SIMBOLO_MINIMO.A };

/** Fração da largura do código ocupada pelo símbolo. Com correção H (30%), fica folgado. */
const PROPORCAO_LOGO = 0.2;

export interface GeometriaQr {
  /** Largura total em módulos, já com a margem branca ao redor. */
  lado: number;
  /** Módulos de dados, como um único caminho (sem emendas entre quadrados). */
  modulos: string;
  /** Os três marcadores de canto (preencher com fill-rule evenodd). */
  marcadores: string;
  /** Onde fica o símbolo da marca, em módulos. */
  logo: { x: number; y: number; lado: number; escala: number } | null;
}

/** Quadrado arredondado como caminho SVG. */
function quadrado(x: number, y: number, lado: number, r: number): string {
  const f = (n: number) => +n.toFixed(3);
  return (
    `M${f(x + r)} ${f(y)}H${f(x + lado - r)}A${r} ${r} 0 0 1 ${f(x + lado)} ${f(y + r)}` +
    `V${f(y + lado - r)}A${r} ${r} 0 0 1 ${f(x + lado - r)} ${f(y + lado)}` +
    `H${f(x + r)}A${r} ${r} 0 0 1 ${f(x)} ${f(y + lado - r)}V${f(y + r)}A${r} ${r} 0 0 1 ${f(x + r)} ${f(y)}Z`
  );
}

/** Anel 7 × 7 com o miolo 3 × 3: o desenho que a câmera procura para achar o código. */
function marcador(x: number, y: number): string {
  return quadrado(x, y, 7, 2.2) + quadrado(x + 1, y + 1, 5, 1.4) + quadrado(x + 2, y + 2, 3, 0.9);
}

export function geometriaQr(texto: string, { margem = 4, logo = true } = {}): GeometriaQr {
  const qr = generate(texto, { minCorrectionLevel: correction.H });
  const n = qr.size;

  // Área livre no centro, sempre com número ímpar de módulos para ficar centralizada.
  let ladoLogo = logo ? Math.round(n * PROPORCAO_LOGO) : 0;
  if (ladoLogo > 0 && ladoLogo % 2 === 0) ladoLogo += 1;
  const inicioLogo = (n - ladoLogo) / 2;
  const reservado = (x: number, y: number) =>
    (x < 7 && y < 7) ||
    (x >= n - 7 && y < 7) ||
    (x < 7 && y >= n - 7) ||
    (ladoLogo > 0 && x >= inicioLogo && x < inicioLogo + ladoLogo && y >= inicioLogo && y < inicioLogo + ladoLogo);

  // Junta os módulos vizinhos de cada linha num retângulo só: caminho menor.
  const partes: string[] = [];
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (!qr.get(x, y) || reservado(x, y)) {
        x++;
        continue;
      }
      const inicio = x;
      while (x < n && qr.get(x, y) && !reservado(x, y)) x++;
      partes.push(`M${inicio + margem} ${y + margem}h${x - inicio}v1h${inicio - x}z`);
    }
  }

  const marcadores = [
    [0, 0],
    [n - 7, 0],
    [0, n - 7],
  ]
    .map(([x, y]) => marcador(x + margem, y + margem))
    .join('');

  // O símbolo fica meio módulo para dentro da área livre, com respiro branco.
  const ladoSimbolo = ladoLogo - 1;
  return {
    lado: n + 2 * margem,
    modulos: partes.join(''),
    marcadores,
    logo:
      ladoLogo > 0
        ? {
            x: inicioLogo + margem + 0.5,
            y: inicioLogo + margem + 0.5,
            lado: ladoSimbolo,
            escala: ladoSimbolo / ICONE.lado,
          }
        : null,
  };
}

/** Arquivo SVG completo, com fundo branco. */
/** Logomarca no centro do código (só a de proporção quase quadrada; a larga ficaria minúscula). */
export interface LogoQr {
  largura: number;
  altura: number;
}

export const logoCabeNoQr = (logo: LogoQr | null | undefined): logo is LogoQr =>
  !!logo && logo.largura <= logo.altura * 1.8 && logo.altura <= logo.largura * 1.8;

/** Onde a logo fica dentro da área livre do centro: cartão branco e a imagem com respiro. */
export function caixaDaLogo(area: NonNullable<GeometriaQr['logo']>, logo: LogoQr) {
  const respiro = area.lado * 0.12;
  const livre = area.lado - respiro * 2;
  const escala = Math.min(livre / logo.largura, livre / logo.altura);
  const largura = logo.largura * escala;
  const altura = logo.altura * escala;
  return { x: area.x + (area.lado - largura) / 2, y: area.y + (area.lado - altura) / 2, largura, altura };
}

export function svgDoQr(
  geo: GeometriaQr,
  tamanhoPx = 1024,
  cores: CoresQr = CORES_PADRAO,
  logo: (LogoQr & { href: string }) | null = null,
): string {
  const caixa = geo.logo && logoCabeNoQr(logo) ? caixaDaLogo(geo.logo, logo) : null;
  const simbolo = caixa && geo.logo && logo
    ? `<rect x="${geo.logo.x}" y="${geo.logo.y}" width="${geo.logo.lado}" height="${geo.logo.lado}" rx="${geo.logo.lado * 0.22}" fill="#FFFFFF"/>` +
      `<image href="${logo.href}" x="${+caixa.x.toFixed(3)}" y="${+caixa.y.toFixed(3)}" width="${+caixa.largura.toFixed(3)}" height="${+caixa.altura.toFixed(3)}" preserveAspectRatio="xMidYMid meet"/>`
    : geo.logo
    ? `<g transform="translate(${geo.logo.x} ${geo.logo.y}) scale(${+geo.logo.escala.toFixed(5)})">` +
      `<rect width="${ICONE.lado}" height="${ICONE.lado}" rx="${ICONE.raio}" fill="${cores.fundo}"/>` +
      `<g transform="translate(${ICONE.x} ${ICONE.y}) scale(${ICONE.escala})"><path d="${ICONE.L}" fill="${cores.tinta}"/><path d="${ICONE.A}" fill="${cores.luz}"/></g></g>`
    : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${geo.lado} ${geo.lado}" width="${tamanhoPx}" height="${tamanhoPx}">` +
    `<rect width="${geo.lado}" height="${geo.lado}" fill="#FFFFFF"/>` +
    `<path d="${geo.modulos}" fill="${cores.modulo}" shape-rendering="crispEdges"/>` +
    `<path d="${geo.marcadores}" fill="${cores.modulo}" fill-rule="evenodd"/>` +
    simbolo +
    `</svg>`
  );
}

/** Desenha o código (com o fundo branco e a margem) num quadrado de `tamanho` px. */
export function desenharQr(
  ctx: CanvasRenderingContext2D,
  geo: GeometriaQr,
  x: number,
  y: number,
  tamanho: number,
  cores: CoresQr = CORES_PADRAO,
  logo: (LogoQr & { fonte: CanvasImageSource }) | null = null,
) {
  const escala = tamanho / geo.lado;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(escala, escala);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, geo.lado, geo.lado);
  ctx.fillStyle = cores.modulo;
  ctx.fill(new Path2D(geo.modulos));
  ctx.fill(new Path2D(geo.marcadores), 'evenodd');
  if (geo.logo && logoCabeNoQr(logo)) {
    const caixa = caixaDaLogo(geo.logo, logo);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(geo.logo.x, geo.logo.y, geo.logo.lado, geo.logo.lado, geo.logo.lado * 0.22);
    ctx.fill();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(logo.fonte, caixa.x, caixa.y, caixa.largura, caixa.altura);
  } else if (geo.logo) {
    ctx.translate(geo.logo.x, geo.logo.y);
    ctx.scale(geo.logo.escala, geo.logo.escala);
    desenharIcone(ctx, cores);
  }
  ctx.restore();
}

/** O ícone da marca num quadrado de 100 x 100 (quem chama põe o lugar e o tamanho). */
export function desenharIcone(ctx: CanvasRenderingContext2D, cores: Omit<CoresQr, 'modulo'>) {
  ctx.fillStyle = cores.fundo;
  ctx.fill(new Path2D(quadrado(0, 0, ICONE.lado, ICONE.raio)));
  ctx.save();
  ctx.translate(ICONE.x, ICONE.y);
  ctx.scale(ICONE.escala, ICONE.escala);
  ctx.fillStyle = cores.tinta;
  ctx.fill(new Path2D(ICONE.L));
  ctx.fillStyle = cores.luz;
  ctx.fill(new Path2D(ICONE.A));
  ctx.restore();
}

export function novoCanvas(largura: number, altura: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível');
  return { canvas, ctx };
}

export function pngDoCanvas(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolver, rejeitar) =>
    canvas.toBlob((blob) => (blob ? resolver(blob) : rejeitar(new Error('Falha ao gerar a imagem'))), 'image/png'),
  );
}

/** Só o código, em PNG quadrado. */
export function pngDoQr(
  geo: GeometriaQr,
  tamanho = 1200,
  cores: CoresQr = CORES_PADRAO,
  logo: (LogoQr & { fonte: CanvasImageSource }) | null = null,
): Promise<Blob> {
  const { canvas, ctx } = novoCanvas(tamanho, tamanho);
  desenharQr(ctx, geo, 0, 0, tamanho, cores, logo);
  return pngDoCanvas(canvas);
}
