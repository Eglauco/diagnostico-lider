import type { Video } from '../catalogo';
import { daPanda, TocadorDaPanda } from './panda';
import type { AvisoDoTocador, OpcoesDoTocador } from './tocador';

const CASA = 'https://player-vz-ded14ebd-85a.tv.pandavideo.com.br';
const AULA: Video = {
  provedor: 'panda',
  id: '3b101f05-84aa-4de0-9b64-71f1855388af',
  chave: 'vz-ded14ebd-85a',
};
const OUTRA: Video = { ...AULA, id: '9c21a7e0-1111-4de0-9b64-71f1855388af' };
const CHROME =
  'Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0 Mobile/15E148 Safari/604.1';

describe('O vídeo da Panda Video', () => {
  let alvo: HTMLElement;
  let avisos: AvisoDoTocador[];
  let ordens: { type?: string; parameter?: unknown }[];
  let tocador: TocadorDaPanda;

  /** Quem abre o portal, e se a pessoa já tocou na página. */
  function navegador(userAgent: string, hasBeenActive: boolean): void {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    Object.defineProperty(navigator, 'userActivation', {
      configurable: true,
      value: { hasBeenActive },
    });
  }
  const quadro = () => alvo.querySelector('iframe')!;
  const parametros = () => new URL(quadro().src).searchParams;
  const tipos = () => avisos.map((a) => a.tipo);
  const pedidas = () => ordens.map((o) => o.type);

  function montar(opcoes: Partial<OpcoesDoTocador> = {}, video = AULA): void {
    tocador = new TocadorDaPanda(video, alvo, { titulo: 'A aula', tocar: true, ...opcoes }, (a) =>
      avisos.push(a),
    );
    escutar();
  }
  /** As ordens que vão para o iframe de agora. */
  function escutar(): void {
    vi.spyOn(quadro().contentWindow!, 'postMessage').mockImplementation((ordem: unknown) => {
      ordens.push(ordem as { type?: string });
    });
  }
  function chega(data: Record<string, unknown>, origin = CASA): void {
    const source = quadro().contentWindow;
    window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
  }
  const conta = (message: string, currentTime = 0, video = AULA) =>
    chega({ message: 'panda_' + message, video: video.id, currentTime });
  const retrato = (p: Record<string, unknown>, video = AULA) =>
    chega({ message: 'panda_allData', video: video.id, playerData: p });

  function carregou(duracao = 107, video = AULA): void {
    conta('ready', 0, video);
    conta('canplay', 0, video);
    retrato({ duration: duracao, paused: true, muted: false, volume: 1 }, AULA);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    alvo = document.createElement('div');
    document.body.append(alvo);
    avisos = [];
    ordens = [];
    navegador(CHROME, true);
  });
  afterEach(() => {
    tocador?.desmontar();
    alvo.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('só aceita códigos com a forma dos dela', () => {
    expect(daPanda(AULA)).toBe(true);
    expect(daPanda({ ...AULA, id: '3b101f05"onload=' })).toBe(false);
    expect(daPanda({ ...AULA, chave: 'vz-1.tv.outro.com/' })).toBe(false);
    expect(daPanda({ ...AULA, chave: null })).toBe(false);
    expect(daPanda({ ...AULA, provedor: 'vimeo' })).toBe(false);
  });

  it('abre sem nada por cima, do segundo pedido, e espera o vídeo carregar para tocar com som', () => {
    montar({ inicio: 40.6, volume: 0.4 });
    expect(quadro().src.startsWith(`${CASA}/embed/?v=${AULA.id}&`)).toBe(true);
    expect(parametros().get('controls')).toBe(' ');
    expect(parametros().get('startTime')).toBe('40');
    expect(parametros().get('autoplay')).toBe('false');
    expect(parametros().has('muted')).toBe(false);

    conta('ready');
    expect(pedidas()).toEqual(['disable_all_controls']);
    conta('canplay', 40);
    retrato({ duration: 107, paused: true });
    expect(avisos).toEqual([{ tipo: 'pronto', duracao: 107, velocidades: true }]);
    expect(ordens).toContainEqual({ type: 'volume', parameter: 0.4 });
    expect(pedidas().at(-1)).toBe('play');

    conta('play', 40);
    conta('timeupdate', 40);
    expect(tipos()).toEqual(['pronto', 'tocando', 'tempo']);
    conta('timeupdate', 40.25);
    expect(tipos()).toEqual(['pronto', 'tocando', 'tempo', 'andou', 'tempo']);
  });

  it('quem escuta pode mudar o ponto e segurar o vídeo antes de ele começar', () => {
    tocador = new TocadorDaPanda(AULA, alvo, { titulo: 'A aula', tocar: true }, (a) => {
      avisos.push(a);
      if (a.tipo === 'pronto') {
        tocador.ir(62);
        tocador.pausar();
      }
    });
    escutar();
    carregou();
    expect(ordens).toContainEqual({ type: 'currentTime', parameter: 62 });
    expect(pedidas()).not.toContain('play');
    // O que ainda chega de antes do pulo não leva o marcador de volta.
    conta('timeupdate', 0);
    expect(tipos()).toEqual(['pronto']);
    conta('timeupdate', 62);
    expect(avisos.at(-1)).toEqual({ tipo: 'tempo', segundos: 62, duracao: 107 });
  });

  it.each([
    ['sem um toque na página', CHROME, false],
    ['no iPhone', IPHONE, true],
  ])('%s, já começa sem som e conta isso', (_, userAgent, tocou) => {
    navegador(userAgent, tocou);
    montar();
    expect(parametros().get('autoplay')).toBe('true');
    expect(parametros().get('muted')).toBe('true');
    conta('ready');
    conta('play');
    conta('canplay');
    retrato({ duration: 107, paused: false, muted: true, volume: 1 });
    expect(tipos()).toEqual(['mudo', 'pronto', 'tocando']);
    tocador.som(false, 1);
    expect(ordens.at(-1)).toEqual({ type: 'volume', parameter: 1 });
  });

  it('o play que o navegador recusa volta sem som, do mesmo ponto; recusado de novo, espera a pessoa', () => {
    montar({ inicio: 30 });
    carregou();
    const primeiro = quadro();
    // Um celular lento pode só estar demorando a responder.
    vi.advanceTimersByTime(2500);
    expect(quadro()).toBe(primeiro);
    vi.advanceTimersByTime(1000);
    expect(quadro()).not.toBe(primeiro);
    expect(parametros().get('muted')).toBe('true');
    expect(parametros().get('startTime')).toBe('30');
    expect(tipos()).toEqual(['pronto', 'esperando', 'mudo']);

    escutar();
    carregou();
    vi.advanceTimersByTime(1500);
    expect(avisos.at(-1)).toEqual({ tipo: 'pausado', recusado: true });
    const quantas = avisos.length;
    vi.advanceTimersByTime(60_000);
    expect(avisos.length).toBe(quantas);
  });

  it('o som que pausa o vídeo já andando sai logo', () => {
    montar({ mudo: true });
    carregou();
    conta('play');
    conta('timeupdate', 1);
    const primeiro = quadro();
    tocador.som(false, 1);
    conta('pause', 1);
    vi.advanceTimersByTime(1000);
    expect(quadro()).toBe(primeiro);
    vi.advanceTimersByTime(500);
    expect(quadro()).not.toBe(primeiro);
    expect(avisos.at(-1)).toEqual({ tipo: 'mudo' });
    expect(tipos()).not.toContain('pausado');
  });

  it('reconhece o aviso de 6 segundos que ela toca no lugar do vídeo', () => {
    montar({ esperado: 300 });
    carregou(6.082666);
    expect(avisos).toEqual([{ tipo: 'falhou', motivo: 'equipe' }]);
    expect(quadro()).toBeNull();

    avisos = [];
    montar({ mudo: true, repetir: true });
    carregou(6.006);
    expect(avisos).toEqual([{ tipo: 'falhou', motivo: 'equipe' }]);

    // Um clipe que tem mesmo 6 segundos toca.
    avisos = [];
    montar({ mudo: true, repetir: true, esperado: 6 });
    carregou(6.08);
    expect(tipos()).toEqual(['pronto']);
  });

  it('conta que parou para carregar, que voltou a andar e que não carregou', () => {
    montar();
    carregou();
    conta('play');
    conta('timeupdate', 0.3);
    avisos = [];
    vi.advanceTimersByTime(1000);
    expect(tipos()).toEqual(['esperando']);
    vi.advanceTimersByTime(25_000);
    expect(avisos.slice(1)).toEqual([{ tipo: 'falhou', motivo: 'conexao' }]);
    conta('timeupdate', 0.6);
    expect(tipos()).toEqual(['esperando', 'falhou', 'andou', 'tempo']);
  });

  it('sem resposta nenhuma, avisa que é a conexão', () => {
    montar();
    vi.advanceTimersByTime(19_000);
    expect(avisos).toEqual([]);
    vi.advanceTimersByTime(2000);
    expect(avisos).toEqual([{ tipo: 'falhou', motivo: 'conexao' }]);
  });

  describe('quando a internet cai', () => {
    let rede: boolean;
    let primeiro: HTMLIFrameElement;

    beforeEach(() => {
      rede = false;
      vi.stubGlobal('fetch', async () => {
        if (!rede) throw new TypeError('Failed to fetch');
        return new Response('{}');
      });
      montar({ inicio: 30 });
      carregou();
      conta('play');
      conta('timeupdate', 47.6);
      avisos = [];
      ordens = [];
      primeiro = quadro();
    });
    afterEach(() => vi.unstubAllGlobals());

    /** Com uns 10 segundos sem rede, ela solta o vídeo: o tempo vai a zero, e o retrato vem sem a duração. */
    function solta(): void {
      conta('timeupdate', 0);
      retrato({ duration: 0, paused: true, muted: false, volume: 1 });
    }
    /** O player montado de novo, tocando do ponto. */
    function volta(): void {
      escutar();
      carregou();
      conta('play');
      conta('timeupdate', 47.3);
    }

    it('guarda o ponto, mostra que espera e volta sozinho ao mesmo segundo, com som', async () => {
      solta();
      expect(avisos).toEqual([{ tipo: 'esperando' }]);
      await vi.advanceTimersByTimeAsync(8_000);
      expect(quadro()).toBe(primeiro);

      rede = true;
      await vi.advanceTimersByTimeAsync(3_500);
      expect(quadro()).not.toBe(primeiro);
      expect(parametros().get('startTime')).toBe('47');
      expect(parametros().get('muted')).toBeNull();
      volta();
      expect(pedidas()).toContain('play');
      expect(avisos.slice(1)).toEqual([
        { tipo: 'andou' },
        { tipo: 'tempo', segundos: 47.3, duracao: 107 },
      ]);
    });

    it('se ela voltar antes de nós, e do começo, leva o vídeo ao ponto e à velocidade', () => {
      tocador.velocidade(1.5);
      solta();
      ordens = [];
      conta('canplay', 0);
      retrato({ duration: 107, paused: true, muted: false, volume: 1 });
      expect(ordens).toContainEqual({ type: 'currentTime', parameter: 47.6 });
      expect(ordens).toContainEqual({ type: 'speed', parameter: 1.5 });
      expect(pedidas().at(-1)).toBe('play');
      conta('play', 0);
      conta('timeupdate', 0.2);
      expect(tipos()).toEqual(['esperando']);
      conta('timeupdate', 47.7);
      expect(tipos()).toEqual(['esperando', 'andou', 'tempo']);
      expect(quadro()).toBe(primeiro);
    });

    it('quem pausa nessa hora fica em paz; o play retoma do ponto', async () => {
      solta();
      tocador.pausar();
      expect(tipos()).toEqual(['esperando', 'pausado']);
      rede = true;
      await vi.advanceTimersByTimeAsync(40_000);
      expect(quadro()).toBe(primeiro);
      expect(tipos()).toEqual(['esperando', 'pausado']);

      tocador.tocar();
      expect(avisos.at(-1)).toEqual({ tipo: 'esperando' });
      await vi.advanceTimersByTimeAsync(500);
      expect(quadro()).not.toBe(primeiro);
      expect(parametros().get('startTime')).toBe('47');
    });

    it('avisa quando demora, segue tentando, e a volta tira o aviso', async () => {
      solta();
      await vi.advanceTimersByTimeAsync(26_000);
      expect(avisos.at(-1)).toEqual({ tipo: 'falhou', motivo: 'conexao' });
      rede = true;
      await vi.advanceTimersByTimeAsync(3_500);
      // Na volta, a rede cai outra vez: o player novo nem responde.
      const segundo = quadro();
      expect(segundo).not.toBe(primeiro);
      rede = false;
      await vi.advanceTimersByTimeAsync(24_000);
      expect(quadro()).toBe(segundo);
      rede = true;
      await vi.advanceTimersByTimeAsync(3_500);
      expect(quadro()).not.toBe(segundo);
      volta();
      expect(tipos()).toEqual(['esperando', 'falhou', 'andou', 'tempo']);
    });

    it('o vídeo que cai sempre no mesmo ponto não é a rede: para de tentar e avisa', async () => {
      rede = true;
      for (let queda = 1; queda <= 3; queda++) {
        const antes = quadro();
        solta();
        await vi.advanceTimersByTimeAsync(3_500);
        expect(quadro()).not.toBe(antes);
        volta();
      }
      const ultimo = quadro();
      solta();
      await vi.advanceTimersByTimeAsync(300);
      expect(avisos.at(-1)).toEqual({ tipo: 'falhou', motivo: 'conexao' });
      await vi.advanceTimersByTimeAsync(60_000);
      expect(quadro()).toBe(ultimo);
    });
  });

  it('ao acabar, para; o que repete não conta a volta', () => {
    montar();
    carregou();
    conta('play');
    conta('timeupdate', 106.8);
    avisos = [];
    conta('pause', 107);
    conta('ended', 107);
    expect(tipos()).toEqual(['pausado', 'acabou']);

    tocador.desmontar();
    montar({ mudo: true, repetir: true });
    expect(parametros().get('restartAfterEnd')).toBe('true');
    carregou();
    conta('play');
    conta('timeupdate', 106.8);
    avisos = [];
    conta('pause', 107);
    conta('ended', 107);
    conta('play', 0);
    conta('timeupdate', 0.2);
    expect(tipos()).toEqual(['tempo']);
  });

  it('o clipe da fila para no primeiro quadro, e o próximo entra no mesmo player', () => {
    const clipe = { tocar: false, noPrimeiroQuadro: true, mudo: true, repetir: true, esperado: 40 };
    montar(clipe);
    expect(parametros().get('muted')).toBe('true');
    carregou(40);
    conta('play');
    expect(tipos()).toEqual(['pronto']);
    conta('timeupdate', 0.2);
    expect(tipos()).toEqual(['pronto', 'andou', 'tempo']);
    expect(pedidas().at(-1)).toBe('pause');

    const antes = quadro();
    avisos = [];
    expect(tocador.trocar(OUTRA, { titulo: 'Outro', ...clipe, tocar: true })).toBe(true);
    expect(quadro()).toBe(antes);
    expect(ordens.at(-1)).toEqual({
      type: 'redirect_video',
      parameter: { videoId: OUTRA.id },
    });
    // O que ainda chega do anterior não conta.
    conta('timeupdate', 0.5);
    retrato({ duration: 40, paused: false });
    expect(avisos).toEqual([]);
    carregou(40, OUTRA);
    expect(tipos()).toEqual(['pronto']);

    // De outra biblioteca, o player dela não alcança.
    const longe = { ...OUTRA, chave: 'vz-11111111-111' };
    expect(tocador.trocar(longe, { titulo: 'Outro', ...clipe })).toBe(false);
  });

  it('o iPhone não obedece ao volume: para tirar o som, monta de novo', () => {
    montar();
    carregou();
    conta('play');
    conta('timeupdate', 12.7);
    tocador.som(true);
    const antes = quadro();
    retrato({ duration: 107, paused: false, muted: false, volume: 1 });
    expect(quadro()).toBe(antes);
    vi.advanceTimersByTime(1100);
    conta('timeupdate', 13.8);
    retrato({ duration: 107, paused: false, muted: false, volume: 1 });
    expect(quadro()).not.toBe(antes);
    expect(parametros().get('muted')).toBe('true');
    expect(parametros().get('startTime')).toBe('13');
  });

  it('o play e a pausa das teclas do aparelho valem como os da pessoa', () => {
    montar();
    carregou();
    conta('play');
    conta('timeupdate', 5);
    avisos = [];
    conta('pause', 5);
    conta('play', 5);
    conta('timeupdate', 5.3);
    expect(tipos()).toEqual(['pausado', 'tocando', 'tempo']);
    expect(pedidas().at(-1)).not.toBe('pause');
  });

  it('não escuta mais ninguém', () => {
    montar();
    chega({ message: 'panda_ready', video: AULA.id }, 'https://outro.com');
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { message: 'panda_ready', video: AULA.id },
        origin: CASA,
        source: window,
      }),
    );
    expect(ordens).toEqual([]);
  });
});
