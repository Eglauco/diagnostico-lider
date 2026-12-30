import type { Video } from '../catalogo';
import { type Avisar, nomeDoIdioma, type OpcoesDoTocador, quadroDo, type Tocador } from './tocador';

/**
 * O que vale para todo vídeo do Vimeo: sem rastrear quem assiste (dnt, pela LGPD), sem o nome, a foto e o título do dono por cima,
 * tocando dentro da página no iPhone e sem pausar quando outro começa.
 */
const BASE = {
  dnt: '1',
  title: '0',
  byline: '0',
  portrait: '0',
  playsinline: '1',
  autopause: '0',
  pip: '0',
  controls: '0',
  keyboard: '0',
};

/** Sem resposta do player dele depois disto, não vai vir. */
const SEM_RESPOSTA = 20_000;
/** Os erros que só a equipe resolve no cadastro: bloqueado para o portal, apagado ou com senha. */
const SO_A_EQUIPE = ['PrivacyError', 'NotFoundError', 'PasswordError'];

/** O que usamos do SDK dele (https://developer.vimeo.com/player/sdk/reference). */
interface PlayerDoVimeo {
  on(evento: string, ouvir: (dados: DadosDoAviso) => void): void;
  ready(): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  getDuration(): Promise<number>;
  setCurrentTime(segundos: number): Promise<unknown>;
  setVolume(volume: number): Promise<unknown>;
  setMuted(mudo: boolean): Promise<unknown>;
  getMuted(): Promise<boolean>;
  setPlaybackRate(valor: number): Promise<unknown>;
  getTextTracks(): Promise<{ language: string; kind: string; label: string }[]>;
  enableTextTrack(idioma: string, tipo: string): Promise<unknown>;
  disableTextTrack(): Promise<unknown>;
  destroy(): Promise<void>;
}

interface DadosDoAviso {
  seconds?: number;
  duration?: number;
  percent?: number;
  name?: string;
  /** Nos erros: a ordem nossa que foi recusada (cada uma já tem a sua saída). */
  method?: string;
}

type SdkDoVimeo = new (quadro: HTMLIFrameElement) => PlayerDoVimeo;

const nada = () => undefined;

/** O endereço só leva números no código e letras e números na chave. */
export const doVimeo = (video: Video): boolean =>
  video.provedor === 'vimeo' &&
  /^\d+$/.test(video.id) &&
  (!video.chave || /^[0-9a-zA-Z]+$/.test(video.chave));

let sdk: Promise<SdkDoVimeo> | undefined;

/** O SDK só é baixado quando aparece um vídeo de lá. Sem internet, a próxima tentativa baixa de novo. */
function sdkDoVimeo(): Promise<SdkDoVimeo> {
  sdk ??= new Promise<SdkDoVimeo>((pronto, falhou) => {
    const script = document.createElement('script');
    const naoVeio = () => {
      sdk = undefined;
      script.remove();
      falhou(new Error('O SDK do Vimeo não carregou.'));
    };
    script.src = 'https://player.vimeo.com/api/player.js';
    script.onload = () => {
      const achado = (window as { Vimeo?: { Player?: SdkDoVimeo } }).Vimeo?.Player;
      if (achado) pronto(achado);
      else naoVeio();
    };
    script.onerror = naoVeio;
    document.head.append(script);
  });
  return sdk;
}

/**
 * Um vídeo do Vimeo, onde eles ficavam até 28/12/2026: só para os que ainda estão lá. Quando nenhum conteúdo usar mais um vídeo de
 * lá, este arquivo sai inteiro, com as linhas dele em montar-tocador.ts.
 */
export class TocadorDoVimeo implements Tocador {
  private readonly quadro: HTMLIFrameElement;
  private player: PlayerDoVimeo | null = null;
  private readonly semResposta: ReturnType<typeof setTimeout>;
  private desmontado = false;
  private pronto = false;
  private quer: boolean;
  private mudo: boolean;
  private volume: number;
  private duracao = 0;
  private legendas: { language: string; kind: string; label: string }[] = [];

  constructor(
    video: Video,
    alvo: HTMLElement,
    private readonly opcoes: OpcoesDoTocador,
    private readonly avisar: Avisar,
  ) {
    this.quer = opcoes.tocar;
    this.mudo = !!opcoes.mudo || !!opcoes.noPrimeiroQuadro;
    this.volume = opcoes.volume ?? 1;
    const sozinho = this.mudo && (opcoes.tocar || !!opcoes.noPrimeiroQuadro);
    const busca = new URLSearchParams({
      ...(video.chave ? { h: video.chave } : {}),
      ...BASE,
      autoplay: sozinho ? '1' : '0',
      muted: this.mudo ? '1' : '0',
      loop: opcoes.repetir ? '1' : '0',
    });
    this.quadro = quadroDo(`https://player.vimeo.com/video/${video.id}?${busca}`, opcoes.titulo);
    alvo.replaceChildren(this.quadro);
    this.semResposta = setTimeout(() => this.falhou(null), SEM_RESPOSTA);
    sdkDoVimeo()
      .then((Sdk) => {
        if (this.desmontado) return;
        this.player = new Sdk(this.quadro);
        this.ouvir(this.player);
        return this.comecar(this.player);
      })
      .catch((erro: unknown) => this.falhou(erro));
  }

  tocar(): void {
    this.quer = true;
    if (this.pronto) void this.play();
  }

  pausar(): void {
    this.quer = false;
    void this.player?.pause().catch(nada);
  }

  ir(segundos: number): void {
    void this.player?.setCurrentTime(segundos).catch(nada);
  }

  som(mudo: boolean, volume = this.volume): void {
    this.mudo = mudo;
    this.volume = volume;
    void this.player?.setMuted(mudo).catch(nada);
    if (!mudo) void this.player?.setVolume(volume).catch(nada);
  }

  velocidade(valor: number): void {
    void this.player?.setPlaybackRate(valor).catch(nada);
  }

  legenda(idioma: string | null): void {
    const faixa = this.legendas.find((l) => l.language === idioma);
    if (faixa) void this.player?.enableTextTrack(faixa.language, faixa.kind).catch(nada);
    else void this.player?.disableTextTrack().catch(nada);
  }

  trocar(): boolean {
    return false;
  }

  desmontar(): void {
    this.desmontado = true;
    clearTimeout(this.semResposta);
    void this.player?.destroy().catch(nada);
    this.quadro.remove();
  }

  private ouvir(player: PlayerDoVimeo): void {
    const quando = (evento: string, acao: (dados: DadosDoAviso) => void) =>
      player.on(evento, (dados) => {
        if (!this.desmontado) acao(dados);
      });
    quando('play', () => this.avisar({ tipo: 'tocando' }));
    quando('playing', () => this.avisar({ tipo: 'andou' }));
    quando('bufferstart', () => this.avisar({ tipo: 'esperando' }));
    quando('bufferend', () => this.avisar({ tipo: 'andou' }));
    quando('pause', () => this.avisar({ tipo: 'pausado' }));
    quando('ended', () => {
      if (!this.opcoes.repetir) this.avisar({ tipo: 'acabou' });
    });
    quando('progress', ({ percent }) => this.avisar({ tipo: 'carregado', parte: percent ?? 0 }));
    quando('timeupdate', ({ seconds = 0, duration }) => {
      if (duration) this.duracao = duration;
      if (!this.quer) void player.pause().catch(nada);
      this.avisar({ tipo: 'tempo', segundos: seconds, duracao: this.duracao });
    });
    quando('error', (erro) => {
      if (!erro.method) this.falhou(erro);
    });
  }

  private async comecar(player: PlayerDoVimeo): Promise<void> {
    await player.ready();
    this.duracao = await player.getDuration();
    const { inicio = 0 } = this.opcoes;
    // O pulo só responde quando o vídeo carrega, e ele só carrega no play: quem espera a resposta nunca dá o play.
    if (inicio > 0 && inicio < this.duracao - 2) this.ir(inicio);
    if (!this.mudo) await player.setVolume(this.volume).catch(nada);
    // A conta de lá é que libera mudar a velocidade: os controles só mostram o botão se este vídeo aceitar.
    const velocidades = await player.setPlaybackRate(1).then(
      () => true,
      () => false,
    );
    if (this.opcoes.legendas) {
      this.legendas = await player.getTextTracks().catch(() => []);
      if (this.legendas.length && !this.desmontado)
        this.avisar({
          tipo: 'legendas',
          legendas: this.legendas.map((l) => ({
            idioma: l.language,
            nome: nomeDoIdioma(l.language, l.label),
          })),
        });
    }
    if (this.desmontado) return;
    clearTimeout(this.semResposta);
    this.pronto = true;
    this.quadro.style.visibility = '';
    this.avisar({ tipo: 'pronto', duracao: this.duracao, velocidades });
    if (this.quer) await this.play();
  }

  private async play(): Promise<void> {
    const player = this.player;
    if (!player) return;
    try {
      await player.setMuted(this.mudo);
      await player.play();
      // Sem um toque antes, o navegador só deixa o vídeo começar sem som. Quase sempre é o player dele que o tira, sem dizer nada.
      if (!this.mudo && (await player.getMuted())) this.ficouMudo();
    } catch {
      if (this.desmontado || !this.quer) return;
      if (!this.mudo) this.ficouMudo();
      await player.setMuted(true).catch(nada);
      await player.play().catch(() => {
        if (this.quer) this.avisar({ tipo: 'pausado', recusado: true });
      });
    }
  }

  private ficouMudo(): void {
    this.mudo = true;
    if (!this.desmontado) this.avisar({ tipo: 'mudo' });
  }

  private falhou(erro: unknown): void {
    if (this.desmontado) return;
    // O que o player dele escreve quando não abre o vídeo ficaria por baixo do nosso aviso.
    if (!this.pronto) this.quadro.style.visibility = 'hidden';
    const nome = (erro as { name?: string } | null)?.name ?? '';
    this.avisar({ tipo: 'falhou', motivo: SO_A_EQUIPE.includes(nome) ? 'equipe' : 'conexao' });
  }
}
