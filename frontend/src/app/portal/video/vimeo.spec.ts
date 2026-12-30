import type { Video } from '../catalogo';
import type { AvisoDoTocador, OpcoesDoTocador } from './tocador';
import { doVimeo, TocadorDoVimeo } from './vimeo';

const AULA: Video = { provedor: 'vimeo', id: '343058726', chave: null };

/** O SDK dele, de mentira: guarda as ordens e deixa o teste contar o que o player faria. */
class SdkFalso {
  static agora: SdkFalso;
  static recusaSom = false;
  static tiraOSom = false;
  static naoAbre = false;
  readonly ordens: string[] = [];
  private readonly ouvintes = new Map<string, (dados: object) => void>();
  private mudo = false;
  readonly getMuted = async () => this.mudo;

  constructor(readonly quadro: HTMLIFrameElement) {
    SdkFalso.agora = this;
  }
  conta(evento: string, dados: object = {}): void {
    this.ouvintes.get(evento)?.(dados);
  }
  on(evento: string, ouvir: (dados: object) => void): void {
    this.ouvintes.set(evento, ouvir);
  }
  private async fez(ordem: string): Promise<void> {
    this.ordens.push(ordem);
  }
  readonly ready = async () => {
    if (SdkFalso.naoAbre) throw Object.assign(new Error(), { name: 'PrivacyError' });
  };
  readonly getDuration = async () => 300;
  readonly getTextTracks = async () => [{ language: 'pt-BR', kind: 'captions', label: 'pt' }];
  /** O de verdade só responde a um pulo depois do play. */
  readonly setCurrentTime = (s: number) => {
    void this.fez('ir ' + s);
    return new Promise<void>(() => undefined);
  };
  readonly setVolume = (v: number) => this.fez('volume ' + v);
  readonly setPlaybackRate = (v: number) => this.fez('velocidade ' + v);
  readonly enableTextTrack = (idioma: string) => this.fez('legenda ' + idioma);
  readonly disableTextTrack = () => this.fez('sem legenda');
  readonly pause = () => this.fez('pausa');
  readonly destroy = () => this.fez('fim');
  async setMuted(mudo: boolean): Promise<void> {
    this.mudo = mudo;
    await this.fez(mudo ? 'sem som' : 'com som');
  }
  async play(): Promise<void> {
    await this.fez('play');
    if (SdkFalso.recusaSom && !this.mudo) throw new Error('NotAllowedError');
    if (SdkFalso.tiraOSom) this.mudo = true;
  }
}

describe('O vídeo que ainda está no Vimeo', () => {
  let alvo: HTMLElement;
  let avisos: AvisoDoTocador[];
  let tocador: TocadorDoVimeo;

  async function montar(opcoes: Partial<OpcoesDoTocador> = {}, video = AULA): Promise<SdkFalso> {
    tocador = new TocadorDoVimeo(video, alvo, { titulo: 'A aula', tocar: true, ...opcoes }, (a) =>
      avisos.push(a),
    );
    await vi.waitFor(() => expect(avisos.some((a) => a.tipo === 'pronto')).toBe(true));
    await Promise.resolve();
    return SdkFalso.agora;
  }
  const tipos = () => avisos.map((a) => a.tipo);

  beforeEach(() => {
    alvo = document.createElement('div');
    avisos = [];
    SdkFalso.recusaSom = SdkFalso.tiraOSom = SdkFalso.naoAbre = false;
    Object.assign(window, { Vimeo: { Player: SdkFalso } });
    // O script de verdade não é baixado: diz logo que chegou.
    vi.spyOn(document.head, 'append').mockImplementation((script) => {
      (script as HTMLScriptElement).onload?.(new Event('load'));
    });
  });
  afterEach(() => {
    tocador?.desmontar();
    vi.restoreAllMocks();
  });

  it('só aceita o que tem a forma de um código dele', () => {
    expect(doVimeo(AULA)).toBe(true);
    expect(doVimeo({ ...AULA, chave: 'a1b2c3' })).toBe(true);
    expect(doVimeo({ ...AULA, id: '1?x=1' })).toBe(false);
    expect(doVimeo({ ...AULA, provedor: 'panda' })).toBe(false);
  });

  it('começa de onde a pessoa parou, com som, e conta o que acontece', async () => {
    const sdk = await montar({ inicio: 90, legendas: true }, { ...AULA, chave: 'a1b2' });
    expect(sdk.quadro.src).toContain('https://player.vimeo.com/video/343058726?h=a1b2&dnt=1');
    expect(sdk.ordens).toEqual(['ir 90', 'volume 1', 'velocidade 1', 'com som', 'play']);
    sdk.conta('play');
    sdk.conta('playing');
    sdk.conta('timeupdate', { seconds: 90.2, duration: 300 });
    sdk.conta('ended');
    expect(tipos()).toEqual(['legendas', 'pronto', 'tocando', 'andou', 'tempo', 'acabou']);
    tocador.legenda('pt-BR');
    expect(sdk.ordens.at(-1)).toBe('legenda pt-BR');
  });

  it('o som que o navegador recusa: segue sem ele e conta', async () => {
    SdkFalso.recusaSom = true;
    const sdk = await montar();
    await vi.waitFor(() => expect(tipos()).toEqual(['pronto', 'mudo']));
    expect(sdk.ordens.slice(-4)).toEqual(['com som', 'play', 'sem som', 'play']);
  });

  it('o som que o player dele tira sozinho para poder começar também é contado', async () => {
    SdkFalso.tiraOSom = true;
    const sdk = await montar();
    await vi.waitFor(() => expect(tipos()).toEqual(['pronto', 'mudo']));
    expect(sdk.ordens.at(-1)).toBe('play');
  });

  it('o vídeo que saiu de lá é com a equipe', async () => {
    const sdk = await montar();
    sdk.conta('error', { name: 'NotFoundError' });
    expect(avisos.at(-1)).toEqual({ tipo: 'falhou', motivo: 'equipe' });
    expect(sdk.quadro.style.visibility).toBe('');
  });

  it('o que ele nem abre some da tela, para o nosso aviso ficar limpo', async () => {
    SdkFalso.naoAbre = true;
    tocador = new TocadorDoVimeo(AULA, alvo, { titulo: 'A aula', tocar: true }, (a) =>
      avisos.push(a),
    );
    await vi.waitFor(() => expect(tipos()).toEqual(['falhou']));
    expect(alvo.querySelector('iframe')!.style.visibility).toBe('hidden');
  });
});
