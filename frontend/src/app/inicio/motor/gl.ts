/** O pouco de WebGL que a página usa: um programa, as texturas e um retângulo do tamanho da tela. */
export interface Programa {
  usar(): void;
  /** O lugar de cada valor do shader (guardado na primeira vez). */
  em(nome: string): WebGLUniformLocation | null;
  /** A placa de vídeo terminou de montar o programa. Usar antes disto deixa a página inteira esperando por ela. */
  readonly pronto: Promise<void>;
}

export type FonteDaTextura = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

/** Os quatro cantos saem do número do vértice: não precisa de nenhum buffer. */
export const VERTICE_DA_TELA = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export function abrirGl(
  tela: HTMLCanvasElement,
  transparente = false,
): WebGL2RenderingContext | null {
  return tela.getContext('webgl2', {
    alpha: transparente,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
  });
}

export function criarPrograma(gl: WebGL2RenderingContext, vertice: string, cor: string): Programa {
  const parte = (tipo: number, texto: string): WebGLShader => {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, texto);
    gl.compileShader(s);
    return s;
  };
  const p = gl.createProgram()!;
  const [v, f] = [parte(gl.VERTEX_SHADER, vertice), parte(gl.FRAGMENT_SHADER, cor)];
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  const montar = async () => {
    const aparte = gl.getExtension('KHR_parallel_shader_compile');
    const falta = () => !gl.getProgramParameter(p, aparte!.COMPLETION_STATUS_KHR);
    while (aparte && !gl.isContextLost() && falta()) await new Promise((r) => setTimeout(r, 24));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getShaderInfoLog(f) || gl.getShaderInfoLog(v) || 'shader');
    }
  };
  const lugares = new Map<string, WebGLUniformLocation | null>();
  return {
    pronto: montar(),
    usar: () => gl.useProgram(p),
    em(nome) {
      if (!lugares.has(nome)) lugares.set(nome, gl.getUniformLocation(p, nome));
      return lugares.get(nome)!;
    },
  };
}

/** Uma textura vazia (preta) numa vaga; com "poe", ela recebe a imagem. */
export class Textura {
  readonly id: WebGLTexture;
  /** Largura dividida pela altura da imagem que está nela (0: ainda vazia). */
  proporcao = 0;
  altura = 1;
  private medida = '';

  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly vaga: number,
    private readonly menores = false,
  ) {
    this.id = gl.createTexture()!;
    this.ligar();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      menores ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    );
  }

  ligar(): void {
    this.gl.activeTexture(this.gl.TEXTURE0 + this.vaga);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.id);
  }

  poe(fonte: FonteDaTextura): void {
    const { gl } = this;
    const l = fonte instanceof HTMLImageElement ? fonte.naturalWidth : fonte.width;
    const a = fonte instanceof HTMLImageElement ? fonte.naturalHeight : fonte.height;
    this.ligar();
    // Mesma medida de antes (os quadros do filme): troca o conteúdo, sem pedir memória outra vez.
    if (this.medida === `${l}x${a}`) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, fonte);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fonte);
      this.medida = `${l}x${a}`;
    }
    if (this.menores) gl.generateMipmap(gl.TEXTURE_2D);
    this.proporcao = l / a;
    this.altura = a;
  }

  apagar(): void {
    this.gl.deleteTexture(this.id);
  }
}

/** Baixa e abre uma imagem fora do caminho da rolagem. */
export async function abrirImagem(url: string, sinal?: AbortSignal): Promise<ImageBitmap> {
  const resposta = await fetch(url, { signal: sinal });
  if (!resposta.ok) throw new Error(`${resposta.status} ${url}`);
  return createImageBitmap(await resposta.blob());
}
