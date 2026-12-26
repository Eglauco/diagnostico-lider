import { mistura } from '../motor/aparelho';
import { abrirGl, criarPrograma, Programa } from '../motor/gl';

type P3 = readonly [number, number, number];

/** Onde a cena está: tudo de 0 a 1. */
export interface MomentoDaCurva {
  /** Até onde a brasa já andou na curva da carreira. */
  frente: number;
  /** 0: a câmera vai junto da brasa; 1: de frente, com a curva inteira. */
  inteira: number;
  /** A primeira curva esfriou: de brasa a cinza. */
  fria: number;
  /** Até onde a próxima subida já acendeu. */
  proxima: number;
}

const AMOSTRAS = 420;
const FAGULHAS = 720;
const LENTE = (42 * Math.PI) / 180;

/** As duas curvas de compartilhado/curva-carreira.ts, para a placa de vídeo. Se mudar lá, mude aqui. */
const CURVAS = `#version 300 es
precision highp float;
uniform mat4 uVisao;
uniform mat4 uLente;
uniform vec2 uMedida;
uniform float uOnda;
uniform float uQual;
uniform float uTempo;
const float DE_A_PROXIMA = 0.55;
float alta(float t) {
  float q = max(0.0, (t - 0.66) / 0.34);
  float carreira = 1.0 / (1.0 + exp(-11.0 * (t - 0.3))) - q * q * 0.42;
  float proxima = 0.55 + 0.68 / (1.0 + exp(-13.0 * (t - 0.8)));
  return mix(carreira, proxima, uQual);
}
vec3 lugar(float t) {
  return vec3((t - 0.5) * uMedida.x, alta(t) * uMedida.y, sin(t * 5.6 + 0.5) * uOnda);
}
float acaso(float n) { return fract(sin(n * 91.3458) * 47453.5453); }`;

/** O fio: uma fita que está sempre de frente para a câmera. */
const FIO = `${CURVAS}
uniform float uPonto;
uniform float uFino;
out float vT;
out float vLado;
void main() {
  float lado = float(gl_VertexID & 1) * 2.0 - 1.0;
  float t = mix(uQual * DE_A_PROXIMA, 1.0, float(gl_VertexID >> 1) / ${AMOSTRAS}.0);
  vec3 p = (uVisao * vec4(lugar(t), 1.0)).xyz;
  vec3 q = (uVisao * vec4(lugar(t + 0.002), 1.0)).xyz;
  vec3 para = normalize(cross(normalize(q - p), normalize(-p)));
  float raio = max(0.2 * uFino, max(0.05, -p.z) * uPonto * 26.0);
  vT = t;
  vLado = lado;
  gl_Position = uLente * vec4(p + para * lado * raio, 1.0);
}`;
const COR_DO_FIO = `#version 300 es
precision highp float;
in float vT;
in float vLado;
out vec4 saida;
uniform float uFrente;
uniform float uFria;
uniform float uQual;
const vec3 BRASA = vec3(1.0, 0.357, 0.216);
void main() {
  float d = abs(vLado);
  float fio = exp(-d * d * 190.0);
  float halo = pow(1.0 - d, 3.0) * 0.26;
  float quente = exp(-(uFrente - vT) * 15.0) * (1.0 - uFria);
  // A curva esfria do começo para o fim.
  float fria = smoothstep(0.0, 0.35, uFria * 1.35 - vT);
  vec3 cor = mix(BRASA, vec3(1.0, 0.87, 0.68), quente) * (fio * (1.0 + quente) + halo * (0.7 + quente * 1.6));
  cor = mix(cor, vec3(0.75, 0.82, 0.79) * fio * 0.62, fria);
  // Começa num fio fino, sem ponta cortada.
  float comeco = smoothstep(0.0, 0.045, vT - uQual * 0.55);
  saida = vec4(cor * comeco * smoothstep(0.0, 0.004, uFrente - vT), 1.0);
}`;

/** A cortina de luz que desce do fio até o chão, em fibras. */
const CORTINA = `${CURVAS}
out float vT;
out float vAlto;
void main() {
  vAlto = float(gl_VertexID & 1);
  vT = mix(uQual * DE_A_PROXIMA, 1.0, float(gl_VertexID >> 1) / ${AMOSTRAS}.0);
  vec3 p = lugar(vT);
  p.y *= vAlto;
  gl_Position = uLente * uVisao * vec4(p, 1.0);
}`;
const COR_DA_CORTINA = `#version 300 es
precision highp float;
in float vT;
in float vAlto;
out vec4 saida;
uniform float uFrente;
uniform float uFria;
uniform float uTempo;
uniform float uQual;
float acaso(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float fibra(float x) { float i = floor(x); return mix(acaso(i), acaso(i + 1.0), smoothstep(0.0, 1.0, fract(x))); }
void main() {
  float perto = exp(-(uFrente - vT) * 3.2) + 0.22;
  float f = fibra(vT * 210.0 + uTempo * 0.25) * fibra(vT * 57.0 - uTempo * 0.4);
  float pontas = smoothstep(0.0, 0.07, vT - uQual * 0.55) * smoothstep(0.0, 0.035, uFrente - vT);
  float forca = pontas * pow(vAlto, 2.6) * (0.1 + f * 0.62) * perto * (1.0 - uFria);
  float grao = (acaso(dot(gl_FragCoord.xy, vec2(0.71, 1.37))) - 0.5) / 160.0;
  saida = vec4((vec3(1.0, 0.33, 0.17) * forca * 0.42 + grao * step(0.01, forca)) * step(vT, uFrente), 1.0);
}`;

/** As fagulhas: nascem no fio por onde a brasa passou; sobem na subida e caem na queda. */
const FAGULHA = `${CURVAS}
uniform float uFrente;
uniform float uFria;
uniform float uPonto;
out vec4 vCor;
void main() {
  float n = float(gl_VertexID);
  float t = mix(uQual * DE_A_PROXIMA, 1.0, acaso(n));
  float vida = mix(2.4, 6.0, acaso(n + 0.31));
  float idade = fract(uTempo / vida + acaso(n + 0.57));
  float cai = smoothstep(0.68, 0.92, t) * (1.0 - uQual);
  vec3 p = lugar(t);
  float anda = idade * vida;
  p.y += mix(anda * (0.12 + 0.3 * acaso(n + 0.77)), -anda * anda * 0.09, cai) * uMedida.y * 0.3;
  p.x += (acaso(n + 0.13) - 0.42) * anda * 0.26 + sin(uTempo * 0.9 + n) * 0.05;
  p.z += (acaso(n + 0.91) - 0.5) * anda * 0.55 + cos(uTempo * 0.7 + n * 1.7) * 0.05;
  vec4 v = uVisao * vec4(p, 1.0);
  float perto = exp(-max(0.0, uFrente - t) * mix(5.0, 3.0, uQual)) * step(t, uFrente);
  float brilho = perto * smoothstep(0.0, 0.06, idade) * pow(1.0 - idade, 1.6) * (1.0 - uFria);
  float tamanho = mix(0.014, 0.05, pow(acaso(n + 0.43), 3.0));
  gl_Position = uLente * v;
  gl_PointSize = brilho < 0.01 ? 0.0 : clamp(tamanho / (max(0.3, -v.z) * uPonto), 1.6, 26.0);
  vCor = vec4(mix(vec3(1.0, 0.3, 0.12), vec3(1.0, 0.8, 0.5), pow(1.0 - idade, 3.0)) * brilho * 1.5, 1.0);
}`;
const COR_DA_FAGULHA = `#version 300 es
precision highp float;
in vec4 vCor;
out vec4 saida;
void main() {
  float d = length(gl_PointCoord * 2.0 - 1.0);
  saida = vec4(vCor.rgb * pow(max(0.0, 1.0 - d), 1.7), 1.0);
}`;

/** O clarão em volta da brasa, na ponta do fio. */
const CLARAO = `${CURVAS}
uniform float uFrente;
uniform float uForca;
out vec2 vP;
void main() {
  vP = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec4 v = uVisao * vec4(lugar(uFrente), 1.0);
  v.xy += vP * 1.9 * (0.6 + 0.4 * uForca);
  gl_Position = uLente * v;
}`;
const COR_DO_CLARAO = `#version 300 es
precision highp float;
in vec2 vP;
out vec4 saida;
uniform float uForca;
uniform float uTempo;
float acaso(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float d = length(vP);
  float treme = 0.93 + 0.07 * sin(uTempo * 7.0) * sin(uTempo * 4.3 + 1.0);
  float miolo = exp(-d * d * 900.0) * 2.4 + exp(-d * 17.0) * 0.8;
  float volta = pow(max(0.0, 1.0 - d), 2.6) * 0.3;
  vec3 cor = vec3(1.0, 0.86, 0.62) * miolo + vec3(1.0, 0.36, 0.17) * volta;
  saida = vec4((cor + (acaso(gl_FragCoord.xy) - 0.5) / 140.0 * step(d, 1.0)) * uForca * treme, 1.0);
}`;

const menos = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vezes = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruzar = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unitario = (a: P3): P3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const entreOs = (a: P3, b: P3, t: number): P3 => [
  mistura(a[0], b[0], t),
  mistura(a[1], b[1], t),
  mistura(a[2], b[2], t),
];

/** A curva da carreira como um fio em brasa, no espaço, com a câmera andando junto. */
export class TelaDaCurva {
  /** Já pode desenhar. */
  readonly pronta: Promise<unknown>;
  private readonly gl: WebGL2RenderingContext;
  private readonly fio: Programa;
  private readonly cortina: Programa;
  private readonly fagulha: Programa;
  private readonly clarao: Programa;
  private lente = new Float32Array(16);
  /** O tamanho de um ponto da tela a uma unidade de distância. */
  private ponto = 1;
  private medida: [number, number] = [11, 4.2];
  private emPe = false;
  /** Quanto da largura a curva inteira ocupa, e a altura da tela em que fica a base dela (0: em cima). */
  private readonly ocupa = { largura: 0.92, base: 0.7 };

  constructor(private readonly tela: HTMLCanvasElement) {
    const gl = abrirGl(tela);
    if (!gl) throw new Error('sem WebGL');
    this.gl = gl;
    this.fio = criarPrograma(gl, FIO, COR_DO_FIO);
    this.cortina = criarPrograma(gl, CORTINA, COR_DA_CORTINA);
    this.fagulha = criarPrograma(gl, FAGULHA, COR_DA_FAGULHA);
    this.clarao = criarPrograma(gl, CLARAO, COR_DO_CLARAO);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.clearColor(5 / 255, 13 / 255, 11 / 255, 1);
    const { fio, cortina, fagulha, clarao } = this;
    this.pronta = Promise.all([fio, cortina, fagulha, clarao].map((p) => p.pronto));
  }

  /** margem: a da página, em px. A curva inteira vai de uma margem à outra. */
  medir(margem: number): void {
    const { gl, tela } = this;
    const [l, a] = [tela.clientWidth, tela.clientHeight];
    if (!l || !a) return;
    const escala = Math.min(devicePixelRatio, 2, 2400 / l);
    tela.width = Math.round(l * escala);
    tela.height = Math.round(a * escala);
    gl.viewport(0, 0, tela.width, tela.height);
    this.emPe = a > l;
    this.medida = this.emPe ? [6.2, 3.5] : [11, Math.min(4.6, (11 * a * 0.46) / l)];
    this.ocupa.largura = (l - 2 * margem) / l;
    this.ocupa.base = this.emPe ? 0.735 : 0.76;
    const f = 1 / Math.tan(LENTE / 2);
    this.lente = new Float32Array([
      (f * a) / l,
      0,
      0,
      0,
      0,
      f,
      0,
      0,
      0,
      0,
      -1.002,
      -1,
      0,
      0,
      -0.1002,
      0,
    ]);
    // Para o fio ter sempre pelo menos a mesma espessura em px, de perto ou de longe.
    this.ponto = 2 / (f * a);
  }

  desenhar(m: MomentoDaCurva, olhar: readonly [number, number], tempo: number): void {
    const { gl } = this;
    const visao = this.visao(m, olhar, tempo);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const comum = (p: Programa, qual: number, frente: number, fria: number) => {
      p.usar();
      gl.uniformMatrix4fv(p.em('uVisao'), false, visao);
      gl.uniformMatrix4fv(p.em('uLente'), false, this.lente);
      gl.uniform2f(p.em('uMedida'), this.medida[0], this.medida[1]);
      gl.uniform1f(p.em('uOnda'), 0.42 * (1 - m.inteira));
      gl.uniform1f(p.em('uQual'), qual);
      gl.uniform1f(p.em('uTempo'), tempo);
      gl.uniform1f(p.em('uFrente'), frente);
      gl.uniform1f(p.em('uFria'), fria);
      gl.uniform1f(p.em('uPonto'), this.ponto);
      gl.uniform1f(p.em('uFino'), 1 - m.inteira * 0.6);
    };
    const uma = (qual: number, frente: number, fria: number, forca: number) => {
      comum(this.cortina, qual, frente, fria);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (AMOSTRAS + 1) * 2);
      comum(this.fio, qual, frente, fria);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (AMOSTRAS + 1) * 2);
      comum(this.fagulha, qual, frente, fria);
      gl.drawArrays(gl.POINTS, 0, FAGULHAS);
      if (forca < 0.01) return;
      comum(this.clarao, qual, frente, fria);
      gl.uniform1f(this.clarao.em('uForca'), forca);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    uma(0, m.frente, m.fria, 1 - Math.min(1, m.fria * 2.2));
    if (m.proxima > 0) uma(1, mistura(0.55, 1, m.proxima), 0, Math.min(1, m.proxima * 6));
  }

  fechar(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /** Um ponto da curva da carreira (as mesmas contas do shader). */
  private lugar(t: number, onda: number): P3 {
    const q = Math.max(0, (t - 0.66) / 0.34);
    const alta = 1 / (1 + Math.exp(-11 * (t - 0.3))) - q * q * 0.42;
    return [(t - 0.5) * this.medida[0], alta * this.medida[1], Math.sin(t * 5.6 + 0.5) * onda];
  }

  /** De onde a câmera olha: junto da brasa ou de frente para a curva inteira. */
  private visao(
    m: MomentoDaCurva,
    [mx, my]: readonly [number, number],
    tempo: number,
  ): Float32Array {
    const brasa = this.lugar(m.frente, 0.42 * (1 - m.inteira));
    const balanco = Math.sin(tempo * 0.35) * 0.1;
    // A câmera começa quase no chão, atrás da brasa, e vai abrindo para o lado dela.
    const volta = m.frente;
    const junto: P3 = this.emPe
      ? [brasa[0] - 1.5 + volta * 0.7, brasa[1] + 0.35 + balanco * 0.6, 4.1 + volta * 0.5]
      : [
          brasa[0] - 2.6 + volta * 2.2 + mx * 0.3,
          brasa[1] + 0.3 + balanco - my * 0.25,
          3 + volta * 0.7,
        ];
    const mira: P3 = this.emPe
      ? [brasa[0] + 0.12, brasa[1] - 0.62, 0]
      : [brasa[0] - 0.75, brasa[1] + 0.02, 0];
    // De frente: a largura da curva cabe entre as margens, com a base na altura combinada.
    const f = 1 / Math.tan(LENTE / 2);
    const proporcao = this.tela.width / this.tela.height;
    const longe = (this.medida[0] * f) / (2 * proporcao * this.ocupa.largura);
    const alto = ((this.ocupa.base - 0.5) * 2 * longe) / f;
    const frente: P3 = [mx * 0.5, alto - my * 0.3, longe];
    const olho = entreOs(junto, frente, m.inteira);
    const alvo = entreOs(mira, [0, alto, 0], m.inteira);
    const z = unitario(menos(olho, alvo));
    const x = unitario(cruzar([0, 1, 0], z));
    const y = cruzar(z, x);
    return new Float32Array([
      x[0],
      y[0],
      z[0],
      0,
      x[1],
      y[1],
      z[1],
      0,
      x[2],
      y[2],
      z[2],
      0,
      -vezes(x, olho),
      -vezes(y, olho),
      -vezes(z, olho),
      1,
    ]);
  }
}
