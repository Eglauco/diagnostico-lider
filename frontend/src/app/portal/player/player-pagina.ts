import { Location } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type Player from '@vimeo/player';
import type { VimeoTextTrack } from '@vimeo/player';

import { numero } from '../../compartilhado/formatos';
import {
  Aula,
  aulasDe,
  formatoDo,
  Material,
  Modulo,
  moduloDa,
  rotuloDaAula,
  siglaDo,
  tamanhoDoArquivo,
  Titulo,
} from '../catalogo';
import { CatalogoDoPortal } from '../catalogo-do-portal';
import { JanelaDeCompartilhar } from '../compartilhar/janela-de-compartilhar';
import { PerguntasDaAula } from '../comunidade/perguntas-da-aula';
import { PerguntasDoPortal } from '../comunidade/perguntas-do-portal';
import { Icone, NomeDoIcone } from '../icone';
import { DadosDosCertificados, oQueFalta } from '../jornada/dados-dos-certificados';

import { MensagensDoPortal } from '../mensagens/mensagens-do-portal';
import { RecadoDasMensagens } from '../mensagens/recado-das-mensagens';
import { PortalEstado, revendo } from '../portal-estado';
import { queryDaAula } from '../suporte/aula-do-endereco';
import { BarraDoSuporte } from '../suporte/barra-do-suporte';
import { UsoDoPortal } from '../uso-do-portal';
import { carregarSdkDoVimeo, iframeDoVimeo } from '../video/vimeo';

type Painel = 'aulas' | 'materiais' | 'perguntas' | 'legendas' | 'velocidade' | 'volume';
/** O que aparece quando a aula acaba: a próxima aula, a avaliação do módulo ou o fim do título. */
type Fim = 'proxima' | 'avaliacao' | 'concluiu';

const VELOCIDADES = [0.5, 0.75, 1, 1.25, 1.5, 2];
/** Sem mexer o mouse por este tempo (com o vídeo rodando), os controles somem. */
const CALMA = 3000;
/** De quanto em quanto tempo o ponto onde a pessoa está vai para a conta (e ao pausar e ao sair). */
const GUARDAR_A_CADA = 15;
const nada = () => undefined;
/** Até aqui, as perguntas ao mentor cobrem a tela (e o "aos 02:14" fecha a folha para mostrar o vídeo). */
const TELA_ESTREITA = '(max-width: 640px)';

function relogio(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const resto = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${resto}` : `${m}:${resto}`;
}

/** Erros do SDK do Vimeo que só a equipe resolve, no cadastro do vídeo: bloqueado para o portal, apagado ou com senha. */
const SO_A_EQUIPE = ['PrivacyError', 'NotFoundError', 'PasswordError'];

/** O que dizer quando o vídeo não toca. O botão que leva ao Suporte fica logo embaixo. */
function falhaDo(erro: unknown): string {
  return SO_A_EQUIPE.includes((erro as { name?: string } | null)?.name ?? '')
    ? 'Não conseguimos abrir este vídeo. Avise o Suporte: a mensagem já leva qual é a aula.'
    : 'Não deu para carregar o vídeo. Confira a sua conexão e tente de novo.';
}

/**
 * O player em tela cheia: o vídeo da aula no player do Vimeo (sem a barra dele) e os controles do
 * portal por cima, que somem com o vídeo rodando e voltam ao mexer o mouse (no celular, ao tocar na
 * tela): a linha do tempo, o som, as aulas do conteúdo, os materiais de apoio, as legendas, a
 * velocidade e a próxima aula. No fim da última aula de um módulo com avaliação, chama para a
 * avaliação; no fim do título, a conclusão (e o certificado). No alto, e em cada fim, o Compartilhar: a
 * aula (do começo ou do ponto em que está) vai para uma conversa ou para fora do portal, e o vídeo espera
 * a janela fechar. Atalhos: espaço ou K (play/pausa), ← e → (10 s), ↑ e ↓ (volume), M (som) e F (tela cheia).
 */
@Component({
  selector: 'app-player-pagina',
  imports: [
    RouterLink,
    Icone,
    JanelaDeCompartilhar,
    PerguntasDaAula,
    RecadoDasMensagens,
    BarraDoSuporte,
  ],
  templateUrl: './player-pagina.html',
  styleUrls: [
    './player-pagina.css',
    './player-tempo.css',
    './player-paineis.css',
    './player-fim.css',
  ],
  host: {
    '[class.calmo]': '!controlesVisiveis()',
    '(pointermove)': 'moveu($event)',
    '(focusin)': 'mexeu()',
    '(document:keydown)': 'tecla($event)',
    '(document:fullscreenchange)': 'telaCheia.set(!!documento.fullscreenElement)',
  },
})
export class PlayerPagina {
  readonly id = input.required<string>();
  readonly aula = input<string>();
  /** ?perguntas=1 (o link do aviso de resposta, por exemplo): a aula abre com as perguntas abertas e o vídeo parado. */
  readonly comPerguntas = input<string | undefined>(undefined, { alias: 'perguntas' });
  /** ?pergunta=15 (o aviso da resposta): as perguntas abrem já nesta. */
  readonly pergunta = input<string | undefined>();
  /** ?em=134 (o ponto do vídeo de uma pergunta): a aula abre nesse segundo, e não de onde a pessoa parou. */
  readonly em = input<string | undefined>();

  private readonly router = inject(Router);
  private readonly local = inject(Location);
  private readonly catalogo = inject(CatalogoDoPortal);
  protected readonly estado = inject(PortalEstado);
  /** O tempo realmente assistido, que o painel acompanha na aba Desenvolvimento. */
  private readonly uso = inject(UsoDoPortal);
  /** O certificado do conteúdo, na tela de conclusão: pronto, ou o que falta para ele. */
  protected readonly certificados = inject(DadosDosCertificados);
  protected readonly oQueFalta = oQueFalta;
  protected readonly certificadoDoFim = computed(() => this.certificados.doConteudo(this.id()));
  protected readonly pendenteDoFim = computed(() => this.certificados.pendenteDe(this.id()));
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly documento = inject(DOCUMENT);
  private readonly tela = viewChild<ElementRef<HTMLDivElement>>('tela');
  private readonly acaoDoFim = viewChild<ElementRef<HTMLElement>>('acaoDoFim');
  /** Os dois play: o do meio (celular) e o da barra (computador); só um fica à vista. */
  private readonly botoesTocar = viewChildren<ElementRef<HTMLElement>>('tocar');
  private readonly botaoPerguntas = viewChild<ElementRef<HTMLButtonElement>>('botaoPerguntas');
  /** As perguntas ao mentor de cada aula (a contagem do botão e a gaveta leem do mesmo lugar). */
  private readonly perguntasAoMentor = inject(PerguntasDoPortal);
  private readonly mensagens = inject(MensagensDoPortal);
  private readonly player = signal<Player | null>(null);
  /** Muda para montar o player de novo (o "Tentar de novo"). */
  private readonly tentativa = signal(0);

  protected readonly titulo = computed(() => this.catalogo.titulo(this.id()));
  /** Os conteúdos não vieram (sem internet, por exemplo): não é o título que sumiu. */
  protected readonly semCatalogo = this.catalogo.erro;
  protected readonly emBreve = computed(() => this.titulo()?.selo === 'Em breve');
  protected readonly aulas = computed(() => {
    const t = this.titulo();
    return t ? aulasDe(t) : [];
  });
  /** O conteúdo tem mais de uma aula: o nome da aula aparece com o "M1:A2" e há a lista de aulas. */
  protected readonly variasAulas = computed(() => this.aulas().length > 1);
  protected readonly aulaAtual = computed(() => {
    const t = this.titulo();
    const aulas = this.aulas();
    if (!t || !aulas.length) return null;
    // Sem aula pedida, a de onde parou; o concluído parado no fim recomeça da primeira (é rever).
    const p = untracked(() => this.estado.progressoDe(t.id));
    const pedida = this.aula() ?? (p && (!p.concluido || revendo(p)) ? p.aula : null);
    return aulas.find((a) => a.id === pedida) ?? aulas[0];
  });
  /** O que monta o player: trocar de aula (ou de vídeo) monta outro; o catálogo relido, não. */
  private readonly chaveDoVideo = computed(() => {
    const aula = this.aulaAtual();
    return aula
      ? [this.id(), aula.id, aula.video?.vimeo ?? '', aula.video?.hash ?? ''].join('|')
      : '';
  });
  protected readonly proximaAula = computed(() => {
    const atual = this.aulaAtual();
    const aulas = this.aulas();
    return atual ? (aulas[aulas.indexOf(atual) + 1] ?? null) : null;
  });
  protected readonly rotulo = computed(() => {
    const t = this.titulo();
    const aula = this.aulaAtual();
    return t && aula ? rotuloDaAula(t, aula) : '';
  });
  protected readonly materiais = computed<Material[]>(() => this.aulaAtual()?.materiais ?? []);
  /** Quantas perguntas ao mentor a aula guarda (com as suas); nulo enquanto elas chegam (ou se não chegaram). */
  protected readonly quantasPerguntas = computed<number | null>(() => {
    const aula = this.aulaAtual();
    const lista = aula ? this.perguntasAoMentor.perguntas(this.id(), aula.id) : null;
    return lista ? lista.length : null;
  });
  /** O módulo que termina nesta aula, quando ele tem avaliação. */
  protected readonly moduloComProva = computed<Modulo | null>(() => {
    const t = this.titulo();
    const aula = this.aulaAtual();
    const modulo = t && aula ? moduloDa(t, aula) : null;
    return modulo?.perguntas?.length && modulo.aulas[modulo.aulas.length - 1]?.id === aula?.id
      ? modulo
      : null;
  });

  protected readonly tocando = signal(false);
  protected readonly carregando = signal(true);
  protected readonly falhou = signal<string | null>(null);
  protected readonly tempo = signal(0);
  protected readonly duracao = signal(0);
  protected readonly carregado = signal(0);
  protected readonly volume = signal(1);
  protected readonly mudo = signal(false);
  protected readonly velocidade = signal(1);
  protected readonly podeMudarVelocidade = signal(true);
  protected readonly legendas = signal<VimeoTextTrack[]>([]);
  /** O idioma da legenda escolhida (nulo: desligada). Vale para as próximas aulas também. */
  protected readonly legenda = signal<string | null>(null);
  protected readonly legendaAtiva = computed(
    () => this.legendas().find((f) => f.language === this.legenda()) ?? null,
  );
  protected readonly telaCheia = signal(false);
  /** O iPhone não põe a página em tela cheia: lá o botão não aparece (girar o celular já amplia). */
  protected readonly podeTelaCheia = !!this.documento.fullscreenEnabled;
  protected readonly painel = signal<Painel | null>(null);
  /** Tela de celular: as perguntas ao mentor viram uma folha que cobre o player (o resto fica inerte). */
  private readonly estreita = signal(false);
  protected readonly perguntasCobrem = computed(
    () => this.painel() === 'perguntas' && this.estreita(),
  );
  protected readonly mostrarControles = signal(true);
  protected readonly fim = signal<Fim | null>(null);
  /** A avaliação e a conclusão são diálogos sobre o player; o cartão da próxima aula, não. */
  protected readonly fimCobre = computed(
    () => this.fim() === 'avaliacao' || this.fim() === 'concluiu',
  );
  protected readonly contagem = signal(0);
  /** A aula (nula: o conteúdo todo) e o ponto dela que vão na janela de compartilhar. Nulo: a janela está fechada. */
  protected readonly compartilhando = signal<{
    aula: Aula | null;
    segundos: number | null;
  } | null>(null);
  /** Num conteúdo de um vídeo só, a aula é o próprio conteúdo. */
  protected readonly rotuloDoCompartilhar = computed(() =>
    this.variasAulas() ? 'Compartilhar esta aula' : 'Compartilhar este conteúdo',
  );
  /** O ícone que pisca no meio da tela ao pausar, voltar ou avançar. */
  protected readonly aceno = signal<{ nome: NomeDoIcone; chave: number } | null>(null);

  protected readonly velocidades = VELOCIDADES;
  protected readonly formatoDo = formatoDo;
  protected readonly numero = numero;
  protected readonly tamanhoDoArquivo = tamanhoDoArquivo;
  protected readonly controlesVisiveis = computed(
    () =>
      this.mostrarControles() ||
      !this.tocando() ||
      !!this.painel() ||
      !!this.fim() ||
      !!this.falhou(),
  );
  protected readonly restante = computed(() => relogio(this.duracao() - this.tempo()));
  protected readonly feito = computed(() =>
    this.duracao() ? (this.tempo() / this.duracao()) * 100 : 0,
  );
  protected readonly textoDoTempo = computed(
    () => `${relogio(this.tempo())} de ${relogio(this.duracao())}`,
  );

  private calma: ReturnType<typeof setTimeout> | undefined;
  private relogioDaContagem: ReturnType<typeof setInterval> | undefined;
  private ultimoGuardado = 0;
  private navegou = false;
  /** O que o vídeo faz quando a janela de compartilhar fechar: segue de onde parou (nulo: já estava parado). */
  private depoisDeCompartilhar: (() => void) | null = null;
  /** Enquanto a pessoa arrasta a linha do tempo, o vídeo não puxa o marcador de volta. */
  private arrastando = false;
  /** Se o último toque na tela foi com o dedo (ou caneta): aí o toque mostra e esconde os controles. */
  private comODedo = false;

  constructor() {
    // Enquanto a navegação até o player acontece, a última concluída é a de antes: se existe, a
    // pessoa veio de dentro do portal e o voltar do histórico a leva de volta para lá.
    this.navegou = !!this.router.lastSuccessfulNavigation();

    // Atrás do player, a página fica preta de ponta a ponta (ver html.portal-cinema em styles.css).
    const raiz = this.documento.documentElement;
    raiz.classList.add('portal-cinema');
    inject(DestroyRef).onDestroy(() => raiz.classList.remove('portal-cinema'));

    // Uma aula, um player: trocar de aula desmonta o anterior (guardando onde parou) e monta o novo.
    effect((aoLimpar) => {
      const chave = this.chaveDoVideo();
      const alvo = this.tela()?.nativeElement;
      this.tentativa();
      const t = untracked(this.titulo);
      const aula = untracked(this.aulaAtual);
      untracked(() => this.reiniciar());
      if (!chave || !t || !aula || !alvo || t.selo === 'Em breve') return;
      const iframe = aula.video
        ? iframeDoVimeo(aula.video, { autoplay: 0, controls: 0, keyboard: 0 }, aula.nome)
        : null;
      if (!iframe) {
        this.falhou.set('Esta aula ainda não tem vídeo.');
        return;
      }
      iframe.tabIndex = -1;
      iframe.style.cssText =
        'position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none';
      alvo.replaceChildren(iframe);
      let ativo = true;
      let criado: Player | null = null;
      carregarSdkDoVimeo()
        .then((Sdk) => {
          if (!ativo) return;
          criado = new Sdk(iframe);
          this.ligar(criado, t, aula);
        })
        .catch((erro: unknown) => this.falhou.set(falhaDo(erro)));
      aoLimpar(() => {
        ativo = false;
        this.uso.parou();
        this.guardar(t, aula);
        this.player.set(null);
        void criado?.destroy().catch(nada);
        alvo.replaceChildren();
      });
    });

    // O cartão do fim (avaliação ou conclusão) chega com o foco no botão principal.
    effect(() => this.acaoDoFim()?.nativeElement.focus({ preventScroll: true }));

    // As perguntas ao mentor de cada aula, para a contagem no botão (a gaveta, quando abre, já as tem).
    effect(() => {
      const t = this.titulo();
      const aula = this.aulaAtual();
      if (t && aula && !this.emBreve())
        untracked(() => void this.perguntasAoMentor.carregar(t.id, aula.id));
    });

    // ?perguntas=1: as perguntas ao mentor já abertas (o vídeo não começa sozinho: ver comecar()).
    effect(() => {
      if (this.comPerguntas()) untracked(() => this.painel.set('perguntas'));
    });

    // As perguntas levam o foco ao abrir; ao fechar (Esc, Fechar, o "aos 02:14" no celular), ele volta ao botão delas.
    let perguntasAbertas = false;
    effect(() => {
      const abertas = this.painel() === 'perguntas';
      if (perguntasAbertas && !abertas) {
        untracked(() =>
          afterNextRender(
            () => {
              const ativo = this.documento.activeElement;
              if (!ativo || ativo === this.documento.body)
                this.botaoPerguntas()?.nativeElement.focus({ preventScroll: true });
            },
            { injector: this.injector },
          ),
        );
      }
      perguntasAbertas = abertas;
    });

    const estreita = this.documento.defaultView?.matchMedia(TELA_ESTREITA);
    const mudouALargura = (e: MediaQueryListEvent) => this.estreita.set(e.matches);
    this.estreita.set(!!estreita?.matches);
    estreita?.addEventListener('change', mudouALargura);

    inject(DestroyRef).onDestroy(this.mensagens.ligar());

    this.mexeu();
    inject(DestroyRef).onDestroy(() => {
      estreita?.removeEventListener('change', mudouALargura);
      clearTimeout(this.calma);
      clearInterval(this.relogioDaContagem);
      if (this.documento.fullscreenElement) void this.documento.exitFullscreen().catch(nada);
    });
  }

  /** Tudo volta ao começo para a aula nova (o volume, a velocidade e a legenda continuam). */
  private reiniciar(): void {
    clearInterval(this.relogioDaContagem);
    this.fim.set(null);
    this.compartilhando.set(null);
    this.depoisDeCompartilhar = null;
    this.falhou.set(null);
    this.carregando.set(true);
    this.tocando.set(false);
    this.tempo.set(0);
    this.duracao.set(0);
    this.carregado.set(0);
    this.legendas.set([]);
    this.ultimoGuardado = 0;
    if (this.painel() === 'materiais' || this.painel() === 'legendas') this.painel.set(null);
  }

  private ligar(player: Player, t: Titulo, aula: Aula): void {
    player.on('play', () => {
      this.tocando.set(true);
      // A janela de compartilhar abriu enquanto ele ainda começava.
      if (this.compartilhando()) this.esperarOCompartilhar(player);
    });
    player.on('playing', () => {
      this.carregando.set(false);
      // O Vimeo se recupera sozinho de um erro passageiro (a rede que oscilou): o aviso sai.
      this.falhou.set(null);
    });
    player.on('pause', () => {
      this.tocando.set(false);
      this.uso.parou();
      this.guardar(t, aula);
    });
    player.on('ended', () => {
      this.uso.parou();
      this.acabou(t, aula);
    });
    player.on('bufferstart', () => {
      this.carregando.set(true);
      this.uso.esperando();
    });
    player.on('bufferend', () => this.carregando.set(false));
    player.on('volumechange', ({ muted }) => this.mudo.set(muted));
    player.on('progress', ({ percent }) => this.carregado.set(percent * 100));
    player.on('timeupdate', ({ seconds, duration }) => {
      if (!this.arrastando) this.tempo.set(seconds);
      if (duration) this.duracao.set(duration);
      // Só o vídeo tocando conta como assistido (o pulo para a frente, não: conta o tempo de verdade).
      if (this.tocando() && !this.arrastando) this.uso.assistindo(t.id, aula.id);
      if (Math.abs(seconds - this.ultimoGuardado) >= GUARDAR_A_CADA) this.guardar(t, aula);
    });
    // O Vimeo também avisa aqui quando um pedido nosso é recusado (o play com som que o navegador
    // bloqueia, a velocidade que a conta não permite): esses já têm saída na promessa de cada um.
    player.on('error', (erro) => {
      if (!erro.method && this.player() === player) this.falhou.set(falhaDo(erro));
    });
    this.player.set(player);
    void this.comecar(player, t, aula);
  }

  /**
   * Pronto o player: volta ao ponto onde a pessoa parou, aplica as escolhas e começa a tocar. Se a
   * pessoa trocar de aula no meio do caminho, este player é desmontado e a resposta atrasada dele
   * não mexe mais na aula nova (vigente).
   */
  private async comecar(player: Player, t: Titulo, aula: Aula): Promise<void> {
    const vigente = () => this.player() === player;
    try {
      await player.ready();
      const duracao = await player.getDuration();
      if (!vigente()) return;
      this.duracao.set(duracao);
      // Também na revisão de um concluído; quem parou no fim da aula começa do início.
      const p = this.estado.progressoDe(t.id);
      const pedido = Number(this.em());
      const inicio =
        pedido > 0 ? pedido : p && p.aula === aula.id && p.segundos > 1 ? p.segundos : null;
      if (inicio !== null && inicio < duracao - 2) {
        await player.setCurrentTime(inicio);
        if (!vigente()) return;
        this.tempo.set(inicio);
        this.ultimoGuardado = inicio;
      }
      await player.setVolume(this.volume()).catch(nada);
      if (this.velocidade() !== 1)
        await player
          .setPlaybackRate(this.velocidade())
          .catch(() => vigente() && this.semVelocidade());
      const faixas = await player.getTextTracks().catch(() => [] as VimeoTextTrack[]);
      if (!vigente()) return;
      this.legendas.set(faixas);
      const escolhida = faixas.find((f) => f.language === this.legenda());
      if (escolhida) await player.enableTextTrack(escolhida.language, escolhida.kind).catch(nada);
      if (!vigente()) return;
      this.carregando.set(false);
      // Com as perguntas ao mentor abertas, o vídeo espera parado.
      if (this.painel() === 'perguntas') return;
      const tocar = async () => {
        try {
          await player.setMuted(this.mudo());
          await player.play();
        } catch {
          if (!vigente() || this.compartilhando()) return;
          // Sem um toque antes, o navegador só deixa o vídeo começar sem som.
          await player.setMuted(true).catch(nada);
          this.mudo.set(true);
          await player.play().catch(nada);
        }
      };
      // Com a janela de compartilhar aberta, ele começa quando ela fechar.
      if (this.compartilhando()) this.depoisDeCompartilhar = () => void tocar();
      else await tocar();
    } catch (erro) {
      if (vigente()) this.falhou.set(falhaDo(erro));
    }
  }

  protected tentarDeNovo(): void {
    this.tentativa.update((n) => n + 1);
  }

  protected lerCatalogo(): void {
    void this.catalogo.ler();
  }

  /** Arrastando a linha do tempo: o marcador acompanha o dedo e o vídeo só pula ao soltar. */
  protected arrastou(segundos: number): void {
    this.arrastando = true;
    this.tempo.set(segundos);
  }

  protected soltou(segundos: number): void {
    this.arrastando = false;
    this.buscar(segundos);
  }

  protected alternar(): void {
    const player = this.player();
    if (!player || this.falhou()) return;
    if (this.tocando()) {
      void player.pause().catch(nada);
      this.acenar('pausa');
    } else {
      if (this.fim() !== null) this.fecharFim();
      void player.play().catch(nada);
      this.acenar('play');
    }
  }

  protected pular(segundos: number): void {
    const destino = Math.min(Math.max(0, this.tempo() + segundos), this.duracao() || 0);
    this.buscar(destino);
    this.acenar(segundos < 0 ? 'recuar' : 'avancar');
  }

  protected buscar(segundos: number): void {
    const player = this.player();
    if (!player || !Number.isFinite(segundos)) return;
    // O Vimeo não avisa o fim (ended) de um pulo direto para o último instante: o vídeo parava lá,
    // sem o cartão da próxima aula. Um segundo antes, o fim acontece tocando, como no fim normal.
    const duracao = this.duracao();
    const destino = duracao > 2 ? Math.min(segundos, duracao - 1) : segundos;
    this.tempo.set(destino);
    void player.setCurrentTime(destino).catch(nada);
  }

  protected mudarVolume(valor: number): void {
    const player = this.player();
    this.volume.set(valor);
    this.mudo.set(valor === 0);
    if (!player) return;
    void player.setVolume(valor).catch(nada);
    void player.setMuted(valor === 0).catch(nada);
  }

  protected alternarMudo(): void {
    const player = this.player();
    const mudo = !this.mudo();
    this.mudo.set(mudo);
    if (!mudo && this.volume() === 0) this.volume.set(0.6);
    if (!player) return;
    void player.setMuted(mudo).catch(nada);
    if (!mudo) void player.setVolume(this.volume()).catch(nada);
  }

  protected mudarVelocidade(valor: number): void {
    const player = this.player();
    if (!player) return;
    void player
      .setPlaybackRate(valor)
      .then(() => this.velocidade.set(valor))
      .catch(() => this.semVelocidade());
  }

  /** "1,25x": a vírgula do português. */
  protected rotuloDaVelocidade(valor: number): string {
    return `${String(valor).replace('.', ',')}x`;
  }

  /** A conta do Vimeo não deixa mudar a velocidade: o botão sai. */
  private semVelocidade(): void {
    this.podeMudarVelocidade.set(false);
    this.velocidade.set(1);
    if (this.painel() === 'velocidade') this.painel.set(null);
  }

  protected escolherLegenda(faixa: VimeoTextTrack | null): void {
    const player = this.player();
    this.legenda.set(faixa?.language ?? null);
    if (!player) return;
    if (faixa) void player.enableTextTrack(faixa.language, faixa.kind).catch(nada);
    else void player.disableTextTrack().catch(nada);
  }

  protected alternarPainel(qual: Painel): void {
    this.painel.update((atual) => (atual === qual ? null : qual));
  }

  /** Abrir as perguntas ao mentor pausa a aula (e a contagem para a próxima): a pessoa vai ler e escrever. */
  protected alternarPerguntas(): void {
    this.alternarPainel('perguntas');
    if (this.painel() !== 'perguntas') return;
    if (this.tocando()) void this.player()?.pause().catch(nada);
    clearInterval(this.relogioDaContagem);
    this.contagem.set(0);
  }

  /**
   * Compartilhar a aula que está na tela, com o ponto dela (no fim, não há um ponto), ou o conteúdo todo. O vídeo e a
   * contagem para a próxima aula esperam.
   */
  protected compartilhar(oConteudo = false): void {
    clearInterval(this.relogioDaContagem);
    this.contagem.set(0);
    const player = this.player();
    if (player && this.tocando()) this.esperarOCompartilhar(player);
    this.compartilhando.set({
      aula: oConteudo ? null : this.aulaAtual(),
      segundos: this.fim() ? null : Math.floor(this.tempo()),
    });
  }

  private esperarOCompartilhar(player: Player): void {
    void player.pause().catch(nada);
    this.depoisDeCompartilhar = () => void player.play().catch(nada);
  }

  /** A janela fechou: o vídeo segue, menos quando a pessoa foi para outro app. */
  protected fechouOCompartilhar(saiu: boolean): void {
    const seguir = this.depoisDeCompartilhar;
    this.depoisDeCompartilhar = null;
    this.compartilhando.set(null);
    if (!saiu) seguir?.();
  }

  /** O "aos 02:14" de uma pergunta: o vídeo vai até ali; no celular, a folha das perguntas sai da frente. */
  protected irAoPonto(segundos: number): void {
    this.buscar(segundos);
    if (this.estreita()) this.painel.set(null);
  }

  /** Abrir um material pausa a aula: a pessoa vai ler em outra aba. */
  protected abriuMaterial(): void {
    if (this.tocando()) void this.player()?.pause().catch(nada);
  }

  protected alternarTelaCheia(): void {
    if (this.documento.fullscreenElement) void this.documento.exitFullscreen();
    else if (this.podeTelaCheia) void this.host.nativeElement.requestFullscreen().catch(nada);
  }

  /** Um problema com o vídeo: o Suporte abre sabendo qual é a aula e em que minuto. */
  protected relatar(): void {
    void this.router.navigate(['/portal-lider/suporte'], {
      queryParams: queryDaAula(this.id(), this.aulaAtual()?.id ?? null, this.tempo()),
    });
  }

  /** Voltar: para a página de onde a pessoa veio, ou para os detalhes do título. */
  protected sair(): void {
    if (this.navegou) this.local.back();
    else void this.router.navigate(['/portal-lider'], { queryParams: { t: this.id() } });
  }

  /**
   * A aula acabou: guarda como vista e decide o que vem. A última aula de um módulo com avaliação
   * ainda não feita chama para a avaliação (sem contagem); as outras contam até a próxima aula.
   */
  private acabou(t: Titulo, aula: Aula): void {
    this.guardar(t, aula, true);
    const modulo = this.moduloComProva();
    if (modulo && !this.estado.provaDe(t.id, modulo.numero)) {
      this.fim.set('avaliacao');
      return;
    }
    if (!this.proximaAula()) {
      this.concluiu();
      return;
    }
    this.fim.set('proxima');
    this.contagem.set(8);
    this.relogioDaContagem = setInterval(() => {
      this.contagem.update((n) => n - 1);
      if (this.contagem() <= 0) this.irParaProxima();
    }, 1000);
  }

  protected irParaProxima(): void {
    clearInterval(this.relogioDaContagem);
    const proxima = this.proximaAula();
    if (proxima)
      void this.router.navigate(['/portal-lider/assistir', this.id()], {
        queryParams: { aula: proxima.id },
        replaceUrl: true,
      });
  }

  /** "Agora não" na avaliação: segue para a próxima aula ou, no fim do conteúdo, para a conclusão. */
  protected agoraNao(): void {
    if (this.proximaAula()) this.irParaProxima();
    else this.concluiu();
  }

  /** O fim do conteúdo: a conclusão aparece e pergunta ao servidor pelo certificado (com o que acabou de ser salvo). */
  private concluiu(): void {
    this.certificados.erroAoAbrir.set(null);
    this.fim.set('concluiu');
    void this.certificados.atualizar(true);
  }

  /** Para a contagem; o "Ficar aqui" some, e o foco passa para o "Próxima aula". */
  protected ficar(): void {
    clearInterval(this.relogioDaContagem);
    this.contagem.set(0);
    this.acaoDoFim()?.nativeElement.focus({ preventScroll: true });
  }

  /**
   * Fecha o diálogo do fim. O foco volta para o play que estiver à vista; se o vídeo falhou (sem
   * play), para o botão do aviso; em último caso, para o Voltar.
   */
  protected fecharFim(): void {
    clearInterval(this.relogioDaContagem);
    this.contagem.set(0);
    this.fim.set(null);
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        const alvo =
          this.botoesTocar()
            .map((b) => b.nativeElement)
            .find((b) => b.checkVisibility()) ??
          host.querySelector<HTMLElement>('.pl-aviso button') ??
          host.querySelector<HTMLElement>('.pl-topo button');
        alvo?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  protected mexeu(): void {
    this.mostrarControles.set(true);
    clearTimeout(this.calma);
    this.calma = setTimeout(() => this.mostrarControles.set(false), CALMA);
  }

  /** Só o mouse mostra os controles ao passar; o dedo, ao tocar (no toque, o navegador também simula o mouse). */
  protected moveu(evento: PointerEvent): void {
    if (evento.pointerType === 'mouse') this.mexeu();
  }

  protected apontou(evento: PointerEvent): void {
    this.comODedo = evento.pointerType !== 'mouse';
  }

  /** Clique no vídeo: com o mouse, play/pausa; com o dedo, mostra ou esconde os controles. */
  protected clicouNaTela(): void {
    if (!this.comODedo) {
      this.alternar();
      return;
    }
    if (this.mostrarControles() && this.tocando() && !this.painel()) {
      clearTimeout(this.calma);
      this.mostrarControles.set(false);
    } else {
      this.painel.set(null);
      this.mexeu();
    }
  }

  protected cliqueDuplo(): void {
    if (!this.comODedo) this.alternarTelaCheia();
  }

  protected tecla(evento: KeyboardEvent): void {
    if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
    // Uma janela por cima (a de compartilhar, a de denunciar uma pergunta) cuida das teclas dela.
    if (this.compartilhando() || this.documento.querySelector('dialog:modal')) return;
    // Com um diálogo do fim aberto, o vídeo de trás não responde: só o Esc, que fecha o diálogo.
    if (this.fimCobre() && evento.key !== 'Escape') return;
    const alvo = evento.target as HTMLElement;
    // Escrevendo (a pergunta ao mentor) ou dentro da gaveta das perguntas: os atalhos do vídeo não valem, só o Esc.
    const escrevendo =
      alvo.isContentEditable ||
      alvo.tagName === 'TEXTAREA' ||
      alvo.tagName === 'SELECT' ||
      (alvo.tagName === 'INPUT' && (alvo as HTMLInputElement).type !== 'range');
    if (
      evento.isComposing ||
      ((escrevendo || !!alvo.closest?.('app-perguntas-da-aula')) && evento.key !== 'Escape')
    )
      return;
    const setas =
      evento.key === 'ArrowLeft' ||
      evento.key === 'ArrowRight' ||
      evento.key === 'ArrowUp' ||
      evento.key === 'ArrowDown';
    if (alvo.tagName === 'INPUT' && setas) return;
    switch (evento.key) {
      case ' ':
      case 'k':
      case 'K':
        if (alvo.tagName === 'BUTTON' || alvo.tagName === 'A') return;
        this.alternar();
        break;
      case 'ArrowLeft':
        this.pular(-10);
        break;
      case 'ArrowRight':
        this.pular(10);
        break;
      case 'ArrowUp':
        this.mudarVolume(Math.min(1, Math.round((this.volume() + 0.1) * 10) / 10));
        break;
      case 'ArrowDown':
        this.mudarVolume(Math.max(0, Math.round((this.volume() - 0.1) * 10) / 10));
        break;
      case 'm':
      case 'M':
        this.alternarMudo();
        break;
      case 'f':
      case 'F':
        this.alternarTelaCheia();
        break;
      case 'Escape':
        if (this.painel()) this.painel.set(null);
        else if (this.fim() === 'avaliacao' || this.fim() === 'concluiu') this.fecharFim();
        else if (this.fim() === 'proxima' && this.contagem() > 0) this.ficar();
        else return;
        break;
      default:
        return;
    }
    evento.preventDefault();
    this.mexeu();
  }

  protected sigla(material: Material): string {
    return siglaDo(material);
  }

  protected perguntas(modulo: Modulo): string {
    const n = modulo.perguntas?.length ?? 0;
    return n === 1 ? '1 pergunta' : `${n} perguntas`;
  }

  private acenar(nome: NomeDoIcone): void {
    this.aceno.set({ nome, chave: Date.now() });
  }

  /** Guarda onde a pessoa está na aula (ou que terminou). */
  private guardar(t: Titulo, aula: Aula, acabou = false): void {
    const duracao = this.duracao();
    if (!duracao) return;
    // O vídeo não andou desde a última vez (ficou parado aberto): não passa por cima do que outro
    // aparelho guardou.
    if (!acabou && this.tempo() === this.ultimoGuardado) return;
    this.ultimoGuardado = this.tempo();
    this.estado.salvarProgresso(t.id, aula.id, acabou ? duracao : this.tempo(), duracao);
  }
}
