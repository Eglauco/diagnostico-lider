import type { Video } from '../catalogo';
import { LegendaNaTela } from './legenda-na-tela';
import {
  type Avisar,
  deixaComecarComSom,
  type Legenda,
  nomeDoIdioma,
  type OpcoesDoTocador,
  quadroDo,
  type Tocador,
} from './tocador';

const CODIGO = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const BIBLIOTECA = /^vz-[0-9a-z]+-[0-9a-z]+$/;
const IDIOMA = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i;
const CASA = /^https:\/\/[\w.-]+\.pandavideo\.com(\.br)?$/;

/** Sem barra, sem botão, sem o "Ativar som" por cima e sem guardar no aparelho onde a pessoa parou: disso cuidamos nós. */
const SO_O_VIDEO = {
  controls: ' ',
  mutedIndicatorIcon: 'false',
  smallMutedIcon: 'false',
  alternativeProgress: 'false',
  troubleshootDialog: 'false',
  hideControlsOnStart: 'false',
  saveProgress: 'false',
};

/** Os dois avisos que ela toca no lugar do vídeo, pela duração: o que não existe e o de um site que não foi liberado. */
const AVISOS_NO_LUGAR = [6.083, 6.006];

const VOLTA = 250;
/** Sem sinal nenhum do player depois disto, não vai vir. */
const SEM_RESPOSTA = 20_000;
/** Ele respondeu e não carregou o vídeo: está à espera do play (é assim quando a aba abre escondida). */
const SO_NO_PLAY = 3_000;
/** O play pedido que não aconteceu: o navegador não deixou. */
const SEM_PLAY = 1_200;
/** O mesmo no começo com som. A recusa ali é rara (deixaComecarComSom), e um celular lento pode só estar demorando. */
const SEM_COMECAR = 3_000;
/** O tempo parou de andar com o vídeo tocando. */
const PAROU = 700;
/** Carregando há tempo demais: a tela avisa, e o vídeo segue tentando. */
const DEMOROU = 25_000;
/** Sem internet: de quanto em quanto tempo perguntar se ela voltou, e quanto esperar por uma resposta. */
const PERGUNTA = 3_000;
const SEM_REDE = 6_000;
/** O vídeo que cai mais vezes que isto sem andar estes segundos não volta mais sozinho: não é a internet. */
const QUEDAS = 3;
const ANDOU_BEM = 10;

/** Tocar com som logo depois de ligá-lo: o navegador que não deixa pausa o vídeo neste tempo. */
const LOGO_DEPOIS = 1_000;

interface Mensagem {
  message?: string;
  video?: string;
  currentTime?: number;
  playerData?: {
    duration?: number;
    muted?: boolean;
    volume?: number;
    paused?: boolean;
    captions?: { toggled?: boolean };
  };
}

/** O endereço só leva o que tem a forma de um código dela. */
export const daPanda = (video: Video): boolean =>
  video.provedor === 'panda' && CODIGO.test(video.id) && BIBLIOTECA.test(video.chave ?? '');

/**
 * Um vídeo no player da Panda Video: um iframe que recebe ordens por mensagem e conta o que acontece.
 *
 * O que ela não conta, este arquivo descobre:
 * - o vídeo que ela não abre (apagado, ou num site fora da lista de liberados da conta): no lugar dele toca um aviso de 6 segundos,
 *   sem erro nenhum, e é a duração que denuncia;
 * - o som que o navegador não deixa começar sem um toque: o play não acontece, e o vídeo volta sem som, do mesmo ponto;
 * - o vídeo parado para carregar: o tempo deixa de andar;
 * - a internet que cai: com uns 10 segundos sem ela, o player solta o vídeo, diz que ele está parado no zero e depois volta do começo,
 *   ou não volta. Aqui o ponto fica guardado, e o player é montado de novo ali assim que a rede responde.
 */
export class TocadorDaPanda implements Tocador {
  private quadro!: HTMLIFrameElement;
  private origem = '*';
  private readonly relogio: ReturnType<typeof setInterval>;

  /** O player recebe ordens; o vídeo já carregou; quem usa já sabe disso. */
  private responde = false;
  private carregou = false;
  private pronto = false;
  /** O vídeo já se mexeu na tela. */
  private apareceu = false;
  /** Montado para começar sozinho e sem som, o único jeito que todo navegador deixa. */
  private sozinho = false;
  /** Pediram com som, e este navegador não deixa começar assim. */
  private somRecusado: boolean;

  /** É para estar tocando, e o que ele faz de verdade. */
  private quer = false;
  private parado = true;
  private avisouTocando = false;
  private esperando = true;
  private avisouFalha = false;
  private duracao = 0;
  private tempo = 0;
  /** Para onde o vídeo está indo: até chegar, o tempo que ela manda ainda é o de antes. */
  private pulo: number | null = null;
  private puloEm = 0;

  private mudo = false;
  private volume = 1;
  private ritmo = 1;
  /** Quem mostra a legenda somos nós: a dela ficaria atrás dos controles. */
  private readonly legendas?: LegendaNaTela;
  /** Quando o som mudou por último com o vídeo já aberto: só aí o navegador pausa, ou o iPhone não obedece. */
  private mexeuNoSomEm = -Infinity;

  /** O player soltou o vídeo: ele volta quando a internet voltar. */
  private soltou = false;
  private quedas = 0;
  private caiuEm = 0;
  private pergunta: AbortController | null = null;
  private perguntouEm = -Infinity;

  /** Há quanto tempo, com a página à vista, espera o que falta (a resposta, o play, o vídeo andar). */
  private espera = 0;
  private ultimaVolta = performance.now();
  private respondeuEm = 0;

  constructor(
    private video: Video,
    private readonly alvo: HTMLElement,
    private opcoes: OpcoesDoTocador,
    private readonly avisar: Avisar,
  ) {
    window.addEventListener('message', this.ouvir);
    this.relogio = setInterval(() => this.conferir(), VOLTA);
    this.novo(video, opcoes);
    this.somRecusado = opcoes.tocar && !opcoes.mudo && !opcoes.somLivre && !deixaComecarComSom();
    if (opcoes.legendas) this.legendas = new LegendaNaTela();
    this.montar(opcoes.tocar ? this.mudo || this.somRecusado : !!opcoes.noPrimeiroQuadro);
    if (this.legendas) void this.procurarLegendas();
  }

  tocar(): void {
    this.quer = true;
    this.espera = 0;
    if (this.soltou) this.contarQueEspera();
    else this.mandar('play');
  }

  pausar(): void {
    this.quer = false;
    this.mandar('pause');
    // Sem o vídeo, o player não conta que parou.
    if (this.soltou || !this.carregou) this.contarQueParou();
  }

  ir(segundos: number): void {
    this.tempo = segundos;
    this.pulo = segundos;
    this.puloEm = performance.now();
    this.espera = 0;
    if (this.carregou) this.mandar('currentTime', segundos);
  }

  som(mudo: boolean, volume = this.volume): void {
    this.mudo = mudo;
    this.volume = volume;
    this.mexeuNoSomEm = performance.now();
    if (this.carregou) this.mandarOSom();
  }

  velocidade(valor: number): void {
    this.ritmo = valor;
    if (this.carregou) this.mandar('speed', valor);
  }

  legenda(idioma: string | null): void {
    const { id, chave } = this.video;
    void this.legendas?.escolher(
      idioma && `https://subtitles.tv.pandavideo.com.br/${chave}/${id}/${idioma}.vtt`,
    );
  }

  trocar(video: Video, opcoes: OpcoesDoTocador): boolean {
    if (!daPanda(video) || video.chave !== this.video.chave || !this.responde || this.avisouFalha)
      return false;
    if (this.soltou) return false;
    if (!!opcoes.repetir !== !!this.opcoes.repetir) return false;
    // O próximo começa sozinho e com o som do anterior: sem som até a vez dele.
    this.calar();
    this.mandar('redirect_video', { videoId: video.id });
    this.novo(video, opcoes);
    this.sozinho = true;
    return true;
  }

  desmontar(): void {
    clearInterval(this.relogio);
    window.removeEventListener('message', this.ouvir);
    this.pergunta?.abort();
    this.legendas?.desmontar();
    this.quadro.remove();
  }

  private novo(video: Video, opcoes: OpcoesDoTocador): void {
    this.video = video;
    this.opcoes = opcoes;
    this.quer = opcoes.tocar;
    this.mudo = !!opcoes.mudo;
    this.volume = opcoes.volume ?? 1;
    this.tempo = Math.max(0, opcoes.inicio ?? 0);
    this.duracao = 0;
    this.pronto = false;
    this.avisouTocando = false;
    this.avisouFalha = false;
    this.pulo = null;
    this.quedas = 0;
    this.doZero();
  }

  /** O que se sabe do player, ao montar e ao trocar de vídeo: nada. */
  private doZero(): void {
    this.responde = false;
    this.carregou = false;
    this.apareceu = false;
    this.soltou = false;
    this.parado = true;
    this.esperando = true;
    this.espera = 0;
  }

  private montar(sozinho: boolean): void {
    this.sozinho = sozinho;
    const busca = new URLSearchParams({
      v: this.video.id,
      ...SO_O_VIDEO,
      restartAfterEnd: String(!!this.opcoes.repetir),
      autoplay: String(sozinho),
    });
    if (sozinho) busca.set('muted', 'true');
    // O começo dela só aceita segundos inteiros.
    this.tempo = Math.floor(this.tempo);
    if (this.tempo) busca.set('startTime', String(this.tempo));
    this.quadro = quadroDo(
      `https://player-${this.video.chave}.tv.pandavideo.com.br/embed/?${busca}`,
      this.opcoes.titulo,
    );
    this.alvo.replaceChildren(this.quadro, ...(this.legendas ? [this.legendas.elemento] : []));
  }

  /** Antes de o player responder não há quem ouça: o que foi pedido até lá vai no acertar(). */
  private mandar(type: string, parameter?: unknown): void {
    if (!this.responde) return;
    this.quadro.contentWindow?.postMessage(
      parameter === undefined ? { type } : { type, parameter },
      this.origem,
    );
  }

  private readonly ouvir = (e: MessageEvent): void => {
    if (e.source !== this.quadro.contentWindow || !CASA.test(e.origin)) return;
    const dados = e.data as Mensagem | null;
    if (typeof dados?.message !== 'string') return;
    this.origem = e.origin;
    if (dados.message === 'panda_allData') {
      // Este traz sempre o código do primeiro vídeo da página: depois de uma troca, só vale quando o novo já respondeu.
      if (this.responde) this.anotar(dados.playerData ?? {});
      return;
    }
    if (dados.video !== this.video.id) return;
    this.respondeu();
    const segundos = Number(dados.currentTime);
    switch (dados.message) {
      case 'panda_ready':
        this.mandar('disable_all_controls');
        break;
      case 'panda_canplay':
        this.podeTocar();
        break;
      case 'panda_play':
        this.tocou();
        break;
      case 'panda_pause':
        this.pausou(segundos);
        break;
      case 'panda_ended':
        if (this.opcoes.repetir) break;
        this.quer = false;
        this.avisar({ tipo: 'acabou' });
        break;
      case 'panda_timeupdate':
      case 'panda_seeked':
        if (Number.isFinite(segundos)) this.andouAte(segundos);
        break;
    }
  };

  private respondeu(): void {
    if (this.responde) return;
    this.responde = true;
    this.respondeuEm = performance.now();
    this.espera = 0;
  }

  private podeTocar(): void {
    this.mandar('disable_all_controls');
    if (this.carregou) return;
    this.carregou = true;
    this.espera = 0;
    // Montado outra vez (sem som), ou só no play: quem usa já sabe que está pronto, e o player ainda não sabe de nada.
    if (this.pronto) this.acertar();
  }

  /** O retrato que ela manda depois de cada aviso: a duração e o som de verdade. */
  private anotar(p: NonNullable<Mensagem['playerData']>): void {
    if (this.carregou && this.duracao && !p.duration) return this.soltar();
    if (this.soltou && p.duration) {
      // Voltou sozinho antes de nós, e às vezes do começo.
      this.soltou = false;
      this.pulo = this.tempo;
      this.puloEm = performance.now();
      this.acertar();
    }
    if (this.carregou && p.duration) {
      if (!this.duracao && this.eOAvisoDela(p.duration)) return this.recusou();
      this.duracao = p.duration;
      if (!this.pronto) this.ficouPronto();
    }
    // Dois avisos iguais em seguida chegam como um só: quem diz se o vídeo está parado é este retrato.
    if (p.paused === false && this.parado) this.tocou();
    else if (p.paused && !this.parado) this.pausou(this.tempo);
    // A conta pode estar com a legenda dela sempre ligada: seriam duas.
    if (p.captions?.toggled && this.apareceu) this.mandar('toggleCaptions', false);
    // O iPhone não obedece ao volume, e não há ordem de tirar o som: monta de novo sem ele, do mesmo ponto.
    const insiste =
      this.mudo && !p.muted && Number(p.volume) > 0.01 && !this.parado && this.apareceu;
    if (insiste && performance.now() - this.mexeuNoSomEm > LOGO_DEPOIS) this.montarSemSom();
  }

  private ficouPronto(): void {
    this.pronto = true;
    this.espera = 0;
    if (this.somRecusado) {
      this.somRecusado = false;
      this.mudo = true;
      this.avisar({ tipo: 'mudo' });
    }
    this.avisar({ tipo: 'pronto', duracao: this.duracao, velocidades: true });
    this.acertar();
    if (!this.parado) this.contarQueToca();
  }

  /** O player novo (ou o vídeo novo nele) passa a ser como está combinado. Ele guarda o volume e a velocidade da última vez. */
  private acertar(): void {
    if (this.carregou) {
      this.mandar('speed', this.ritmo);
      if (this.sozinho && !this.mudo) this.mexeuNoSomEm = performance.now();
      if (!this.sozinho || !this.mudo) this.mandarOSom();
      if (this.pulo !== null) this.mandar('currentTime', this.pulo);
    }
    if (this.quer && this.parado) this.mandar('play');
    this.espera = 0;
  }

  private mandarOSom(): void {
    if (this.mudo) this.calar();
    else {
      this.mandar('volume', this.volume);
      this.noVideo(false);
    }
  }

  private calar(): void {
    this.mandar('volume', 0);
    this.noVideo(true);
  }

  /** Só no app do iPhone: lá, um script nosso dentro do quadro dela (ui/player-do-video.tsx) tira o som no próprio vídeo. */
  private noVideo(semSom: boolean): void {
    if (this.opcoes.somLivre)
      this.quadro.contentWindow?.postMessage({ tirarOSom: semSom }, this.origem);
  }

  private tocou(): void {
    this.parado = false;
    this.espera = 0;
    // O play que ninguém pediu aqui, com o vídeo já aberto, é da pessoa: as teclas de mídia, o fone de ouvido.
    if (this.apareceu) this.quer = true;
    this.contarQueToca();
  }

  private contarQueToca(): void {
    if (!this.pronto || !this.quer || this.avisouTocando) return;
    this.avisouTocando = true;
    this.avisar({ tipo: 'tocando' });
  }

  private pausou(segundos: number): void {
    if (this.soltou) return;
    // O vídeo que repete passa por uma pausa a cada volta.
    if (this.opcoes.repetir && this.duracao && segundos >= this.duracao - 0.5) return;
    this.parado = true;
    this.espera = 0;
    // Pausou porque o som foi ligado sem um toque: o conferir() o traz de volta sem som.
    if (this.quer && !this.mudo && performance.now() - this.mexeuNoSomEm < LOGO_DEPOIS) return;
    this.quer = false;
    this.legendas?.passar(this.tempo, 0);
    this.contarQueParou();
  }

  private contarQueParou(recusado = false): void {
    if (!this.pronto || (!this.avisouTocando && !recusado)) return;
    // Parado, não espera nada: se ainda faltar vídeo quando voltar a tocar, a tela fica sabendo de novo.
    if (this.avisouTocando) this.esperando = false;
    this.avisouTocando = false;
    this.avisar(recusado ? { tipo: 'pausado', recusado } : { tipo: 'pausado' });
  }

  private andouAte(segundos: number): void {
    // O zero que ninguém pediu é o player soltando o vídeo (soltar, logo depois).
    if (this.soltou || (!segundos && this.tempo > 1 && !this.opcoes.repetir)) return;
    if (this.pulo !== null) {
      const chegou = Math.abs(segundos - this.pulo) < 2;
      if (!chegou && performance.now() - this.puloEm < 4_000) return;
      this.pulo = null;
    }
    const andou = segundos !== this.tempo && !this.parado;
    this.tempo = segundos;
    if (Math.abs(segundos - this.caiuEm) > ANDOU_BEM) this.quedas = 0;
    if (andou) this.andou();
    this.legendas?.passar(segundos, this.parado ? 0 : this.ritmo);
    if (this.pronto) this.avisar({ tipo: 'tempo', segundos, duracao: this.duracao });
  }

  private andou(): void {
    this.espera = 0;
    this.apareceu = true;
    // Pausado antes de começar, ou à espera da vez no primeiro quadro.
    if (!this.quer) this.mandar('pause');
    if (!this.pronto || (!this.esperando && !this.avisouFalha)) return;
    this.esperando = false;
    this.avisouFalha = false;
    this.avisar({ tipo: 'andou' });
  }

  private contarQueEspera(): void {
    this.legendas?.passar(this.tempo, 0);
    if (this.esperando) return;
    this.esperando = true;
    this.avisar({ tipo: 'esperando' });
  }

  /** O player ficou sem o vídeo. Quem assistia só vê que ele carrega, no ponto em que estava. */
  private soltar(): void {
    if (this.soltou) return;
    this.soltou = true;
    this.parado = true;
    this.apareceu = false;
    this.caiuEm = this.tempo;
    this.quedas++;
    if (this.quer) this.contarQueEspera();
  }

  /** A internet voltou? Pergunta pela ficha do vídeo, que é pequena: qualquer resposta serve. Voltou: monta de novo, no ponto. */
  private async perguntarPelaRede(): Promise<void> {
    this.pergunta?.abort();
    const pergunta = new AbortController();
    this.pergunta = pergunta;
    this.perguntouEm = performance.now();
    const voltou = await fetch(this.ficha(), {
      mode: 'no-cors',
      cache: 'no-store',
      signal: pergunta.signal,
    }).then(
      () => true,
      () => false,
    );
    if (this.pergunta !== pergunta) return;
    this.pergunta = null;
    if (!voltou || !this.soltou || !this.quer) return;
    if (!this.mudo && !this.opcoes.somLivre && !deixaComecarComSom()) {
      this.mudo = true;
      this.avisar({ tipo: 'mudo' });
    }
    this.doZero();
    this.montar(this.mudo);
  }

  /** O que só se descobre esperando. Com a página escondida o navegador segura o vídeo, e a espera não conta. */
  private conferir(): void {
    const agora = performance.now();
    const passou = Math.min(agora - this.ultimaVolta, 4 * VOLTA);
    this.ultimaVolta = agora;
    if (document.visibilityState === 'hidden') return;
    this.espera += passou;

    if (this.soltou) {
      if (!this.quer) return;
      if (this.quedas > QUEDAS || this.espera > (navigator.onLine ? DEMOROU : SO_NO_PLAY))
        this.demorou();
      if (this.quedas <= QUEDAS && agora - this.perguntouEm > (this.pergunta ? SEM_REDE : PERGUNTA))
        void this.perguntarPelaRede();
    } else if (!this.responde) {
      if (this.espera > (navigator.onLine ? SEM_RESPOSTA : SO_NO_PLAY)) this.naoVeio();
    } else if (!this.pronto) {
      if (!this.carregou && agora - this.respondeuEm > SO_NO_PLAY) {
        this.duracao = this.opcoes.esperado ?? 0;
        this.ficouPronto();
        this.duracao = 0;
      }
    } else if (this.quer && this.parado) {
      if (!this.carregou) {
        if (this.espera > SEM_RESPOSTA) this.naoVeio();
      } else if (this.espera > (this.apareceu || this.mudo ? SEM_PLAY : SEM_COMECAR))
        this.naoDeixouTocar();
    } else if (this.quer) {
      if (this.espera > PAROU) this.contarQueEspera();
      if (this.espera > (navigator.onLine ? DEMOROU : SO_NO_PLAY)) this.demorou();
    }
  }

  private demorou(): void {
    if (this.avisouFalha) return;
    this.avisouFalha = true;
    this.avisar({ tipo: 'falhou', motivo: 'conexao' });
  }

  /** O vídeo não abriu. Se era a volta de uma queda, a internet caiu outra vez: continua tentando. */
  private naoVeio(): void {
    this.demorou();
    if (this.quedas) this.soltar();
  }

  private naoDeixouTocar(): void {
    if (this.sozinho && this.mudo) {
      // Nem sem som (o iPhone com pouca bateria): fica no play, à espera do toque.
      this.quer = false;
      this.contarQueParou(true);
      return;
    }
    const tinhaSom = !this.mudo;
    this.mudo = true;
    this.montarSemSom();
    if (tinhaSom) this.avisar({ tipo: 'mudo' });
  }

  private montarSemSom(): void {
    this.doZero();
    this.montar(true);
    this.avisar({ tipo: 'esperando' });
  }

  private eOAvisoDela(duracao: number): boolean {
    const esperado = this.opcoes.esperado;
    return esperado
      ? esperado >= 12 && duracao <= 8
      : AVISOS_NO_LUGAR.some((aviso) => Math.abs(duracao - aviso) < 0.04);
  }

  private recusou(): void {
    this.avisouFalha = true;
    this.desmontar();
    this.avisar({ tipo: 'falhou', motivo: 'equipe' });
  }

  private ficha(): string {
    return `https://config.tv.pandavideo.com.br/${this.video.chave}/${this.video.id}.json`;
  }

  private async procurarLegendas(): Promise<void> {
    const { id, chave } = this.video;
    try {
      const resposta = await fetch(this.ficha());
      if (!resposta.ok || this.video.id !== id) return;
      const { subtitles } = (await resposta.json()) as {
        subtitles?: { srclang?: string; label?: string }[];
      };
      const legendas = (subtitles ?? [])
        .filter((s) => IDIOMA.test(s.srclang ?? ''))
        .map(({ srclang, label }): Legenda => ({
          idioma: srclang!,
          nome: nomeDoIdioma(srclang!, label),
        }))
        .sort((a, b) => Number(b.idioma.startsWith('pt')) - Number(a.idioma.startsWith('pt')));
      if (legendas.length) this.avisar({ tipo: 'legendas', legendas });
    } catch {
      /* sem a ficha, o vídeo toca do mesmo jeito, sem o botão das legendas */
    }
  }
}
