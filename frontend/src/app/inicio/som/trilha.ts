import { daRaiz } from '../motor/aparelho';
import { Rolagem } from '../motor/rolagem';
import acende from './acende.mp3' with { loader: 'file' };
import amanhecer from './amanhecer.mp3' with { loader: 'file' };
import aro from './aro.mp3' with { loader: 'file' };
import bloco from './bloco.mp3' with { loader: 'file' };
import folha from './folha.mp3' with { loader: 'file' };
import fundo from './fundo.mp3' with { loader: 'file' };
import gira from './gira.mp3' with { loader: 'file' };
import interruptor from './interruptor.mp3' with { loader: 'file' };
import manha from './manha.mp3' with { loader: 'file' };
import mensagem from './mensagem.mp3' with { loader: 'file' };
import noite from './noite.mp3' with { loader: 'file' };
import olho from './olho.mp3' with { loader: 'file' };
import portas from './portas.mp3' with { loader: 'file' };
import sai from './sai.mp3' with { loader: 'file' };

/** Os sons curtos: tocam uma vez, num ponto da rolagem ou quando a pessoa mexe na roda. */
const SONS = {
  acende,
  amanhecer,
  aro,
  bloco,
  folha,
  gira,
  interruptor,
  mensagem,
  olho,
  portas,
  sai,
};
export type NomeDoSom = keyof typeof SONS;

/** O que fica ao fundo, sem parar: a cidade à noite, os pássaros da manhã e uma nota grave. */
const AMBIENTES = { noite, manha, fundo };
type NomeDoAmbiente = keyof typeof AMBIENTES;
/** Quanto de cada ambiente se ouve (0 a 1). */
type Mistura = Partial<Record<NomeDoAmbiente, number>>;

const NOMES_DOS_AMBIENTES = Object.keys(AMBIENTES) as NomeDoAmbiente[];
/** Os arquivos não saíram com o mesmo volume: com estes, os três ficam iguais, e baixos. */
const VOLUME: Record<NomeDoAmbiente, number> = { noite: 0.6, manha: 0.85, fundo: 0.5 };
const VOLUME_DOS_CURTOS = 1.25;
/** Cada ambiente se repete a cada 20 s, sem emenda. O arquivo tem 0,3 s a mais, porque o MP3 mexe um pouco nas pontas. */
const CICLO = 20;
const PONTA = 0.15;

interface Cena {
  onde: string;
  /** O fundo desde que a cena chega ao meio da tela. Sem ele, continua o da cena de cima. */
  fundo?: Mistura;
  /** Enquanto a cena anda, de 0 a 1: o que toca (tom: mais grave ou mais agudo) e o fundo que passa a valer. */
  marcos?: { em: number; toca?: NomeDoSom; tom?: number; fundo?: Mistura }[];
}

/** O roteiro do som, na ordem da página. */
const ROTEIRO: Cena[] = [
  {
    onde: 'app-noite .cena',
    fundo: { noite: 1, fundo: 0.35 },
    marcos: [
      { em: 0.69, toca: 'olho', fundo: { noite: 0.5, fundo: 0.9 } },
      // A luminária apaga.
      { em: 0.87, toca: 'interruptor', tom: 0.9, fundo: { noite: 0.35, fundo: 0.5 } },
    ],
  },
  { onde: 'app-cuidados .pao', fundo: { noite: 0.6, fundo: 0.35 } },
  {
    onde: 'app-cuidados .meta',
    marcos: [
      { em: 0.14, toca: 'aro' },
      { em: 0.46, toca: 'aro', tom: 0.92 },
    ],
  },
  {
    onde: 'app-cuidados .resgate',
    // As mensagens de quem pede são agudas, e as do gestor, graves.
    marcos: [
      { em: 0.1, toca: 'mensagem' },
      { em: 0.26, toca: 'mensagem', tom: 0.75 },
      { em: 0.42, toca: 'mensagem' },
      { em: 0.56, toca: 'mensagem', tom: 0.75 },
    ],
  },
  { onde: 'app-quantas-criancas', fundo: { noite: 0.5, fundo: 0.3 } },
  {
    onde: 'app-amanhecer .cena',
    marcos: [
      { em: 0.08, toca: 'amanhecer', fundo: { noite: 0.6, fundo: 0.5 } },
      { em: 0.3, fundo: { noite: 0.25, manha: 0.5 } },
      { em: 0.55, fundo: { manha: 1 } },
    ],
  },
  {
    onde: 'app-mesa-da-manha .cena',
    fundo: { manha: 0.8 },
    marcos: [
      { em: 0.12, toca: 'folha' },
      { em: 0.43, toca: 'folha', tom: 0.9 },
      { em: 0.75, toca: 'bloco', tom: 0.7 },
    ],
  },
  { onde: '#portal .cena', fundo: { manha: 0.55 } },
  {
    onde: 'app-comece-por-voce .cena',
    fundo: { fundo: 0.9 },
    marcos: [{ em: 0.08, toca: 'acende', fundo: { fundo: 1 } }],
  },
  {
    onde: 'app-passos-do-diagnostico .cena',
    fundo: { fundo: 0.7 },
    // O relatório sai do telefone.
    marcos: [{ em: 0.4, toca: 'folha' }],
  },
  { onde: '.palestra', fundo: { fundo: 0.5 } },
  { onde: 'app-para-empresas', fundo: { manha: 0.45 } },
  { onde: 'app-duvidas', fundo: { manha: 0.3 } },
  {
    onde: 'app-portas .cena',
    fundo: { noite: 0.4, fundo: 0.5 },
    marcos: [
      { em: 0.08, toca: 'portas' },
      { em: 0.3, fundo: { manha: 1, fundo: 0.3 } },
    ],
  },
  { onde: 'app-rodape-do-inicio', fundo: { noite: 0.7 } },
];

/** Os marcos que passam de uma vez, num salto, não tocam. */
const SALTO = 0.25;
/** Entre um som curto e o próximo (s). */
const ESPACO = 0.12;

/** O som do filme: o fundo muda de cena em cena, e os sons curtos tocam no ponto da rolagem em que a coisa acontece. */
export class Trilha {
  /** Baixou tudo. Falha se um dos arquivos não vier. */
  readonly pronta: Promise<unknown>;
  private readonly fundos: GainNode;
  private readonly curtos: GainNode;
  private readonly ambientes = {} as Record<NomeDoAmbiente, GainNode>;
  private readonly sons = new Map<NomeDoSom, AudioBuffer>();
  private readonly soltas: (() => void)[] = [];
  private readonly chegou = ROTEIRO.map(() => 0);
  private readonly andou = ROTEIRO.map(() => 1);
  private mistura?: Mistura;
  private ligada = false;
  private ultimo = -1;
  private espera?: ReturnType<typeof setTimeout>;

  constructor(
    private readonly audio: AudioContext,
    rolagem: Rolagem,
  ) {
    this.fundos = new GainNode(audio, { gain: 0 });
    this.curtos = new GainNode(audio, { gain: 0 });
    this.fundos.connect(audio.destination);
    this.curtos.connect(audio.destination);
    for (const nome of NOMES_DOS_AMBIENTES) {
      this.ambientes[nome] = new GainNode(audio, { gain: 0 });
      this.ambientes[nome].connect(this.fundos);
    }
    this.pronta = Promise.all([
      ...NOMES_DOS_AMBIENTES.map((nome) => this.porAmbiente(nome)),
      ...(Object.keys(SONS) as NomeDoSom[]).map((nome) => this.porSom(nome)),
    ]);
    ROTEIRO.forEach((cena, i) => this.seguir(cena, i, rolagem));
    document.addEventListener('visibilitychange', this.aoTrocarDeAba);
  }

  ligar(sim: boolean): void {
    clearTimeout(this.espera);
    const { audio } = this;
    if (sim) void audio.resume();
    else this.espera = setTimeout(() => void audio.suspend(), 900);
    this.ligada = sim;
    this.curtos.gain.setTargetAtTime(
      sim ? VOLUME_DOS_CURTOS : 0,
      audio.currentTime,
      sim ? 0.004 : 0.15,
    );
    this.fundos.gain.setTargetAtTime(sim ? 1 : 0, audio.currentTime, sim ? 0.6 : 0.15);
    this.soar('interruptor');
  }

  tocar(nome: NomeDoSom, tom = 1): void {
    if (this.ligada && this.audio.currentTime - this.ultimo > ESPACO) this.soar(nome, tom);
  }

  private soar(nome: NomeDoSom, tom = 1): void {
    const { audio } = this;
    const buffer = this.sons.get(nome);
    if (!buffer) return;
    this.ultimo = audio.currentTime;
    const fonte = new AudioBufferSourceNode(audio, { buffer, playbackRate: tom });
    fonte.connect(this.curtos);
    fonte.start();
  }

  /** Some devagar e solta tudo: a pessoa saiu da página. */
  fechar(): void {
    this.soltas.forEach((solta) => solta());
    document.removeEventListener('visibilitychange', this.aoTrocarDeAba);
    clearTimeout(this.espera);
    this.ligada = false;
    for (const { gain } of [this.fundos, this.curtos]) {
      gain.setTargetAtTime(0, this.audio.currentTime, 0.12);
    }
    setTimeout(() => void this.audio.close(), 600);
  }

  private async porAmbiente(nome: NomeDoAmbiente): Promise<void> {
    const buffer = await this.baixar(AMBIENTES[nome]);
    const ciclo = { buffer, loop: true, loopStart: PONTA, loopEnd: PONTA + CICLO };
    const fonte = new AudioBufferSourceNode(this.audio, ciclo);
    fonte.connect(this.ambientes[nome]);
    fonte.start(0, PONTA);
    // Entra devagar a partir de agora.
    this.mistura = undefined;
    this.misturar();
  }

  private async porSom(nome: NomeDoSom): Promise<void> {
    this.sons.set(nome, await this.baixar(SONS[nome]));
    // O clique de quem acabou de ligar.
    if (nome === 'interruptor') this.tocar(nome);
  }

  private async baixar(url: string): Promise<AudioBuffer> {
    const resposta = await fetch(daRaiz(url));
    return this.audio.decodeAudioData(await resposta.arrayBuffer());
  }

  private seguir({ onde, marcos }: Cena, i: number, rolagem: Rolagem): void {
    const el = document.querySelector<HTMLElement>(onde);
    if (!el) return;
    this.soltas.push(
      rolagem.acompanhar(el, 'chegada', (p) => {
        this.chegou[i] = p;
        this.misturar();
      }),
    );
    if (!marcos) return;
    this.soltas.push(
      rolagem.acompanhar(el, 'preso', (p, vendo) => {
        const antes = this.andou[i];
        this.andou[i] = p;
        // Só para a frente: quem volta não ouve tudo de novo.
        if (vendo && p - antes < SALTO) {
          const agora = marcos.find((m) => m.toca && antes < m.em && p >= m.em);
          if (agora) this.tocar(agora.toca!, agora.tom);
        }
        this.misturar();
      }),
    );
  }

  /** O fundo é o do último ponto por onde a página passou. */
  private misturar(): void {
    const agora = this.daqui();
    if (agora === this.mistura) return;
    this.mistura = agora;
    for (const nome of NOMES_DOS_AMBIENTES) {
      const volume = (agora[nome] ?? 0) * VOLUME[nome];
      this.ambientes[nome].gain.setTargetAtTime(volume, this.audio.currentTime, 0.9);
    }
  }

  private daqui(): Mistura {
    for (let i = ROTEIRO.length - 1; i > 0; i--) {
      if (this.chegou[i] < 0.5) continue;
      const { fundo, marcos } = ROTEIRO[i];
      const passou = marcos?.filter((m) => m.fundo && this.andou[i] >= m.em).at(-1);
      const mistura = passou?.fundo ?? fundo;
      if (mistura) return mistura;
    }
    const { fundo, marcos } = ROTEIRO[0];
    return marcos!.filter((m) => this.andou[0] >= m.em).at(-1)?.fundo ?? fundo!;
  }

  private readonly aoTrocarDeAba = () => {
    if (document.hidden) void this.audio.suspend();
    else if (this.ligada) void this.audio.resume();
  };
}
