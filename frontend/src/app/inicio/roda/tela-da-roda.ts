import { mistura, reto, suave } from '../motor/aparelho';
import { abrirGl, criarPrograma, Programa, Textura } from '../motor/gl';

/** Um objeto da roda, neste quadro da tela. */
export interface NaRoda {
  /** Em que ponto da volta ele está (graus): 0 é na frente, de cara para quem olha. */
  angulo: number;
  /** A altura dele na frente (1: quase metade da foto) e a que altura fica do tampo. */
  alto: number;
  flutua: number;
  proporcao: number;
  textura: Textura;
  /** 0: apagado, no fundo da sala; 1: aceso. */
  luz: number;
  /** 0: ainda não entrou ou já saiu; 1: no lugar. Saindo, ele sobe e some. */
  presente: number;
  sobe: number;
}

/**
 * A câmera da foto: a linha do horizonte (fração da altura), a que distância fica a roda e o tamanho dela. Medidas na mesa da
 * foto, para os objetos ficarem em pé no tampo de verdade.
 */
const HORIZONTE = 0.475;
const MESA_NO_MEIO = 0.262;
const RAIO = 0.36;
/** Quanto a roda abre para os lados: menos na tela larga, onde os textos ficam nos cantos. */
const ABRE = { larga: 1, estreita: 1.42 };
/** A altura, na foto, de um objeto de altura 1 na frente da roda: maior na tela em pé, onde só cabe um de cada vez. */
const ALTO_NA_FRENTE = { larga: 0.42, estreita: 0.56 };

const VERTICE = `#version 300 es
uniform vec4 uCaixa;
uniform vec2 uTela;
out vec2 vUv;
void main() {
  vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 p = mix(uCaixa.xy, uCaixa.zw, vUv) / uTela;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}`;

/** uTipo: 0, o objeto; 1, o reflexo dele no tampo; 2, a sombra onde ele encosta; 3, a luz em cima da mesa. */
const COR = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 saida;
uniform sampler2D uGiro;
uniform int uTipo;
uniform float uLuz;
uniform float uForca;
uniform float uNevoa;
uniform float uEncosta;

vec4 ler(vec2 uv, float nivel) {
  // A cor está nos dois terços da esquerda, já multiplicada pelo recorte; o recorte, no canto de cima da direita.
  vec2 meio = vec2(0.75 * exp2(nivel)) / vec2(textureSize(uGiro, 0));
  vec2 c = vec2(clamp(uv.x * 0.66667, meio.x, 0.66667 - meio.x), clamp(uv.y, meio.y, 1.0 - meio.y));
  vec2 r = vec2(0.66667 + clamp(uv.x * 0.33333, meio.x, 0.33333 - meio.x), clamp(uv.y * 0.5, meio.y, 0.5 - meio.y));
  return vec4(textureLod(uGiro, c, nivel).rgb, textureLod(uGiro, r, max(nivel - 1.0, 0.0)).r);
}

void main() {
  if (uTipo == 2) {
    float d = length((vUv - 0.5) * 2.0);
    saida = vec4(0.0, 0.0, 0.0, uForca * pow(max(0.0, 1.0 - d), 1.7));
    return;
  }
  if (uTipo == 3) {
    float d = length((vUv - 0.5) * 2.0);
    float a = uForca * pow(max(0.0, 1.0 - d), 2.2);
    saida = vec4(vec3(1.0, 0.62, 0.3) * a, 0.0);
    return;
  }
  float altura = 1.0 - vUv.y;
  vec4 c = uTipo == 1 ? ler(vec2(vUv.x, 1.0 - vUv.y), uNevoa + 1.2 + vUv.y * 2.6) : ler(vUv, uNevoa);
  // Apagado, ele fica com a cor fria da noite; aceso, com a dele, um pouco mais quente.
  float cinza = dot(c.rgb, vec3(0.3, 0.59, 0.11));
  vec3 fria = mix(vec3(cinza), c.rgb, 0.45) * vec3(0.24, 0.3, 0.31);
  c.rgb = mix(fria, c.rgb * vec3(1.1, 1.04, 0.98), uLuz);
  if (uTipo == 1) c *= pow(max(0.0, 1.0 - vUv.y * 1.35 - uEncosta), 1.6) * 0.34;
  saida = c * uForca;
}`;

/** Desenha os objetos em pé na mesa da foto, em volta de um centro: os do fundo menores, escuros e fora de foco. */
export class TelaDaRoda {
  /** Já pode desenhar. */
  readonly pronta: Promise<void>;
  readonly gl: WebGL2RenderingContext;
  private readonly programa: Programa;
  private escala = 1;

  constructor(private readonly tela: HTMLCanvasElement) {
    const gl = abrirGl(tela, true);
    if (!gl) throw new Error('sem WebGL');
    this.gl = gl;
    this.programa = criarPrograma(gl, VERTICE, COR);
    gl.bindVertexArray(gl.createVertexArray());
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.pronta = this.programa.pronto.then(() => {
      this.programa.usar();
      gl.uniform1i(this.programa.em('uGiro'), 0);
    });
  }

  medir(): void {
    const { clientWidth: l, clientHeight: a } = this.tela;
    this.escala = Math.min(devicePixelRatio, 2, 2200 / l);
    this.tela.width = Math.round(l * this.escala);
    this.tela.height = Math.round(a * this.escala);
  }

  /** foto: largura dividida pela altura da foto do fundo, que cobre a tela a partir do meio. */
  desenhar(objetos: NaRoda[], foto: number, tempo: number): void {
    const { gl } = this;
    const { em } = this.programa;
    const [L, A] = [this.tela.width, this.tela.height];
    const altoDaFoto = Math.max(A, L / foto);
    const forma = L > A * 1.25 ? 'larga' : 'estreita';
    const abre = ABRE[forma];
    const altoNaFrente = ALTO_NA_FRENTE[forma];
    const [meio, horizonte] = [L / 2, (A - altoDaFoto) / 2 + HORIZONTE * altoDaFoto];
    gl.viewport(0, 0, L, A);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(em('uTela'), L, A);

    const lugares = objetos
      .filter((o) => o.presente > 0.002 && o.textura.proporcao > 0)
      .map((o) => {
        const r = (o.angulo * Math.PI) / 180;
        // z: a distância até a câmera (1 no centro da roda).
        const z = 1 - RAIO * Math.cos(r);
        const cresce = 1 / z;
        const alto =
          o.alto * altoNaFrente * altoDaFoto * (1 - RAIO) * cresce * mistura(0.8, 1, o.presente);
        const x = meio + abre * RAIO * Math.sin(r) * cresce * altoDaFoto * 0.98;
        const chao = horizonte + MESA_NO_MEIO * cresce * altoDaFoto;
        const balanco =
          o.flutua > 0 ? Math.sin(tempo * 1.1 + o.angulo * 0.02 + o.alto * 9) * 0.012 : 0;
        const solto =
          (o.flutua + balanco + o.sobe * 1.5) * altoNaFrente * altoDaFoto * (1 - RAIO) * cresce;
        return { o, z, x, chao, alto, solto, largo: alto * o.proporcao };
      })
      .sort((a, b) => b.z - a.z);

    const caixa = (x0: number, y0: number, x1: number, y1: number) =>
      gl.uniform4f(em('uCaixa'), x0, y0, x1, y1);
    const desenha = (tipo: number, forca: number) => {
      gl.uniform1i(em('uTipo'), tipo);
      gl.uniform1f(em('uForca'), forca);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    for (const { o, x, chao, largo, alto } of lugares) {
      const some = o.presente * (1 - reto(o.sobe, 0, 0.5));
      if (o.luz < 0.02 || some < 0.02) continue;
      const w = Math.max(largo, alto * 0.6) * 1.25;
      caixa(x - w, chao - w * 0.3, x + w, chao + w * 0.3);
      desenha(3, 0.2 * o.luz * some);
    }
    for (const { o, z, x, chao, alto, solto, largo } of lugares) {
      const visivel = o.presente * (1 - suave(o.sobe, 0.35, 1));
      const longe = reto(z, 1 - RAIO, 1 + RAIO);
      o.textura.ligar();
      gl.uniform1f(em('uLuz'), o.luz * mistura(1, 0.72, longe));
      gl.uniform1f(em('uNevoa'), longe * 2.1 + Math.max(0, Math.log2(o.textura.altura / alto)));
      gl.uniform1f(em('uEncosta'), Math.min(0.6, (solto * 1.4) / alto));
      caixa(x - largo / 2, chao + solto * 0.9, x + largo / 2, chao + solto * 0.9 + alto);
      desenha(1, visivel);
      const w = largo * 0.56;
      caixa(x - w, chao - w * 0.16, x + w, chao + w * 0.16);
      desenha(2, (0.8 * visivel) / (1 + (solto / alto) * 9));
      caixa(x - largo / 2, chao - solto - alto, x + largo / 2, chao - solto);
      desenha(0, visivel);
    }
  }

  fechar(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
