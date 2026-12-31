import type { Video } from '../catalogo';
import type { Avisar, OpcoesDoTocador, Tocador } from './tocador';

/** Um clipe que está na nossa S3: o código dele é a chave do arquivo, e o servidor leva ao endereço. */
export const doS3 = (video: Video): boolean =>
  video.provedor === 's3' && /^[0-9a-f]{16}$/.test(video.id);

/** Parado à espera da vez, o iPhone só mostra o primeiro quadro depois de um pulo. */
const PRIMEIRO_QUADRO = 0.05;

/**
 * Atalho provisório (31/12/2026): um clipe em MP4 na nossa S3, para o app ter os primeiros clipes antes de a Panda Video ter os vídeos
 * em pé. Só faz o que um clipe pede. Quando nenhum clipe usar mais, este arquivo sai inteiro, com o que cita o 's3' (README, "O atalho
 * dos primeiros clipes").
 */
export class TocadorDoS3 implements Tocador {
  private readonly tela = document.createElement('video');
  private readonly fim = new AbortController();
  private quer = false;

  constructor(
    video: Video,
    alvo: HTMLElement,
    opcoes: OpcoesDoTocador,
    private readonly avisar: Avisar,
  ) {
    this.tela.setAttribute('playsinline', '');
    this.tela.preload = 'auto';
    this.tela.tabIndex = -1;
    this.tela.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none';
    this.ouvir();
    this.abrir(video, opcoes);
    alvo.replaceChildren(this.tela);
  }

  tocar(): void {
    this.quer = true;
    void this.play();
  }

  pausar(): void {
    this.quer = false;
    this.tela.pause();
  }

  ir(segundos: number): void {
    this.tela.currentTime = segundos;
  }

  som(mudo: boolean, volume = this.tela.volume): void {
    this.tela.muted = mudo;
    this.tela.volume = volume;
    // Sem um toque antes, o navegador para o vídeo que ganha som: o play de novo vê se ele deixa.
    if (!mudo && this.quer) void this.play();
  }

  velocidade(valor: number): void {
    this.tela.playbackRate = valor;
  }

  legenda(): void {
    /* a fala já vem escrita no clipe */
  }

  trocar(video: Video, opcoes: OpcoesDoTocador): boolean {
    if (!doS3(video)) return false;
    this.abrir(video, opcoes);
    return true;
  }

  desmontar(): void {
    this.fim.abort();
    this.quer = false;
    this.tela.removeAttribute('src');
    this.tela.load();
    this.tela.remove();
  }

  private abrir(video: Video, opcoes: OpcoesDoTocador): void {
    this.quer = opcoes.tocar;
    this.tela.title = opcoes.titulo;
    this.tela.loop = !!opcoes.repetir;
    this.tela.muted = !!opcoes.mudo || !!opcoes.noPrimeiroQuadro;
    this.tela.src = '/api/public/player/clipe/' + video.id;
    if (this.quer) void this.play();
  }

  private ouvir(): void {
    const tela = this.tela;
    const quando = (evento: string, acao: () => void) =>
      tela.addEventListener(evento, acao, { signal: this.fim.signal });
    quando('loadedmetadata', () => {
      this.avisar({ tipo: 'pronto', duracao: tela.duration, velocidades: true });
      if (!this.quer) this.ir(PRIMEIRO_QUADRO);
    });
    quando('timeupdate', () =>
      this.avisar({ tipo: 'tempo', segundos: tela.currentTime, duracao: tela.duration || 0 }),
    );
    quando('play', () => this.avisar({ tipo: 'tocando' }));
    quando('playing', () => this.avisar({ tipo: 'andou' }));
    quando('waiting', () => this.avisar({ tipo: 'esperando' }));
    quando('pause', () => this.avisar({ tipo: 'pausado' }));
    quando('ended', () => this.avisar({ tipo: 'acabou' }));
    quando('error', () => this.avisar({ tipo: 'falhou', motivo: 'conexao' }));
  }

  private async play(): Promise<void> {
    try {
      await this.tela.play();
    } catch (erro) {
      // Uma ordem mais nova (outro clipe, uma pausa) interrompe o play: vale ela.
      if (!this.quer || (erro as Error).name !== 'NotAllowedError') return;
      if (!this.tela.muted) {
        this.tela.muted = true;
        this.avisar({ tipo: 'mudo' });
        return this.play();
      }
      this.avisar({ tipo: 'pausado', recusado: true });
    }
  }
}
