import { LegendaNaTela, lerLegenda } from './legenda-na-tela';

const ARQUIVO = `WEBVTT
X-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:146673

00:00:00.160 --> 00:00:03.700
Das invenções mais importantes da humanidade

2
00:03.920 --> 00:08.985 align:start position:10%
Através dela, <c.amarelo>capturamos</c> momentos
&amp; &quot;histórias&quot; &copy;

NOTE uma observação de quem escreveu

01:00:00,500 --> 01:00:02,000
Uma hora depois.

00:00:09.000 --> 00:00:08.000
Ao contrário não vale.
`;

describe('A legenda na tela', () => {
  it('lê as falas do arquivo, com ou sem hora, e tira as marcas', () => {
    expect(lerLegenda(ARQUIVO.replaceAll('\n', '\r\n'))).toEqual([
      { de: 0.16, ate: 3.7, texto: 'Das invenções mais importantes da humanidade' },
      { de: 3.92, ate: 8.985, texto: 'Através dela, capturamos momentos\n& "histórias" &copy;' },
      { de: 3600.5, ate: 3602, texto: 'Uma hora depois.' },
    ]);
    expect(lerLegenda('<html>não existe</html>')).toEqual([]);
  });

  describe('com o vídeo andando', () => {
    let legenda: LegendaNaTela;
    const naTela = () => legenda.elemento.shadowRoot!.querySelector('span')!.textContent;

    beforeEach(async () => {
      vi.useFakeTimers();
      vi.stubGlobal('fetch', async () => new Response(ARQUIVO));
      legenda = new LegendaNaTela();
      await legenda.escolher('https://um.lugar/pt-BR.vtt');
    });
    afterEach(() => {
      legenda.desmontar();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    it('troca na hora certa entre um aviso do player e outro, na velocidade do vídeo', () => {
      legenda.passar(3.6, 2);
      expect(naTela()).toContain('Das invenções');
      vi.advanceTimersByTime(51);
      expect(naTela()).toBe('');
      vi.advanceTimersByTime(110);
      expect(naTela()).toContain('Através dela');
    });

    it('parado, fica na fala em que parou', () => {
      legenda.passar(3.6, 0);
      vi.advanceTimersByTime(60_000);
      expect(naTela()).toContain('Das invenções');
    });

    it('desligada, some na hora; o arquivo que chega depois não a traz de volta', async () => {
      legenda.passar(1, 1);
      const atrasada = legenda.escolher('https://um.lugar/en.vtt');
      void legenda.escolher(null);
      await atrasada;
      expect(naTela()).toBe('');
    });
  });
});
