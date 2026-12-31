import type { Video } from '../catalogo';
import { montarTocador } from './montar-tocador';
import { doS3, TocadorDoS3 } from './s3';
import type { AvisoDoTocador, OpcoesDoTocador, Tocador } from './tocador';

const CLIPE: Video = { provedor: 's3', id: 'aaaaaaaaaaaaaaaa', chave: null };
const OUTRO: Video = { ...CLIPE, id: 'bbbbbbbbbbbbbbbb' };
const DA_PANDA: Video = {
  provedor: 'panda',
  id: '3b101f05-84aa-4de0-9b64-000000000001',
  chave: 'vz-0a1b2c3d-e4f',
};

describe('O clipe que está na nossa S3', () => {
  let alvo: HTMLElement;
  let avisos: AvisoDoTocador[];
  let recusaSom: boolean;

  const montar = (opcoes: Partial<OpcoesDoTocador> = {}, video = CLIPE): Tocador =>
    montarTocador(video, alvo, { titulo: 'Clipe', tocar: true, mudo: true, ...opcoes }, (a) =>
      avisos.push(a),
    )!;
  const tela = () => alvo.querySelector('video')!;
  const tipos = () => avisos.map((a) => a.tipo);

  beforeEach(() => {
    alvo = document.createElement('div');
    avisos = [];
    recusaSom = false;
    const midia = HTMLMediaElement.prototype;
    vi.spyOn(midia, 'load').mockImplementation(() => undefined);
    vi.spyOn(midia, 'pause').mockImplementation(() => undefined);
    vi.spyOn(midia, 'play').mockImplementation(async function (this: HTMLMediaElement) {
      if (recusaSom && !this.muted)
        throw Object.assign(new Error('sem toque'), { name: 'NotAllowedError' });
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('só aceita a chave de um arquivo nosso', () => {
    expect(doS3(CLIPE)).toBe(true);
    expect(doS3({ ...CLIPE, id: '../segredo' })).toBe(false);
    expect(doS3(DA_PANDA)).toBe(false);
  });

  it('toca, recomeça e avisa onde está', () => {
    expect(montar({ repetir: true })).toBeInstanceOf(TocadorDoS3);
    expect(tela().getAttribute('src')).toBe('/api/public/player/clipe/aaaaaaaaaaaaaaaa');
    expect(tela().loop).toBe(true);
    expect(tela().play).toHaveBeenCalled();
    tela().dispatchEvent(new Event('loadedmetadata'));
    tela().dispatchEvent(new Event('timeupdate'));
    expect(tipos()).toEqual(['pronto', 'tempo']);
  });

  it('à espera da vez, fica parado e sem som no primeiro quadro', () => {
    montar({ tocar: false, noPrimeiroQuadro: true, mudo: false });
    tela().dispatchEvent(new Event('loadedmetadata'));
    expect(tela().play).not.toHaveBeenCalled();
    expect(tela().muted).toBe(true);
    expect(tela().currentTime).toBeGreaterThan(0);
  });

  it('segue sem som quando o navegador não deixa ligar', async () => {
    const tocador = montar();
    recusaSom = true;
    tocador.som(false);
    await vi.waitFor(() => expect(tipos()).toContain('mudo'));
    expect(tela().muted).toBe(true);
  });

  it('troca por outro da S3, e deixa um da Panda para o player dela', () => {
    const tocador = montar();
    expect(tocador.trocar(OUTRO, { titulo: 'Clipe', tocar: true })).toBe(true);
    expect(tela().getAttribute('src')).toContain('bbbbbbbbbbbbbbbb');
    expect(tocador.trocar(DA_PANDA, { titulo: 'Clipe', tocar: true })).toBe(false);
    tocador.desmontar();
    expect(alvo.querySelector('video')).toBeNull();
  });
});
