import { abrirGl, criarPrograma, Programa, Textura, VERTICE_DA_TELA } from '../motor/gl';

/** O que a câmera mostra. sala: a foto com relevo; filme: um quadro da viagem; olho: atravessando o olho do urso. */
export interface Tomada {
  /** 0: a foto da sala; 1: o quadro do filme. */
  filme: number;
  /** 0: fora do olho; de 0 a 1, a câmera atravessa o vidro e sai na mesma sala. */
  olho: number;
  /** 1: a luminária acesa; 0: apagada, só com a cidade lá fora. */
  luz: number;
  /** Sem o filme (rede lenta): quanto a foto chega perto do urso. */
  perto: number;
}

/** Onde cada coisa está nas fotos (frações da largura e da altura). Uma lista para a deitada, outra para a em pé. */
interface Medidas {
  /** O centro do vidro na foto do olho e o raio dele (em larguras da foto). */
  vidro: readonly [number, number, number];
  /** O ponto da sala que aparece no centro do vidro e quantas vezes ela está menor ali. */
  sala: readonly [number, number, number];
  /** A lâmpada, para o cone de luz com a poeira. */
  lampada: readonly [number, number];
  /** O olho por onde a câmera entra, na foto da sala. */
  urso: readonly [number, number];
}

export const DEITADA: Medidas = {
  vidro: [0.5084, 0.5078, 0.0853],
  sala: [0.53, 0.4016, 3.96],
  lampada: [0.5, 0.2],
  urso: [0.483, 0.492],
};
export const EM_PE: Medidas = {
  vidro: [0.5254, 0.4886, 0.1925],
  sala: [0.5916, 0.5232, 4.24],
  lampada: [0.506, 0.345],
  urso: [0.478, 0.555],
};

const COR = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 saida;
uniform sampler2D uFoto;
uniform sampler2D uFundura;
uniform sampler2D uQuadro;
uniform sampler2D uFotoDoOlho;
uniform vec2 uTela;
uniform float uProporcao;
uniform vec2 uOlhar;
uniform float uTempo;
uniform float uFilme;
uniform float uOlho;
uniform float uLuz;
uniform float uPerto;
uniform float uSoFrente;
uniform vec3 uVidro;
uniform vec3 uSala;
uniform vec2 uLampada;
uniform vec2 uUrso;

float sorte(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

/** A foto cobre a tela inteira, como o "object-fit: cover" do <img> que está embaixo. */
vec2 cobrir(vec2 uv) {
  float tela = uTela.x / uTela.y;
  vec2 s = tela > uProporcao ? vec2(1.0, uProporcao / tela) : vec2(tela / uProporcao, 1.0);
  return (uv - 0.5) * s / 1.025 + 0.5;
}

/** Poeira na luz: três camadas de pontos, cada uma no seu tempo. */
float poeira(vec2 p, float t) {
  float soma = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 g = p * (9.0 + k * 6.0) + vec2(sin(t * 0.07 + k * 2.0) * 0.8 + k * 3.1, t * (0.05 - 0.02 * k));
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = sorte(id + k * 17.0);
    vec2 lugar = (vec2(sorte(id + 3.1), sorte(id + 7.7)) - 0.5) * 0.7;
    float raio = 0.02 + 0.045 * sorte(id + 1.3);
    float ponto = smoothstep(raio, 0.0, length(f - lugar));
    soma += ponto * step(0.45, h) * (0.45 + 0.55 * sin(t * (0.5 + h) + h * 40.0));
  }
  return max(soma, 0.0);
}

vec3 sala(vec2 uv, out float fundo) {
  vec2 p = uv;
  fundo = texture(uFundura, p).r;
  for (int i = 0; i < 5; i++) {
    p = uv + uOlhar * (fundo - 0.42);
    fundo = texture(uFundura, p).r;
  }
  vec3 c = texture(uFoto, p).rgb;
  float longe = smoothstep(0.09, 0.025, fundo);
  float forte = max(c.r, max(c.g, c.b));

  // A cidade lá fora: cada janelinha pisca no seu tempo.
  float h = sorte(floor(p * vec2(230.0, 230.0 / uProporcao)));
  float pisca = 0.8 + 0.2 * sin(uTempo * (0.7 + 2.6 * h) + h * 60.0);
  c *= mix(1.0, pisca, longe * smoothstep(0.2, 0.6, forte));

  // A luz da lâmpada respira, e apagada só resta o que a cidade clareia.
  float respira = 1.0 + 0.018 * sin(uTempo * 1.9) + 0.012 * sin(uTempo * 4.7 + 1.0);
  float cinza = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 escura = mix(cinza * vec3(0.05, 0.09, 0.1), c * vec3(0.78, 0.92, 1.05), longe);
  c = mix(escura, c * mix(respira, 1.0, longe), uLuz);

  // O cone de luz e a poeira dentro dele.
  vec2 d = vec2((p.x - uLampada.x) * uProporcao, p.y - uLampada.y);
  float desce = smoothstep(0.0, 0.05, d.y) * smoothstep(0.62, 0.1, d.y);
  float cone = desce * smoothstep(0.06 + d.y * 0.62, 0.0, abs(d.x));
  c += uLuz * cone * vec3(1.0, 0.62, 0.28) * (0.035 + 0.42 * poeira(vec2(d.x, d.y) * 1.6 + uOlhar * 2.0, uTempo));
  return c;
}

void main() {
  vec2 uv = cobrir(vUv);
  float fundo = 0.0;
  vec3 c;

  if (uOlho <= 0.0) {
    vec2 perto = uUrso + (uv - uUrso) / uPerto;
    c = uFilme >= 1.0 ? vec3(0.0) : sala(perto, fundo);
    if (uFilme > 0.0) c = mix(c, texture(uQuadro, uv).rgb, uFilme);
  } else {
    // Duas velocidades: a borda do vidro passa depressa, e a sala de dentro cresce até caber na tela.
    float abre = uOlho * uOlho * (3.0 - 2.0 * uOlho);
    float dentro = pow(uSala.z, abre);
    float fora = dentro * mix(1.0, 2.6, abre * abre);
    vec2 mira = mix(uVidro.xy, uSala.xy, abre);
    vec2 uvFora = uVidro.xy + (uv - mira) / fora;
    vec2 uvDentro = uSala.xy + (uv - mira) / dentro * uSala.z;
    vec2 raio = (uvFora - uVidro.xy) * vec2(1.0, 1.0 / uProporcao);
    float r = length(raio) / uVidro.z;
    vec3 olho = texture(uFotoDoOlho, uvFora).rgb;
    vec2 b = smoothstep(vec2(0.0), vec2(0.14), uvDentro) * smoothstep(vec2(0.0), vec2(0.14), 1.0 - uvDentro);
    float bordas = mix(b.x * b.y, 1.0, smoothstep(0.75, 1.0, abre));
    vec3 s = sala(clamp(uvDentro, 0.0, 1.0), fundo);
    s *= mix(smoothstep(1.05, 0.35, r), 1.0, smoothstep(0.35, 0.95, abre));
    // O reflexo da foto dá lugar à sala de verdade, no mesmo lugar e tamanho; o brilho da luz no vidro fica.
    float claro = dot(olho, vec3(0.3, 0.59, 0.11));
    vec3 brilho = olho * smoothstep(0.35, 0.7, claro) * smoothstep(0.0, -0.3, raio.y / uVidro.z) * smoothstep(0.45, 0.62, r);
    brilho *= 1.0 - smoothstep(0.55, 0.95, abre);
    vec3 vidro = mix(vec3(0.01, 0.018, 0.016), s, bordas) + brilho;
    c = mix(olho, vidro, smoothstep(1.0, 0.84, r) * smoothstep(0.0, 0.22, uOlho));
  }

  // Os cantos fecham um pouco, como numa lente.
  vec2 canto = vUv - 0.5;
  c *= 1.0 - 0.42 * smoothstep(0.35, 0.85, length(canto * vec2(1.0, 0.9)));

  // O grão do filme também esconde os degraus do escuro.
  float grao = sorte(floor(vUv * uTela) * 0.731 + floor(uTempo * 24.0) * 0.137) - 0.5;
  c += grao * (0.03 + 0.045 * dot(c, vec3(0.33)));

  if (uSoFrente > 0.5) {
    // Só o que está na frente das palavras: a luminária, a cadeira, o urso e a mesa.
    float a = smoothstep(0.24, 0.31, fundo) * (1.0 - uFilme);
    saida = vec4(c * a, a);
    return;
  }
  saida = vec4(c, 1.0);
}`;

/** Uma tela de WebGL com o programa da noite e as suas texturas. */
class Quadro {
  readonly foto: Textura;
  readonly fundura: Textura;
  readonly quadro: Textura;
  readonly fotoDoOlho: Textura;
  readonly pronto: Promise<void>;
  private readonly programa: Programa;

  constructor(
    readonly gl: WebGL2RenderingContext,
    medidas: Medidas,
    soFrente: boolean,
  ) {
    this.programa = criarPrograma(gl, VERTICE_DA_TELA, COR);
    this.foto = new Textura(gl, 0);
    this.fundura = new Textura(gl, 1);
    this.quadro = new Textura(gl, 2);
    this.fotoDoOlho = new Textura(gl, 3);
    gl.bindVertexArray(gl.createVertexArray());
    this.pronto = this.programa.pronto.then(() => {
      this.programa.usar();
      const { em } = this.programa;
      gl.uniform1i(em('uFoto'), 0);
      gl.uniform1i(em('uFundura'), 1);
      gl.uniform1i(em('uQuadro'), 2);
      gl.uniform1i(em('uFotoDoOlho'), 3);
      gl.uniform3f(em('uVidro'), ...medidas.vidro);
      gl.uniform3f(em('uSala'), ...medidas.sala);
      gl.uniform2f(em('uLampada'), ...medidas.lampada);
      gl.uniform2f(em('uUrso'), ...medidas.urso);
      gl.uniform1f(em('uSoFrente'), soFrente ? 1 : 0);
    });
  }

  desenhar(t: Tomada, olhar: readonly [number, number], tempo: number): void {
    const { gl } = this;
    const { em } = this.programa;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(em('uTela'), gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1f(em('uProporcao'), this.foto.proporcao);
    gl.uniform2f(em('uOlhar'), olhar[0], olhar[1]);
    gl.uniform1f(em('uTempo'), tempo);
    gl.uniform1f(em('uFilme'), t.filme);
    gl.uniform1f(em('uOlho'), t.olho);
    gl.uniform1f(em('uLuz'), t.luz);
    gl.uniform1f(em('uPerto'), t.perto);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  apagarFotos(): void {
    [this.foto, this.fundura, this.quadro, this.fotoDoOlho].forEach((t) => t.apagar());
  }
}

/** Largura máxima do desenho, em pixels: acima disto só gasta bateria (o grão do filme esconde a diferença). */
const LARGURA_MAXIMA = 1920;

/**
 * A sala da noite numa tela de WebGL: a foto ganha relevo (o mapa de profundidade diz o que está perto), a cidade pisca, a
 * poeira passa na luz, e a câmera viaja pelos quadros do filme até atravessar o olho do urso. Uma segunda tela, só com o que
 * está na frente, fica por cima do título: as palavras passam por trás da cadeira.
 */
export class TelaDaNoite {
  /** Já pode desenhar. */
  readonly pronta: Promise<unknown>;
  private readonly fundo: Quadro;
  private readonly frente?: Quadro;
  /** Diminui quando o aparelho não dá conta de 60 quadros por segundo. */
  private nitidez = 1;
  private lentos = 0;

  constructor(
    private readonly telas: { fundo: HTMLCanvasElement; frente?: HTMLCanvasElement },
    medidas: Medidas,
  ) {
    const gl = abrirGl(telas.fundo);
    if (!gl) throw new Error('sem WebGL');
    this.fundo = new Quadro(gl, medidas, false);
    const glDaFrente = telas.frente && abrirGl(telas.frente, true);
    if (glDaFrente) this.frente = new Quadro(glDaFrente, medidas, true);
    this.pronta = Promise.all([this.fundo.pronto, this.frente?.pronto]);
  }

  porFotos(foto: ImageBitmap, fundura: ImageBitmap): void {
    for (const q of [this.fundo, this.frente]) {
      q?.foto.poe(foto);
      q?.fundura.poe(fundura);
    }
  }

  porOlho(foto: ImageBitmap): void {
    this.fundo.fotoDoOlho.poe(foto);
  }

  porQuadro(quadro: ImageBitmap): void {
    this.fundo.quadro.poe(quadro);
  }

  get temOlho(): boolean {
    return this.fundo.fotoDoOlho.proporcao > 0;
  }

  get temFrente(): boolean {
    return !!this.frente;
  }

  medir(): void {
    const { clientWidth: l, clientHeight: a } = this.telas.fundo;
    const escala = Math.min(devicePixelRatio, 2, LARGURA_MAXIMA / l) * this.nitidez;
    for (const tela of [this.telas.fundo, this.telas.frente]) {
      if (!tela) continue;
      const [x, y] = [Math.round(l * escala), Math.round(a * escala)];
      if (tela.width !== x || tela.height !== y) {
        tela.width = x;
        tela.height = y;
      }
    }
  }

  desenhar(
    tomada: Tomada,
    olhar: readonly [number, number],
    tempo: number,
    comFrente: boolean,
  ): void {
    this.fundo.desenhar(tomada, olhar, tempo);
    if (comFrente) this.frente?.desenhar(tomada, olhar, tempo);
  }

  /** Quanto levou entre dois quadros seguidos: vários lentos em sequência, e o desenho fica menor. */
  contar(ms: number): void {
    if (ms > 24 && ms < 120) this.lentos++;
    else this.lentos = Math.max(0, this.lentos - 2);
    if (this.lentos > 24 && this.nitidez > 0.5) {
      this.nitidez *= 0.8;
      this.lentos = 0;
      this.medir();
    }
  }

  /** deVez: a pessoa saiu da página. Se só girou o aparelho, a próxima cena usa as mesmas telas, e elas ficam. */
  fechar(deVez: boolean): void {
    for (const q of [this.fundo, this.frente]) {
      if (deVez) q?.gl.getExtension('WEBGL_lose_context')?.loseContext();
      else q?.apagarFotos();
    }
  }
}
