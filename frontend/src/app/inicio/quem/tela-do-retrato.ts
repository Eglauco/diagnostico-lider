import { mistura } from '../motor/aparelho';
import {
  abrirGl,
  criarPrograma,
  FonteDaTextura,
  Programa,
  Textura,
  VERTICE_DA_TELA,
} from '../motor/gl';

/** Quanto cada luz está acesa, de 0 a 1. */
export interface LuzDoRetrato {
  /** A luz de trás, que só desenha o contorno. */
  contra: number;
  /** A luz da frente: nasce de lado e termina no rosto. */
  frente: number;
}

/**
 * A foto com luz própria. O relevo (um desenho aproximado do volume) diz para onde cada ponto olha e o quanto está perto: a
 * luz bate de acordo com isso, e, quando a câmera anda um pouco, o que está perto anda mais. A foto em si não muda.
 */
const COR = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 saida;
uniform sampler2D uFoto;
uniform sampler2D uRelevo;
uniform vec2 uOlhar;
uniform vec3 uLuz;
uniform float uFrente;
uniform float uContra;
const vec3 AMBAR = vec3(1.0, 0.76, 0.48);
const vec3 FRIA = vec3(0.62, 0.86, 0.78);
float acaso(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 uv = vUv;
  for (int i = 0; i < 5; i++) uv = vUv + uOlhar * (texture(uRelevo, uv).b - 0.45);
  vec4 foto = texture(uFoto, uv);
  if (foto.a < 0.004) { saida = vec4(0.0); return; }
  vec3 cor = foto.rgb / foto.a;
  vec3 r = texture(uRelevo, uv).rgb;
  vec2 lado = r.rg * 2.0 - 1.0;
  vec3 n = vec3(lado, sqrt(max(0.0, 1.0 - dot(lado, lado))));
  float claro = dot(cor, vec3(0.3, 0.59, 0.11));
  float bate = pow(clamp((dot(n, uLuz) + 0.28) / 1.28, 0.0, 1.0), 1.7);
  vec3 feita = cor * (0.2 + bate * 1.02) * uFrente;
  // O contorno: só perto da silhueta, âmbar de um lado e frio do outro.
  float beira = pow(1.0 - n.z, 1.8) * (1.0 - smoothstep(0.3, 0.72, r.b));
  vec3 contra = AMBAR * smoothstep(-0.05, 0.75, n.x) + FRIA * smoothstep(-0.05, 0.75, -n.x) * 0.75;
  contra += mix(FRIA, AMBAR, vUv.x) * smoothstep(0.1, 0.9, n.y) * 0.6;
  feita += contra * beira * (0.22 + claro * 1.5) * uContra * 1.5;
  feita += (acaso(gl_FragCoord.xy) - 0.5) / 200.0;
  saida = vec4(clamp(feita, 0.0, 1.0) * foto.a, foto.a);
}`;

export class TelaDoRetrato {
  /** Já pode desenhar. */
  readonly pronta: Promise<void>;
  private readonly gl: WebGL2RenderingContext;
  private readonly programa: Programa;
  private readonly foto: Textura;
  private readonly relevo: Textura;

  constructor(private readonly tela: HTMLCanvasElement) {
    const gl = abrirGl(tela, true);
    if (!gl) throw new Error('sem WebGL');
    this.gl = gl;
    this.programa = criarPrograma(gl, VERTICE_DA_TELA, COR);
    this.foto = new Textura(gl, 0, true);
    this.relevo = new Textura(gl, 1);
    this.pronta = this.programa.pronto.then(() => {
      this.programa.usar();
      gl.uniform1i(this.programa.em('uFoto'), 0);
      gl.uniform1i(this.programa.em('uRelevo'), 1);
    });
  }

  poe(foto: FonteDaTextura, relevo: FonteDaTextura): void {
    this.foto.poe(foto);
    this.relevo.poe(relevo);
  }

  medir(): void {
    const { tela, gl } = this;
    const escala = Math.min(devicePixelRatio, 2, 1300 / (tela.clientWidth || 1));
    tela.width = Math.max(1, Math.round(tela.clientWidth * escala));
    tela.height = Math.max(1, Math.round(tela.clientHeight * escala));
    gl.viewport(0, 0, tela.width, tela.height);
  }

  /** olhar: de onde a pessoa olha, de -1 a 1 em cada direção. */
  desenhar(luz: LuzDoRetrato, [mx, my]: readonly [number, number]): void {
    const { gl, programa } = this;
    const x = mistura(-1.05, -0.44, luz.frente) + mx * 0.55;
    const y = 0.34 - my * 0.3;
    const z = mistura(-0.12, 0.84, luz.frente);
    const l = Math.hypot(x, y, z);
    gl.uniform3f(programa.em('uLuz'), x / l, y / l, z / l);
    gl.uniform1f(programa.em('uFrente'), luz.frente);
    gl.uniform1f(programa.em('uContra'), luz.contra);
    gl.uniform2f(programa.em('uOlhar'), mx * 0.017, my * 0.009);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  fechar(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
