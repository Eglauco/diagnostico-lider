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
  linkedSignal,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { numero } from '../../compartilhado/formatos';
import { lugarDaAula, posicaoAtual } from '../aulas-na-ordem';
import {
  depoisDaAula,
  type DepoisDaAula,
  eRevisao,
  quantasFaltam,
  vistasDe,
} from '../aulas-vistas';
import {
  Aula,
  aulasDe,
  formatoDo,
  Material,
  Modulo,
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
import { PlanosDoPortal } from '../planos/planos-do-portal';
import { PortalEstado } from '../portal-estado';
import { queryDaAula } from '../suporte/aula-do-endereco';
import { BarraDoSuporte } from '../suporte/barra-do-suporte';
import { UsoDoPortal } from '../uso-do-portal';
import { montarTocador } from '../video/montar-tocador';
import type { AvisoDoTocador, Legenda, Tocador } from '../video/tocador';

type Painel = 'aulas' | 'materiais' | 'perguntas' | 'legendas' | 'velocidade' | 'volume';
/** O que aparece quando a aula acaba: a próxima aula (ou as que faltam), a avaliação do módulo ou o fim do título. */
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

/** O que dizer quando o vídeo não toca. O botão que leva ao Suporte fica logo embaixo. */
const FALHAS = {
  equipe: 'Não conseguimos abrir este vídeo. Avise o Suporte: a mensagem já leva qual é a aula.',
  conexao: 'Não deu para carregar o vídeo. Confira a sua conexão e tente de novo.',
};

/**
 * O player em tela cheia: o vídeo da aula (quem o toca é o tocador, sem a barra dele) e os controles do
 * portal por cima, que somem com o vídeo rodando e voltam ao mexer o mouse (no celular, ao tocar na
 * tela): a linha do tempo, o som, as aulas do conteúdo, os materiais de apoio, as legendas, a
 * velocidade e a próxima aula. No fim da aula que completa um módulo com avaliação, chama para a
 * avaliação; depois da última, para as aulas que a pessoa pulou; com todas vistas, a conclusão (e o certificado). No alto, e em cada fim, o Compartilhar: a
 * aula (do começo ou do ponto em que está) vai para uma conversa ou para fora do portal, e o vídeo espera
 * a janela fechar. Se a assinatura acaba enquanto a pessoa assiste, a aula vai até o fim: as outras ficam à vista, com o cadeado, e o
 * toque leva à tela do plano. Atalhos: espaço ou K (play/pausa), ← e → (10 s), ↑ e ↓ (volume), M (som) e F (tela cheia).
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
  protected readonly planos = inject(PlanosDoPortal);
  private readonly tocador = signal<Tocador | null>(null);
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
  private readonly aulaDoEndereco = computed(() => {
    const t = this.titulo();
    const aulas = this.aulas();
    if (!t || !aulas.length) return null;
    const pedida = aulas.find((a) => a.id === this.aula());
    if (pedida) return pedida;
    // Sem aula pedida, a de onde parou; o concluído parado no fim recomeça da primeira (é rever). Quem chega
    // direto aqui (pelo e-mail, ou recarregando a página) espera a conta dizer onde foi: antes disso, seria
    // sempre a primeira, e o ponto dela ficaria por cima do guardado.
    if (aulas.length > 1 && !this.estado.carregado()) return null;
    return aulas[
      posicaoAtual(
        t,
        untracked(() => this.estado.progressoDe(t.id)),
      )
    ];
  });
  /** O plano acabou no meio de uma aula, e o catálogo relido já a traz fechada: quem está assistindo termina. */
  protected readonly aulaAtual = linkedSignal<Aula | null, Aula | null>({
    source: this.aulaDoEndereco,
    computation: (agora, antes) => {
      const passando = antes?.value;
      return agora && !agora.video && passando?.video && passando.id === agora.id
        ? passando
        : agora;
    },
  });
  /** Chegou até aqui uma aula do plano pago (a trava do endereço já manda para os detalhes antes disto). */
  protected readonly semAcesso = computed(
    () => !!this.titulo()?.bloqueado && !this.aulaAtual()?.video,
  );
  /** O que monta o player: trocar de aula (ou de vídeo) monta outro; o catálogo relido, não. */
  private readonly chaveDoVideo = computed(() => {
    const aula = this.aulaAtual();
    return aula
      ? [this.id(), aula.id, aula.video?.id ?? '', aula.video?.chave ?? ''].join('|')
      : '';
  });
  /** A seguinte na ordem, do botão dos controles (no fim da aula, quem diz a próxima é o depois). */
  protected readonly proximaAula = computed(() => {
    const atual = this.aulaAtual();
    const aulas = this.aulas();
    return atual ? (aulas[aulas.findIndex((a) => a.id === atual.id) + 1] ?? null) : null;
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
  protected readonly legendas = signal<Legenda[]>([]);
  /** O idioma da legenda escolhida (nulo: desligada). Vale para as próximas aulas também. */
  protected readonly legenda = signal<string | null>(null);
  protected readonly legendaAtiva = computed(
    () => this.legendas().find((f) => f.idioma === this.legenda()) ?? null,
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
  /** As aulas já vistas, marcadas na lista de aulas. */
  protected readonly vistas = computed<ReadonlySet<string>>(() => {
    const t = this.titulo();
    return t ? vistasDe(t, this.estado.progressoDe(t.id)) : new Set();
  });

  protected readonly fim = signal<Fim | null>(null);
  /** O que vem depois da aula que acabou: a próxima, quantas faltam e o módulo que ela completou. */
  protected readonly depois = signal<DepoisDaAula | null>(null);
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
  protected readonly lugarDaAula = lugarDaAula;
  protected readonly quantasFaltam = quantasFaltam;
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
  /** O segundo com que o player foi montado. */
  private montadoEm = 0;
  /** Está revendo esta aula: no fim, a próxima é a seguinte, e não a que falta. */
  private revisao = false;
  /** O ponto do endereço que já foi atendido: "Tentar de novo" volta para onde a pessoa estava. */
  private pontoAtendido = '';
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
      if (t.bloqueado && !aula.video) return;
      const tocador = untracked(() => this.montar(alvo, t, aula));
      if (!tocador) {
        this.falhou.set('Esta aula ainda não tem vídeo.');
        return;
      }
      this.tocador.set(tocador);
      aoLimpar(() => {
        this.uso.parou();
        this.guardar(t, aula);
        this.tocador.set(null);
        tocador.desmontar();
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
    inject(DestroyRef).onDestroy(this.planos.acompanhar());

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

  private montar(alvo: HTMLElement, t: Titulo, aula: Aula): Tocador | null {
    if (!aula.video) return null;
    this.montadoEm = this.ondeComeca(t, aula, aula.segundos ?? 0);
    this.revisao = eRevisao(t, this.estado.progressoDe(t.id), aula.id);
    return montarTocador(
      aula.video,
      alvo,
      {
        titulo: aula.nome,
        // Com as perguntas ao mentor abertas, o vídeo espera parado.
        tocar: this.painel() !== 'perguntas',
        inicio: this.montadoEm,
        mudo: this.mudo(),
        volume: this.volume(),
        esperado: aula.segundos,
        legendas: true,
      },
      (aviso) => this.ouvir(aviso, t, aula),
    );
  }

  /** O segundo pedido no endereço ou onde a pessoa parou, também na revisão de um concluído. Quem parou no fim começa do início. */
  private ondeComeca(t: Titulo, aula: Aula, duracao: number): number {
    const p = this.estado.progressoDe(t.id);
    const pedido = this.pontoAtendido === this.pontoDoEndereco(aula) ? 0 : Number(this.em());
    const parou = p && p.aula === aula.id && p.segundos > 1 ? p.segundos : 0;
    const inicio = pedido > 0 ? pedido : parou;
    return duracao && inicio >= duracao - 2 ? 0 : inicio;
  }

  private pontoDoEndereco(aula: Aula): string {
    return `${aula.id}|${this.em()}`;
  }

  private ouvir(aviso: AvisoDoTocador, t: Titulo, aula: Aula): void {
    const tocador = this.tocador();
    if (!tocador) return;
    switch (aviso.tipo) {
      case 'pronto':
        this.antesDeComecar(tocador, aviso.duracao, aviso.velocidades, t, aula);
        break;
      case 'tocando':
        this.tocando.set(true);
        // A janela de compartilhar abriu enquanto ele ainda começava.
        if (this.compartilhando()) this.esperarOCompartilhar(tocador);
        break;
      case 'andou':
        this.pontoAtendido = this.pontoDoEndereco(aula);
        this.carregando.set(false);
        // A rede oscilou e voltou: o aviso sai.
        this.falhou.set(null);
        break;
      case 'esperando':
        this.carregando.set(true);
        this.uso.esperando();
        break;
      case 'pausado':
        this.tocando.set(false);
        this.carregando.set(false);
        this.uso.parou();
        this.guardar(t, aula);
        break;
      case 'tempo':
        if (!this.arrastando) this.tempo.set(aviso.segundos);
        if (aviso.duracao) this.duracao.set(aviso.duracao);
        // Só o vídeo tocando conta como assistido (o pulo para a frente, não: conta o tempo de verdade).
        if (this.tocando() && !this.arrastando) this.uso.assistindo(t.id, aula.id);
        if (Math.abs(aviso.segundos - this.ultimoGuardado) >= GUARDAR_A_CADA) this.guardar(t, aula);
        break;
      case 'carregado':
        this.carregado.set(aviso.parte * 100);
        break;
      case 'mudo':
        this.mudo.set(true);
        break;
      case 'legendas':
        this.legendas.set(aviso.legendas);
        if (this.legendaAtiva()) tocador.legenda(this.legenda());
        break;
      case 'acabou':
        this.uso.parou();
        this.acabou(t, aula);
        break;
      case 'falhou':
        this.falhou.set(FALHAS[aviso.motivo]);
        break;
    }
  }

  /** O player está pronto e ainda não começou: o ponto e as escolhas da pessoa valem desde o primeiro quadro. */
  private antesDeComecar(
    tocador: Tocador,
    duracao: number,
    velocidades: boolean,
    t: Titulo,
    aula: Aula,
  ): void {
    this.duracao.set(duracao);
    this.falhou.set(null);
    // O que a conta guarda pode ter chegado enquanto o vídeo carregava.
    const inicio = this.ondeComeca(t, aula, duracao);
    if (inicio !== this.montadoEm) tocador.ir(inicio);
    this.revisao = eRevisao(t, this.estado.progressoDe(t.id), aula.id);
    this.tempo.set(inicio);
    this.ultimoGuardado = inicio;
    this.podeMudarVelocidade.set(velocidades);
    if (!velocidades) {
      this.velocidade.set(1);
      if (this.painel() === 'velocidade') this.painel.set(null);
    } else if (this.velocidade() !== 1) tocador.velocidade(this.velocidade());
    // Com a janela de compartilhar aberta, ele começa quando ela fechar.
    if (this.compartilhando()) this.esperarOCompartilhar(tocador);
    else if (this.painel() === 'perguntas') tocador.pausar();
    else return;
    this.carregando.set(false);
  }

  protected tentarDeNovo(): void {
    this.tentativa.update((n) => n + 1);
  }

  protected lerCatalogo(): void {
    void this.catalogo.ler();
  }

  /** Arrastando a linha do tempo: o marcador acompanha o dedo e o vídeo só pula ao soltar (a contagem da próxima aula espera). */
  protected arrastou(segundos: number): void {
    this.arrastando = true;
    clearInterval(this.relogioDaContagem);
    this.tempo.set(segundos);
  }

  protected soltou(segundos: number): void {
    this.arrastando = false;
    this.buscar(segundos);
  }

  protected alternar(): void {
    const tocador = this.tocador();
    if (!tocador || this.falhou()) return;
    if (this.tocando()) {
      tocador.pausar();
      this.acenar('pausa');
    } else {
      if (this.fim() !== null) this.fecharFim();
      tocador.tocar();
      this.acenar('play');
    }
  }

  protected pular(segundos: number): void {
    const destino = Math.min(Math.max(0, this.tempo() + segundos), this.duracao() || 0);
    this.buscar(destino);
    this.acenar(segundos < 0 ? 'recuar' : 'avancar');
  }

  protected buscar(segundos: number): void {
    const tocador = this.tocador();
    if (!tocador || !Number.isFinite(segundos)) return;
    // Um pulo direto para o último instante pode parar o vídeo lá sem o aviso do fim, e o cartão da próxima
    // aula não viria. Um segundo antes, o fim acontece tocando, como no fim normal.
    const duracao = this.duracao();
    const destino = duracao > 2 ? Math.min(segundos, duracao - 1) : segundos;
    this.tempo.set(destino);
    tocador.ir(destino);
    // Voltar no vídeo com o cartão da próxima aula na tela é ficar nesta: o cartão sai e ela toca dali.
    if (!this.fim()) return;
    this.fecharFim();
    tocador.tocar();
  }

  protected mudarVolume(valor: number): void {
    this.volume.set(valor);
    this.mudo.set(valor === 0);
    this.tocador()?.som(valor === 0, valor);
  }

  protected alternarMudo(): void {
    const mudo = !this.mudo();
    this.mudo.set(mudo);
    if (!mudo && this.volume() === 0) this.volume.set(0.6);
    this.tocador()?.som(mudo, this.volume());
  }

  protected mudarVelocidade(valor: number): void {
    this.velocidade.set(valor);
    this.tocador()?.velocidade(valor);
  }

  /** "1,25x": a vírgula do português. */
  protected rotuloDaVelocidade(valor: number): string {
    return `${String(valor).replace('.', ',')}x`;
  }

  protected escolherLegenda(faixa: Legenda | null): void {
    this.legenda.set(faixa?.idioma ?? null);
    this.tocador()?.legenda(this.legenda());
  }

  protected alternarPainel(qual: Painel): void {
    this.painel.update((atual) => (atual === qual ? null : qual));
  }

  /** Abrir as perguntas ao mentor pausa a aula (e a contagem para a próxima): a pessoa vai ler e escrever. */
  protected alternarPerguntas(): void {
    this.alternarPainel('perguntas');
    if (this.painel() !== 'perguntas') return;
    if (this.tocando()) this.tocador()?.pausar();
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
    const tocador = this.tocador();
    if (tocador && this.tocando()) this.esperarOCompartilhar(tocador);
    this.compartilhando.set({
      aula: oConteudo ? null : this.aulaAtual(),
      segundos: this.fim() ? null : Math.floor(this.tempo()),
    });
  }

  private esperarOCompartilhar(tocador: Tocador): void {
    tocador.pausar();
    this.depoisDeCompartilhar = () => tocador.tocar();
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
    if (this.tocando()) this.tocador()?.pausar();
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
   * A aula acabou: guarda como vista e decide o que vem. A que completa um módulo com avaliação ainda não
   * feita chama para a avaliação (sem contagem); as outras contam até a próxima aula. Quem chega ao fim
   * tendo pulado aulas fica sabendo quantas faltam para concluir.
   */
  private acabou(t: Titulo, aula: Aula): void {
    this.guardar(t, aula, true);
    const depois = depoisDaAula(t, aula.id, this.vistas(), this.revisao);
    this.depois.set(depois);
    this.revisao = true;
    const { modulo } = depois;
    if (modulo?.perguntas?.length && !this.estado.provaDe(t.id, modulo.numero)) {
      this.fim.set('avaliacao');
      return;
    }
    if (!depois.proxima) {
      this.concluiu();
      return;
    }
    this.fim.set('proxima');
    // Voltar para uma aula pulada é escolha da pessoa; e, se o plano acabou no meio desta aula, o cartão conta isso.
    if (depois.volta || this.titulo()?.bloqueado) return;
    this.contagem.set(8);
    this.relogioDaContagem = setInterval(() => {
      this.contagem.update((n) => n - 1);
      if (this.contagem() <= 0) this.irParaProxima();
    }, 1000);
  }

  protected irParaProxima(): void {
    clearInterval(this.relogioDaContagem);
    const proxima = this.depois()?.proxima;
    if (this.titulo()?.bloqueado)
      void this.router.navigate([this.planos.tela()], { queryParams: { conteudo: this.id() } });
    else if (proxima)
      void this.router.navigate(['/portal-lider/assistir', this.id()], {
        queryParams: { aula: proxima.id },
        replaceUrl: true,
      });
  }

  /** "Agora não" na avaliação: segue para a próxima aula, mostra as que faltam ou, com todas vistas, a conclusão. */
  protected agoraNao(): void {
    const depois = this.depois();
    if (!depois?.proxima) this.concluiu();
    else if (depois.volta) this.fim.set('proxima');
    else this.irParaProxima();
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
   * play), para o botão do aviso; em último caso, para o Voltar. Quem já está num controle (a linha do
   * tempo) continua nele.
   */
  protected fecharFim(): void {
    clearInterval(this.relogioDaContagem);
    this.contagem.set(0);
    this.fim.set(null);
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        if (host.contains(this.documento.activeElement)) return;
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
    // aparelho guardou. Com o cartão do fim na tela, a aula já ficou guardada como vista.
    if (!acabou && (this.tempo() === this.ultimoGuardado || this.fim())) return;
    this.ultimoGuardado = this.tempo();
    this.estado.salvarProgresso(
      t.id,
      aula.id,
      acabou ? duracao : this.tempo(),
      duracao,
      this.revisao,
    );
  }
}
