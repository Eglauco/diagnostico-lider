import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { computed, DOCUMENT, effect, inject, Service, signal, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { NavigationStart, Router } from '@angular/router';
import { firstValueFrom, Subscription, timeout, TimeoutError } from 'rxjs';

import type { ImagemReduzida } from '../../compartilhado/reduzir-imagem';
import { armazenamento } from '../../compartilhado/util';
import { falhaDe, situacaoDe } from '../comunidade/falhas-da-comunidade';
import { ContaPortal } from '../conta/conta-portal';
import { LinhaDoPortal } from '../linha-do-portal';
import { NumeroNoTitulo } from '../numero-no-titulo';
import { type Abertura, AtendimentoNaTela, type Saindo } from './atendimento-na-tela';
import {
  aberto,
  CHAMAM,
  DIGITANDO_A_CADA,
  DIGITANDO_NA_TELA,
  inicioDaqui,
  mensagemDaqui,
} from './regras-do-suporte';
import type {
  AvisoDoSuporte,
  Conversa,
  ContextoDoPedido,
  Estado,
  Inicio,
  Lista,
  Mensagem,
  Resolveu,
  Resumo,
} from './tipos-do-suporte';
import { ToquesDoLider } from './toques-do-lider';

const API = '/api/portal/suporte';
export const CAMINHO = '/portal-lider/suporte';

/** Sem a linha, de quanto em quanto tempo cada coisa é consultada, com a página à vista (ms). */
const PASSO = 4_000;
const INICIO_A_CADA = 30_000;
const AGORA_A_CADA = 20_000;
/** Com a aba escondida, quem tem um atendimento aberto continua sendo avisado. */
const ESCONDIDA_A_CADA = 30_000;
/** Quem não tem nada aberto confere só de vez em quando: a equipe pode voltar a falar. */
const CONFERE_A_CADA = 5 * 60_000;
/** Com a tela aberta, a pessoa conta que está aqui (o servidor espera até 50 s: PresencaDoLider.java). */
const AQUI_A_CADA = 20_000;
const MEIO_MINUTO = 30_000;
/** Trocar de página do portal desliga e liga o serviço: ele espera um pouco antes de parar (ms). */
const FOLGA_AO_SAIR = 3_000;
/** Uma mensagem que não sai tenta de novo sozinha, cada vez com mais calma (ms). */
const ESPERAS = [2_000, 5_000, 10_000, 20_000, 30_000];
/** Muitas de uma vez: elas esperam a vez, sem susto (ms). */
const RAPIDO_DEMAIS = 429;
const COM_CALMA = 6_000;
/** Até quando uma que esperou a internet ainda sai sozinha. Depois disso, quem decide é a pessoa. */
const VALE_POR = 24 * 60 * 60_000;
const ESPEROU_DEMAIS = 'Ficou esperando a internet por mais de um dia.';
/** A pessoa pode estar lendo a mesma conversa em outra aba: antes de avisar, dá tempo de saber (ms). */
const ANTES_DE_AVISAR = 1_500;
/** Até aqui, a diferença para o relógio do servidor é só o tempo que a resposta levou (ms). */
const FOLGA_DO_RELOGIO = 5_000;
/** Um pedido sem resposta neste tempo acabou (ms). A imagem leva mais. */
const DEMORA = 20_000;
const DEMORA_DA_IMAGEM = 60_000;
/** O que a pessoa escreveu, só nesta aba: o que ainda não mandou e o que mandou e ainda não saiu. */
const RASCUNHOS = 'pl.suporte.rascunhos';
const SAINDO = 'pl.suporte.saindo';
/** O aviso do Suporte que a pessoa fechou, neste navegador. */
const DISPENSADO = 'pl.suporte.dispensado';

export type Falha = string | null;

/** O que a pessoa manda de uma vez: um texto, uma imagem ou os dois (que viram duas mensagens). */
export interface Envio {
  texto: string;
  imagem: (ImagemReduzida & { previa: string }) | null;
}

/** O que fica guardado na aba é sempre de uma conta. */
interface NaAba {
  conta: string;
}
interface Rascunhos extends NaAba {
  textos: Record<string, string>;
}
/** Os textos que ainda iam sair. Uma imagem não cabe na aba: ela só espera com a página aberta. */
interface OQueSaia extends NaAba {
  itens: { id: number; abertura: Abertura | null; saindo: Omit<Saindo, 'imagem'>[] }[];
}

const ateOnde = (e: Estado): string => `${e.id}:${e.ultimaSeq}`;
const semPressa = (e: Estado | null): boolean =>
  e?.situacao === 'encerrado' || (e?.situacao === 'fila' && e.fila?.posicao === 0);

/** A equipe desligou o Suporte: não é falta de internet, e tentar de novo sozinho não adianta (ErrosDoSuporte.java). */
const foraDoAr = (e: HttpErrorResponse): boolean =>
  (e.error as { codigo?: string } | null)?.codigo === 'fora-do-ar';

/** A internet, ou o servidor reiniciando: vale tentar de novo. */
const passageira = (e: unknown): boolean =>
  e instanceof TimeoutError ||
  (e instanceof HttpErrorResponse &&
    (e.status === 0 || e.status === 408 || (e.status >= 500 && !foraDoAr(e))));

const chaveNova = (): string =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
        (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16),
      );

/**
 * O Suporte no portal: o atendimento aberto (que a barra acompanha em qualquer tela), as conversas que passaram pela tela, o que
 * ainda está saindo e o que chega pela linha. Sem ela, consulta de tempos em tempos. Nada de uma conta fica para a outra.
 * As mesmas regras do app (app/src/api/suporte.ts).
 */
@Service()
export class SuporteDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly linha = inject(LinhaDoPortal);
  private readonly numero = inject(NumeroNoTitulo);
  private readonly titulo = inject(Title);
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly janela = this.documento.defaultView!;
  readonly toques = inject(ToquesDoLider);

  /** O que a tela de começar mostra (nula: ainda não veio). */
  readonly inicio = signal<Inicio | null>(null);
  readonly erroDoInicio = signal<Falha>(null);
  /** O atendimento que a pessoa tem para acompanhar: o aberto, ou o que acabou de encerrar e ela ainda não viu. */
  readonly atual = signal<AtendimentoNaTela | null>(null);
  readonly lista = signal<readonly Resumo[] | null>(null);
  readonly temMais = signal(false);
  readonly erroDaLista = signal<Falha>(null);
  /** Em quais atendimentos alguém da equipe está escrevendo. */
  readonly digitando = signal<ReadonlySet<number>>(new Set());
  /** Para o leitor de tela. */
  readonly anuncio = signal('');
  readonly semInternet = signal(false);
  /** A hora de agora, de meio em meio minuto: "agora" vira "10:42" sem recarregar. */
  readonly agora = signal(Date.now());
  /** A aba está à vista e com o foco. */
  readonly emFoco = signal(true);
  /** Janelas abertas por cima da conversa. */
  private readonly cobertas = signal(0);
  /** A pessoa vê a conversa que está na tela: a aba tem o foco e nada a cobre. */
  readonly vendo = computed(() => this.emFoco() && !this.cobertas());
  private readonly telas = signal(0);
  /** O atendimento que está na tela agora (a página conta). */
  readonly naTela = signal<AtendimentoNaTela | null>(null);
  /** O atalho do alto das Mensagens está à vista: ele já diz o que a barra diria. */
  readonly atalhoNaTela = signal(false);
  /** A altura do que está embaixo na tela do Suporte (0: ela não está aberta). */
  readonly pe = signal(0);

  /** O que a pessoa fechou (o atendimento e a última mensagem): só volta se acontecer mais alguma coisa. */
  private readonly dispensado = signal(armazenamento.ler<string>(DISPENSADO));
  /** Dá para fechar o convite do fim e o recado de quando a equipe está fechada. Quem espera a vez não perde o lugar de vista. */
  readonly daParaFechar = computed(() => semPressa(this.atual()?.estado() ?? null));
  private readonly paraAcompanhar = computed(() => {
    const e = this.atual()?.estado() ?? null;
    return e && semPressa(e) && this.dispensado() === ateOnde(e) ? null : e;
  });
  /** O que a barra que acompanha a pessoa pelo portal mostra (nula: nada, ou ela já está no Suporte). */
  readonly barra = computed(() => (this.telas() ? null : (this.paraAcompanhar()?.barra ?? null)));
  /** A mesma, sem o que o atalho das Mensagens já diz: é a que flutua sobre as páginas. */
  readonly barraFlutuando = computed(() =>
    this.atalhoNaTela() || !this.atual()?.id() ? null : this.barra(),
  );
  /** A vez é da pessoa: a barra aparece até onde há algo preso embaixo. */
  readonly chamando = computed(() => this.barraFlutuando()?.tom === 'chama');
  readonly novas = computed(() => this.paraAcompanhar()?.novas ?? 0);

  /** O assunto escolhido para começar: quem segue uma dica e volta encontra o que tinha escolhido. */
  readonly assunto = signal<number | null>(null);
  /** A tela do portal em que a pessoa estava antes de abrir o Suporte: o nome e o endereço. */
  onde: string | null = null;
  vimDe: string | null = null;

  private readonly guardados = new Map<number, AtendimentoNaTela>();
  /** Um número passou para outro atendimento da memória: quem o mostra precisa trocar. */
  private readonly trocas = signal(0);
  /** O que a pessoa começou e o servidor ainda não respondeu com o número. */
  private abrindo: AtendimentoNaTela | null = null;
  private ligados = 0;
  private funcionando = false;
  private parada: ReturnType<typeof setTimeout> | undefined;
  private relogio: ReturnType<typeof setInterval> | undefined;
  private navegacao: Subscription | null = null;
  private sairDaLinha: (() => void) | null = null;
  private readonly digitandoAte = new Map<number, ReturnType<typeof setTimeout>>();
  private digiteiEm = 0;
  private aquiEm = 0;
  private agoraEm = 0;
  private inicioEm = 0;
  private lendoAgora: Promise<void> | null = null;
  private lendoInicio: Promise<void> | null = null;
  private lendoLista = 0;
  private esperaDaLista: ReturnType<typeof setTimeout> | undefined;
  /** A próxima vez que o que não saiu tenta de novo, e quantas já foram. */
  private volta: ReturnType<typeof setTimeout> | undefined;
  private tentativas = 0;
  private naConta: string | null = null;
  /** Muda quando a memória é esquecida: a resposta de um pedido de antes não vale mais. */
  private vida = 0;
  /** Quanto o relógio do servidor está à frente do deste computador (ms). */
  private adiantado = 0;

  private readonly mudouOFoco = () =>
    this.emFoco.set(this.documento.visibilityState === 'visible' && this.documento.hasFocus());

  private readonly mudouAVista = () => {
    this.mudouOFoco();
    if (this.documento.visibilityState !== 'visible') {
      if (this.telas()) this.linha.dizer({ t: 'suporte-saiu' });
      return;
    }
    this.agora.set(Date.now());
    this.dizerQueEstou();
    if (!this.linha.aberta()) this.atualizar();
  };

  private readonly mudouAInternet = () => {
    this.semInternet.set(!this.janela.navigator.onLine);
    if (this.semInternet()) return;
    this.tentativas = 0;
    this.atualizar();
  };

  /** Depois de recarregar a página, o navegador só deixa o som tocar quando a pessoa mexe nela. */
  private readonly mexeu = () => {
    if (this.atual()?.aberto() && this.toques.som() && this.toques.somPreso())
      void this.toques.soltarOSom();
  };

  /** Com alguma coisa por sair, o navegador pergunta antes de fechar a aba. */
  private readonly antesDeFechar = (e: BeforeUnloadEvent) => {
    if (this.conta.trocando || this.conta.saindo) return;
    if (this.todos().some((a) => a.saindo().length)) e.preventDefault();
  };

  constructor() {
    this.conta.aoSair({ saiu: () => this.sairDaConta() });
    const marca = () => this.conta.pessoa()?.conta ?? null;
    // Já: o campo que aparece primeiro encontra o que a pessoa tinha escrito.
    this.mudouAConta(untracked(marca));
    effect(() => {
      const agora = marca();
      untracked(() => this.mudouAConta(agora));
    });
    effect(() => this.numero.contar('suporte', this.novas()));
  }

  /** Tira o aviso da frente. O atendimento continua no Suporte. */
  dispensar(): void {
    const e = this.atual()?.estado();
    if (!e || !semPressa(e)) return;
    this.dispensado.set(ateOnde(e));
    armazenamento.gravar(DISPENSADO, ateOnde(e));
  }

  // ——— Ligar e desligar ———

  /** Liga enquanto o portal está aberto; a função devolvida desliga. */
  ligar(): () => void {
    clearTimeout(this.parada);
    this.ligados++;
    if (!this.funcionando) this.comecarAOuvir();
    let desligou = false;
    return () => {
      if (desligou) return;
      desligou = true;
      if (--this.ligados === 0) this.parada = setTimeout(() => this.parar(), FOLGA_AO_SAIR);
    };
  }

  private comecarAOuvir(): void {
    this.funcionando = true;
    this.mudouOFoco();
    this.semInternet.set(!this.janela.navigator.onLine);
    this.documento.addEventListener('visibilitychange', this.mudouAVista);
    this.janela.addEventListener('focus', this.mudouOFoco);
    this.janela.addEventListener('blur', this.mudouOFoco);
    this.janela.addEventListener('online', this.mudouAInternet);
    this.janela.addEventListener('offline', this.mudouAInternet);
    this.janela.addEventListener('beforeunload', this.antesDeFechar);
    this.documento.addEventListener('click', this.mexeu, true);
    this.documento.addEventListener('keydown', this.mexeu, true);
    // Onde a pessoa estava, lido antes de a tela mudar: a equipe entende o pedido sem perguntar (e ela pode tirar).
    this.navegacao = this.router.events.subscribe((e) => {
      if (!(e instanceof NavigationStart) || !noSuporte(e.url) || noSuporte(this.router.url))
        return;
      this.onde = nomeDaTela(this.titulo.getTitle());
      this.vimDe = this.router.url.startsWith('/portal-lider') ? this.router.url : null;
    });
    this.relogio = setInterval(() => this.consultar(), PASSO);
    this.sairDaLinha = this.linha.ouvir({
      recebeu: (aviso) => this.recebeu(aviso as AvisoDoSuporte),
      abriu: () => {
        this.dizerQueEstou();
        this.atualizar();
      },
    });
    this.trazerOQueSaia();
    void this.lerAgora();
  }

  private parar(): void {
    if (this.ligados > 0 || !this.funcionando) return;
    this.funcionando = false;
    clearInterval(this.relogio);
    this.documento.removeEventListener('visibilitychange', this.mudouAVista);
    this.janela.removeEventListener('focus', this.mudouOFoco);
    this.janela.removeEventListener('blur', this.mudouOFoco);
    this.janela.removeEventListener('online', this.mudouAInternet);
    this.janela.removeEventListener('offline', this.mudouAInternet);
    this.janela.removeEventListener('beforeunload', this.antesDeFechar);
    this.documento.removeEventListener('click', this.mexeu, true);
    this.documento.removeEventListener('keydown', this.mexeu, true);
    this.navegacao?.unsubscribe();
    this.sairDaLinha?.();
    this.sairDaLinha = null;
    this.esquecer();
  }

  private mudouAConta(marca: string | null): void {
    if (marca === this.naConta) return;
    if (this.naConta !== null) this.esquecer();
    this.naConta = marca;
    if (marca === null) return;
    // O que outra conta deixou nesta aba não fica para depois: o computador pode ser de mais gente.
    for (const onde of [RASCUNHOS, SAINDO]) if (!this.daAba(onde)) this.guardarNaAba(onde, null);
    if (!this.funcionando) return;
    this.trazerOQueSaia();
    void this.lerAgora();
  }

  /** Saiu da conta: nada fica nesta aba (o computador pode ser de outros). */
  private sairDaConta(): void {
    this.esquecer();
    this.naConta = null;
    this.guardarNaAba(RASCUNHOS, null);
    this.guardarNaAba(SAINDO, null);
  }

  /** A memória vai embora. O que a pessoa escreveu continua guardado na aba, com o nome da conta dela. */
  private esquecer(): void {
    this.vida++;
    for (const t of this.digitandoAte.values()) clearTimeout(t);
    clearTimeout(this.esperaDaLista);
    clearTimeout(this.volta);
    for (const a of this.todos()) a.soltar();
    this.digitandoAte.clear();
    this.guardados.clear();
    this.abrindo = null;
    this.lendoAgora = null;
    this.lendoInicio = null;
    this.digiteiEm = this.aquiEm = this.agoraEm = this.inicioEm = this.tentativas = 0;
    this.onde = null;
    this.vimDe = null;
    this.inicio.set(null);
    this.erroDoInicio.set(null);
    this.atual.set(null);
    this.assunto.set(null);
    this.lista.set(null);
    this.temMais.set(false);
    this.erroDaLista.set(null);
    this.digitando.set(new Set());
    this.anuncio.set('');
  }

  /** Uma tela do Suporte abriu: quem atende vê que a pessoa está aqui. A função devolvida diz que ela fechou. */
  comTelaAberta(): () => void {
    this.telas.update((n) => n + 1);
    this.dizerQueEstou();
    let fechou = false;
    return () => {
      if (fechou) return;
      fechou = true;
      this.telas.update((n) => Math.max(0, n - 1));
      if (!this.telas()) this.linha.dizer({ t: 'suporte-saiu' });
    };
  }

  /** Uma janela abriu por cima da conversa: o que chega atrás dela não foi visto. A função devolvida diz que ela fechou. */
  cobrir(): () => void {
    this.cobertas.update((n) => n + 1);
    return () => this.cobertas.update((n) => n - 1);
  }

  private dizerQueEstou(): void {
    if (!this.telas() || this.documento.visibilityState !== 'visible') return;
    this.aquiEm = Date.now();
    this.linha.dizer({ t: 'suporte-aqui' });
  }

  private todos(): AtendimentoNaTela[] {
    return [...this.guardados.values(), ...(this.abrindo ? [this.abrindo] : [])];
  }

  /** Todo pedido passa por aqui: ele tem hora para acabar e é da conta que o fez. */
  private async pedir<T>(
    metodo: 'GET' | 'POST' | 'PUT',
    caminho: string,
    { corpo, params, demora }: { corpo?: unknown; params?: HttpParams; demora?: number } = {},
  ): Promise<T> {
    const vida = this.vida;
    try {
      const r = await firstValueFrom(
        this.http
          .request<T>(metodo, API + caminho, { body: corpo, params, observe: 'response' })
          .pipe(timeout(demora ?? DEMORA)),
      );
      this.acertarORelogio(r.headers);
      if (vida === this.vida) return r.body as T;
    } catch (e) {
      if (vida === this.vida) throw e;
    }
    return new Promise<never>(() => undefined);
  }

  private acertarORelogio(cabecalhos: HttpHeaders): void {
    const diferenca = Date.parse(cabecalhos.get('Date') ?? '') - Date.now();
    if (!Number.isNaN(diferenca))
      this.adiantado = Math.abs(diferenca) > FOLGA_DO_RELOGIO ? diferenca : 0;
  }

  /** Que horas são para o servidor: uma contagem até uma hora dele não depende do relógio do computador estar certo. */
  agoraNoServidor(): number {
    return Date.now() + this.adiantado;
  }

  // ——— O que chega ———

  private recebeu(aviso: AvisoDoSuporte): void {
    switch (aviso.t) {
      case 'suporte': {
        this.reconhecer(aviso.e);
        const a = this.atendimento(aviso.a);
        const situacao = a.estado()?.situacao;
        // O que veio antes desta notícia já estava lá.
        a.tocouAte ??= (aviso.m[0]?.seq ?? aviso.e.ultimaSeq + 1) - 1;
        const completo = a.avisou(aviso.e, aviso.m);
        this.acompanhar(a);
        this.contarOQueChegou(a, aviso.m);
        if (!completo) void this.buscar(a);
        if (situacao !== aviso.e.situacao || aviso.m.length) this.mudouALista();
        break;
      }
      case 'suporte-digitando':
        this.estaDigitando(aviso.a);
        break;
      case 'suporte-ajustes':
        if (this.inicio()) void this.lerInicio();
        break;
      default:
        break;
    }
  }

  /**
   * A linha pode contar do atendimento novo antes da resposta do pedido que o abriu: é o mesmo que já está na tela. Só um aberto:
   * o que já terminou não é o que a pessoa acabou de escrever.
   */
  private reconhecer(e: Estado): void {
    if (this.abrindo && aberto(e) && !this.guardados.has(e.id)) this.darNumero(this.abrindo, e.id);
  }

  private darNumero(a: AtendimentoNaTela, id: number): void {
    const outro = this.guardados.get(id);
    if (outro === a) return;
    const escrito = this.rascunho(a);
    this.guardarRascunho(a, '');
    if (a.id()) {
      this.guardados.delete(a.id());
      a.recomecar();
    }
    if (outro) a.herdar(outro);
    a.id.set(id);
    a.abertura = null;
    this.guardados.set(id, a);
    if (this.abrindo === a) this.abrindo = null;
    if (outro) {
      if (this.atual() === outro) this.atual.set(a);
      this.trocas.update((n) => n + 1);
    }
    // O que a pessoa começou a escrever enquanto ele não tinha número vai com ele.
    if (escrito) this.guardarRascunho(a, juntos(this.rascunho(a), escrito));
    this.guardarOQueSai();
  }

  /** O atendimento com este número, já na memória ou não. */
  atendimento(id: number): AtendimentoNaTela {
    this.trocas();
    let a = this.guardados.get(id);
    if (!a) this.guardados.set(id, (a = this.novo(id)));
    return a;
  }

  private novo(id = 0): AtendimentoNaTela {
    return new AtendimentoNaTela(id, () => this.guardarOQueSai());
  }

  /** O que a pessoa acompanha: o que está aberto nunca sai da frente por causa de um que já terminou. */
  private acompanhar(a: AtendimentoNaTela): void {
    const e = a.estado();
    const atual = this.atual();
    if (atual && atual !== a && atual.aberto() && !aberto(e)) return;
    if (e && (aberto(e) || e.barra)) this.atual.set(a);
    else if (atual === a) this.atual.set(null);
  }

  /** Cada mensagem é contada uma vez, venha pela linha, por uma consulta ou na resposta de um envio. */
  private contarOQueChegou(a: AtendimentoNaTela, novas: readonly Mensagem[]): void {
    const ate = a.tocouAte ?? a.estado()?.ultimaSeq ?? 0;
    const ineditas = novas.filter((m) => m.seq > ate);
    a.tocouAte = Math.max(ate, ...ineditas.map((m) => m.seq));
    const contam = ineditas.filter(
      (m) => m.de === 'equipe' || (m.de === 'sistema' && CHAMAM.has(m.aviso ?? '')),
    );
    const ultima = contam.at(-1);
    if (!ultima) return;
    this.parouDeDigitar(a.id());
    const nome = a.estado()?.atendente?.nome ?? null;
    this.anuncio.set(
      contam
        .slice(-3)
        .map((m) =>
          m.de === 'sistema'
            ? `${mensagemDaqui(m).texto}.`
            : `${m.nome ?? nome ?? 'A equipe'}: ${m.texto ?? 'mandou uma imagem'}`,
        )
        .join(' '),
    );
    // A pessoa mesma acabou de encerrar, continuar ou responder: isso não precisa chamar ninguém.
    if (a.fazendo()) return;
    const entrou = contam.some((m) => m.aviso === 'entrou');
    if (entrou) this.toques.tocar('fila');
    if (this.emFoco()) {
      if (!entrou && !(this.vendo() && this.naTela() === a)) this.toques.tocar('mensagem');
      return;
    }
    const vida = this.vida;
    setTimeout(() => {
      if (vida !== this.vida || this.emFoco()) return;
      if ((a.estado()?.lidaPorMim ?? 0) >= ultima.seq) return;
      if (!entrou) this.toques.tocar('mensagem');
      const [titulo, corpo] = avisoDe(contam, nome);
      this.toques.avisar(
        titulo,
        corpo,
        String(a.id()),
        () => void this.router.navigateByUrl(`${CAMINHO}/${a.id()}`),
      );
    }, ANTES_DE_AVISAR);
  }

  private estaDigitando(id: number): void {
    clearTimeout(this.digitandoAte.get(id));
    this.digitandoAte.set(
      id,
      setTimeout(() => this.parouDeDigitar(id), DIGITANDO_NA_TELA),
    );
    if (!this.digitando().has(id)) this.digitando.update((s) => new Set(s).add(id));
  }

  private parouDeDigitar(id: number): void {
    clearTimeout(this.digitandoAte.get(id));
    this.digitandoAte.delete(id);
    if (!this.digitando().has(id)) return;
    this.digitando.update((s) => new Set([...s].filter((x) => x !== id)));
  }

  // ——— Ler ———

  /** Sem a linha: o que está na tela vem de tempos em tempos. Com ela, só a presença e o que se perdeu no caminho. */
  private consultar(): void {
    const agora = Date.now();
    if (this.naConta === null) return;
    const naLinha = this.linha.aberta();
    const comInternet = this.janela.navigator.onLine;
    if (this.documento.visibilityState !== 'visible') {
      // A aba ficou atrás: sem a linha, só daqui sai o aviso de que chegou a vez dela.
      const a = this.atual();
      if (naLinha || !comInternet || !a?.id() || !a.aberto()) return;
      if (agora - this.agoraEm >= ESCONDIDA_A_CADA) void this.lerAgora();
      return;
    }
    if (agora - this.agora() >= MEIO_MINUTO) this.agora.set(agora);
    if (this.telas() && agora - this.aquiEm >= AQUI_A_CADA) this.dizerQueEstou();
    if (!comInternet) return;
    this.contarLeituras();
    // "Hoje, até as 18h" e "Voltamos amanhã" só valem no dia em que vieram.
    if (this.telas() && this.inicio() && !mesmoDia(agora, this.inicioEm)) void this.lerInicio();
    const c = this.naTela();
    if (naLinha) {
      const falta = c?.lido() && c.aberto() && c.ultima < (c.estado()?.ultimaSeq ?? 0);
      if (c?.id() && !c.buscando && (falta || c.falha())) void this.buscar(c);
      return;
    }
    if (c?.id() && !c.sumiu() && (c.falha() || !c.lido() || c.aberto())) {
      if (!c.buscando) void this.buscar(c);
    } else if (this.telas()) {
      if (agora - this.inicioEm > INICIO_A_CADA) void this.lerInicio();
    } else if (agora - this.agoraEm > (this.atual() ? AGORA_A_CADA : CONFERE_A_CADA)) {
      void this.lerAgora();
    }
  }

  /** A linha abriu, a internet ou a aba voltou: o que aconteceu no intervalo. */
  private atualizar(): void {
    if (this.naConta === null) return;
    const c = this.naTela();
    if (c?.id()) void this.buscar(c);
    if (!c || c !== this.atual()) void this.lerAgora();
    if (this.telas()) void this.lerInicio();
    this.mudouALista();
    this.contarLeituras();
    this.mandarTudo();
  }

  lerAgora(): Promise<void> {
    this.lendoAgora ??= this.lerAgoraDeVez().finally(() => (this.lendoAgora = null));
    return this.lendoAgora;
  }

  private async lerAgoraDeVez(): Promise<void> {
    const saiu = Date.now();
    this.agoraEm = saiu;
    try {
      const { atual } = await this.pedir<{ atual: Estado | null }>('GET', '/agora');
      this.porAtual(atual, saiu);
    } catch {
      // Sem internet, ou o servidor reiniciando: a próxima consulta tenta de novo.
    }
  }

  private porAtual(e: Estado | null, saiu: number): void {
    const antes = this.atual();
    // O que a pessoa acompanhava já terminou (em outro aparelho). O que foi aberto depois desta pergunta continua.
    if (antes?.id() && antes.id() !== e?.id && antes.soubeEm < saiu) {
      this.atual.set(null);
      if (antes.lido()) void this.buscar(antes);
    }
    if (!e) return;
    this.reconhecer(e);
    const a = this.atendimento(e.id);
    a.tocouAte ??= e.ultimaSeq;
    a.receberEstado(e, saiu);
    this.acompanhar(a);
    // O estado contou que há mensagens novas: elas vêm agora.
    if (e.ultimaSeq > (a.lido() ? a.ultima : a.tocouAte)) void this.buscar(a);
  }

  /** "Tentar de novo" na tela de começar. */
  tentarOInicio(): Promise<void> {
    this.erroDoInicio.set(null);
    return this.lerInicio();
  }

  lerInicio(): Promise<void> {
    this.lendoInicio ??= this.lerInicioDeVez().finally(() => (this.lendoInicio = null));
    return this.lendoInicio;
  }

  private async lerInicioDeVez(): Promise<void> {
    const saiu = Date.now();
    this.inicioEm = saiu;
    try {
      const r = await this.pedir<Inicio>('GET', '');
      this.porAtual(r.atual, saiu);
      this.inicio.set(inicioDaqui(r));
      this.erroDoInicio.set(null);
    } catch (e) {
      if (!this.inicio())
        this.erroDoInicio.set(
          falhaDe(e, 'Não deu para abrir o Suporte agora. Confira a internet e tente de novo.'),
        );
    }
  }

  /** Lê o atendimento, ou só o que veio depois do que a tela já tem. Uma busca por vez. */
  buscar(a: AtendimentoNaTela): Promise<void> {
    if (a.buscando) {
      a.buscarDeNovo = true;
      return a.buscando;
    }
    a.buscando = this.buscarDeVez(a).finally(() => {
      a.buscando = null;
      if (!a.buscarDeNovo) return;
      a.buscarDeNovo = false;
      void this.buscar(a);
    });
    return a.buscando;
  }

  private async buscarDeVez(a: AtendimentoNaTela): Promise<void> {
    const saiu = Date.now();
    let params = new HttpParams().set('depois', a.lido() ? a.ultima : 0);
    // Sem a linha, é este pedido que conta para a equipe que a pessoa está aqui.
    if (this.naTela() === a && this.documento.visibilityState === 'visible')
      params = params.set('aqui', true);
    try {
      const r = await this.pedir<Conversa>('GET', `/atendimentos/${a.id()}`, { params });
      a.receber(r, saiu);
      this.acompanhar(a);
      this.contarOQueChegou(a, r.mensagens);
      // Chegou uma pela linha enquanto esta resposta vinha: ela já não a trouxe.
      if (r.estado.ultimaSeq < (a.estado()?.ultimaSeq ?? 0)) a.buscarDeNovo = true;
    } catch (e) {
      if (situacaoDe(e) === 404) a.sumiu.set(true);
      else if (!a.lido() && !a.saindo().length)
        a.falha.set(
          falhaDe(e, 'Não deu para abrir a conversa agora. Confira a internet e tente de novo.'),
        );
    }
  }

  // ——— Meus atendimentos ———

  async lerLista(): Promise<void> {
    const vez = ++this.lendoLista;
    this.erroDaLista.set(null);
    try {
      const r = await this.pedir<Lista>('GET', '/atendimentos');
      if (vez !== this.lendoLista) return;
      // Os mais antigos que a pessoa já tinha pedido continuam embaixo (o aberto, no alto, pode ter o número menor de todos).
      const ultimo = r.temMais ? (r.atendimentos.at(-1)?.id ?? 0) : 0;
      const antigos =
        this.lista()?.filter((x) => x.id < ultimo && x.situacao === 'encerrado') ?? [];
      this.lista.set(semRepetir(r.atendimentos, antigos));
      if (!antigos.length) this.temMais.set(r.temMais);
    } catch (e) {
      if (vez === this.lendoLista && !this.lista())
        this.erroDaLista.set(
          falhaDe(
            e,
            'Não deu para buscar os seus atendimentos. Confira a internet e tente de novo.',
          ),
        );
    }
  }

  async lerMaisDaLista(): Promise<Falha> {
    const ultimo = this.lista()?.at(-1);
    if (!ultimo) return null;
    try {
      const r = await this.pedir<Lista>('GET', '/atendimentos', {
        params: new HttpParams().set('antes', ultimo.id),
      });
      this.lista.update((l) => semRepetir(l ?? [], r.atendimentos));
      this.temMais.set(r.temMais);
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para buscar os mais antigos. Tente de novo.');
    }
  }

  private naLista(id: number, parte: Partial<Resumo>): void {
    this.lista.update((l) => l?.map((x) => (x.id === id ? { ...x, ...parte } : x)) ?? null);
  }

  private mudouALista(): void {
    if (!this.lista()) return;
    clearTimeout(this.esperaDaLista);
    this.esperaDaLista = setTimeout(() => void this.lerLista(), 600);
  }

  // ——— Escrever ———

  /** A primeira mensagem abre o atendimento. A conversa aparece na hora, com ela saindo. */
  comecar(envio: Envio, assunto: number | null, contexto: ContextoDoPedido | null): void {
    const saindo = this.prepararSaida(envio);
    if (!saindo.length) return;
    const a = this.novo();
    a.abertura = { chave: chaveNova(), assunto, contexto };
    this.abrindo = a;
    this.atual.set(a);
    this.sair(a, saindo);
  }

  /** Manda na conversa: aparece na hora, "Enviando", e sai na ordem em que foi escrita. */
  enviar(a: AtendimentoNaTela, envio: Envio): void {
    const saindo = this.prepararSaida(envio);
    if (saindo.length) this.sair(a, saindo);
  }

  tentarDeNovo(a: AtendimentoNaTela): void {
    this.sair(a, []);
  }

  /** As que tinham falhado vão de novo, na frente das que a pessoa acabou de escrever. */
  private sair(a: AtendimentoNaTela, novas: readonly Saindo[]): void {
    a.mudarASaida((l) => [...l.map(deNovo), ...novas]);
    // Quem escreve mexeu na página: é a hora em que o navegador deixa o som tocar.
    void this.toques.soltarOSom();
    void this.mandar(a);
  }

  private prepararSaida(envio: Envio): Saindo[] {
    const comum = {
      em: new Date().toISOString(),
      estado: 'enviando' as const,
      falha: null,
    };
    const saindo: Saindo[] = [];
    if (envio.texto)
      saindo.push({ ...comum, chave: chaveNova(), texto: envio.texto, imagem: null });
    if (envio.imagem)
      saindo.push({ ...comum, chave: chaveNova(), texto: null, imagem: envio.imagem });
    return saindo;
  }

  /** Desistiu de uma que não saiu. Se era a única de um que nem começou, a tela volta para o começo com o texto no campo. */
  descartar(a: AtendimentoNaTela, chave: string): void {
    const m = a.saindo().find((x) => x.chave === chave);
    a.tirar((x) => x.chave === chave);
    if (a.id() || a.saindo().length) return;
    const texto = juntos(m?.texto, this.rascunho(a));
    this.guardarRascunho(a, '');
    this.guardarRascunho(null, texto);
    this.abrindo = null;
    if (this.atual() === a) this.atual.set(null);
  }

  /** Manda o que espera neste atendimento, uma de cada vez, na ordem em que a pessoa escreveu. */
  private async mandar(a: AtendimentoNaTela): Promise<void> {
    if (a.mandando) return;
    a.mandando = true;
    try {
      for (;;) {
        const m = a.saindo().find((x) => x.estado !== 'falhou');
        if (!m) return;
        const esta = (x: Saindo) => x.chave === m.chave;
        if (Date.now() - Date.parse(m.em) > VALE_POR) {
          this.naoSaiu(a, esta, ESPEROU_DEMAIS);
          continue;
        }
        if (m.estado !== 'enviando') this.marcar(a, esta, 'enviando');
        try {
          if (a.id()) await this.mandarUma(a, m);
          else await this.abrir(a, m);
          this.tentativas = 0;
        } catch (e) {
          const situacao = situacaoDe(e);
          if (situacao === RAPIDO_DEMAIS) {
            // Continua "Enviando…": não falta internet, só um instante.
            this.voltarEm(COM_CALMA);
            return;
          }
          // Sem a sessão (401), ou com outra conta (412), a página muda: o que não saiu espera guardado na aba.
          if (passageira(e) || situacao === 401 || situacao === 412) {
            this.marcar(a, (x) => x.estado === 'enviando', 'esperando');
            this.voltarEm(ESPERAS[Math.min(this.tentativas++, ESPERAS.length - 1)]);
            return;
          }
          // Uma mensagem que o servidor não quis não segura o resto; a conversa encerrada, sim.
          const soEla = situacao === 422 && !!a.id();
          this.naoSaiu(
            a,
            (x) => !soEla || esta(x),
            falhaDe(e, 'Não deu para enviar agora. Tente de novo.'),
          );
          if (situacao === 409 && a.id()) void this.buscar(a);
          // O Suporte pode ter saído do ar enquanto ela escrevia: a tela de começar precisa saber.
          if (!a.id()) void this.lerInicio();
          if (!soEla) return;
        }
      }
    } finally {
      a.mandando = false;
    }
  }

  /** O que abre o atendimento é a primeira que ainda vai sair: um texto vai no próprio pedido, uma imagem vai logo depois dele. */
  private async abrir(a: AtendimentoNaTela, primeira: Saindo): Promise<void> {
    const saiu = Date.now();
    a.abertura ??= { chave: chaveNova(), assunto: null, contexto: null };
    const comTexto = primeira.texto !== null;
    const r = await this.pedir<Conversa>('POST', '/atendimentos', {
      corpo: {
        ...a.abertura,
        chave: comTexto ? primeira.chave : a.abertura.chave,
        texto: primeira.texto,
        imagem: !comTexto,
      },
    });
    this.darNumero(a, r.estado.id);
    a.receber(r, saiu);
    // O que já estava nele (aberto em outro aparelho) não acabou de chegar.
    a.tocouAte = Math.max(a.tocouAte ?? 0, r.estado.ultimaSeq);
    this.acompanhar(a);
    this.mudouALista();
  }

  private async mandarUma(a: AtendimentoNaTela, m: Saindo): Promise<void> {
    const saiu = Date.now();
    const params = new HttpParams().set('depois', a.ultima);
    let r: Conversa;
    if (m.imagem) {
      const corpo = new FormData();
      corpo.append('arquivo', m.imagem.arquivo, 'imagem.jpg');
      r = await this.pedir('POST', `/atendimentos/${a.id()}/imagens`, {
        corpo,
        params: params.set('chave', m.chave),
        demora: DEMORA_DA_IMAGEM,
      });
    } else {
      r = await this.pedir('POST', `/atendimentos/${a.id()}/mensagens`, {
        corpo: { chave: m.chave, texto: m.texto },
        params,
      });
    }
    a.receber(r, saiu);
    // A resposta traz a mensagem. Se ela não veio (já tinha chegado antes), sai daqui do mesmo jeito.
    a.tirar((x) => x.chave === m.chave);
    this.acompanhar(a);
    this.contarOQueChegou(a, r.mensagens);
  }

  private marcar(
    a: AtendimentoNaTela,
    quais: (m: Saindo) => boolean,
    estado: 'enviando' | 'esperando',
  ): void {
    a.mudarASaida((l) => l.map((m) => (quais(m) ? { ...m, estado, falha: null } : m)));
  }

  private naoSaiu(a: AtendimentoNaTela, quais: (m: Saindo) => boolean, falha: string): void {
    a.mudarASaida((l) =>
      l.map((m) => (m.estado !== 'falhou' && quais(m) ? { ...m, estado: 'falhou', falha } : m)),
    );
  }

  private voltarEm(ms: number): void {
    clearTimeout(this.volta);
    this.volta = setTimeout(() => this.mandarTudo(), ms);
  }

  /** A linha ou a internet voltou, ou deu a hora: manda o que esperava. */
  private mandarTudo(): void {
    clearTimeout(this.volta);
    for (const a of this.todos())
      if (a.saindo().some((m) => m.estado !== 'falhou')) void this.mandar(a);
  }

  /** Você está escrevendo: conta para quem atende, no máximo uma vez a cada 3 s. */
  escrevendo(a: AtendimentoNaTela): void {
    const agora = Date.now();
    if (agora - this.digiteiEm < DIGITANDO_A_CADA || a.estado()?.situacao !== 'conversa') return;
    this.digiteiEm = agora;
    this.linha.dizer({ t: 'suporte-digitando' });
  }

  /** A pessoa viu até esta mensagem (a tela só chama com ela à vista e nada por cima). */
  leu(a: AtendimentoNaTela, ate: number): void {
    const e = a.estado();
    if (!e || !a.id() || ate <= Math.max(e.lidaPorMim, a.contouAte)) return;
    const faltam = a.mensagens().filter((m) => m.seq > ate && m.de === 'equipe').length;
    a.estado.set({ ...e, novas: Math.min(e.novas, faltam), lidaPorMim: ate });
    void this.contarQueLeu(a, ate);
  }

  private async contarQueLeu(a: AtendimentoNaTela, ate: number): Promise<void> {
    a.contouAte = ate;
    a.porContar = 0;
    const saiu = Date.now();
    try {
      const novo = await this.pedir<Estado>('PUT', `/atendimentos/${a.id()}/leitura`, {
        corpo: { ate },
      });
      a.receberEstado(novo, saiu);
      this.acompanhar(a);
      this.naLista(novo.id, { novas: novo.novas });
    } catch (e) {
      a.contouAte = 0;
      // A internet caiu bem na hora em que ela leu: quem atende fica sabendo quando voltar.
      if (passageira(e) || situacaoDe(e) === RAPIDO_DEMAIS) a.porContar = ate;
    }
  }

  /** As leituras que não tinham chegado ao servidor vão agora. */
  private contarLeituras(): void {
    for (const a of this.guardados.values())
      if (a.porContar) void this.contarQueLeu(a, a.porContar);
  }

  // ——— Terminar, continuar e avaliar ———

  /** A resposta ao "Resolveu?". */
  resolveu(a: AtendimentoNaTela, sim: boolean): Promise<Falha> {
    return this.agir(a, sim ? 'resolveu' : 'ainda-nao', 'resolveu', { sim });
  }

  encerrar(a: AtendimentoNaTela, resolveu: boolean | null): Promise<Falha> {
    return this.agir(a, 'encerrar', 'encerrar', { resolveu });
  }

  /** "Continuar a conversa": volta com tudo o que já foi dito, e o que não tinha saído sai agora. */
  async reabrir(a: AtendimentoNaTela): Promise<Falha> {
    void this.toques.soltarOSom();
    const falha = await this.agir(a, 'reabrir', 'reabrir');
    if (falha === null && a.saindo().length) this.tentarDeNovo(a);
    return falha;
  }

  private async agir(
    a: AtendimentoNaTela,
    nome: string,
    caminho: string,
    corpo: unknown = null,
  ): Promise<Falha> {
    if (a.fazendo()) return null;
    a.fazendo.set(nome);
    const saiu = Date.now();
    try {
      const r = await this.pedir<Conversa>('POST', `/atendimentos/${a.id()}/${caminho}`, {
        corpo,
        params: new HttpParams().set('depois', a.ultima),
      });
      a.receber(r, saiu);
      this.acompanhar(a);
      this.contarOQueChegou(a, r.mensagens);
      this.mudouALista();
      if (this.inicio()) void this.lerInicio();
      return null;
    } catch (e) {
      if (situacaoDe(e) === 409) void this.buscar(a);
      return falhaDe(e, 'Não deu para fazer isso agora. Confira a internet e tente de novo.');
    } finally {
      a.fazendo.set(null);
    }
  }

  /** A nota, o "resolveu?" e o comentário vão um de cada vez: o que não vai fica como estava. */
  async avaliar(
    a: AtendimentoNaTela,
    corpo: { nota?: number; resolveu?: Resolveu; comentario?: string },
  ): Promise<Falha> {
    const saiu = Date.now();
    try {
      const e = await this.pedir<Estado>('PUT', `/atendimentos/${a.id()}/avaliacao`, { corpo });
      a.receberEstado(e, saiu);
      this.acompanhar(a);
      this.naLista(e.id, { nota: e.avaliacao?.nota ?? null });
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para enviar agora. Confira a internet e tente de novo.');
    }
  }

  async mandarCopia(a: AtendimentoNaTela): Promise<Falha> {
    try {
      await this.pedir('POST', `/atendimentos/${a.id()}/copia`);
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para mandar a cópia agora. Tente de novo daqui a pouco.');
    }
  }

  // ——— O que foi escrito e ainda não saiu ———

  /** O texto que a pessoa deixou no campo. a nulo: o de começar. */
  rascunho(a: AtendimentoNaTela | null): string {
    return this.textoGuardado(chaveDoRascunho(a));
  }

  guardarRascunho(a: AtendimentoNaTela | null, texto: string): void {
    this.guardarTexto(chaveDoRascunho(a), texto);
  }

  /** O comentário da avaliação que ela começou a escrever e ainda não enviou. */
  comentarioGuardado(a: AtendimentoNaTela): string {
    return this.textoGuardado(`comentario:${a.id()}`);
  }

  guardarComentario(a: AtendimentoNaTela, texto: string): void {
    this.guardarTexto(`comentario:${a.id()}`, texto);
  }

  /**
   * O que a pessoa começou a escrever em outra tela espera por ela no campo do Suporte, embaixo do que já estava nele. Falso: não
   * havia o que levar.
   */
  levarTexto(texto: string): boolean {
    const novo = texto.trim();
    if (this.naConta === null || !novo) return false;
    const atual = this.atual();
    const a = atual?.aberto() ? atual : null;
    const escrito = this.rascunho(a).trim();
    if (!escrito.includes(novo)) this.guardarRascunho(a, juntos(escrito, novo));
    return true;
  }

  private textoGuardado(chave: string): string {
    return this.daAba<Rascunhos>(RASCUNHOS)?.textos[chave] ?? '';
  }

  private guardarTexto(chave: string, texto: string): void {
    if (this.naConta === null) return;
    const textos = { ...this.daAba<Rascunhos>(RASCUNHOS)?.textos };
    if (texto.trim()) textos[chave] = texto;
    else delete textos[chave];
    const tem = Object.keys(textos).length > 0;
    this.guardarNaAba<Rascunhos>(RASCUNHOS, tem ? { conta: this.naConta, textos } : null);
  }

  /** O que ainda não saiu fica guardado na aba: recarregar a página, ou entrar de novo, não perde nada. */
  private guardarOQueSai(): void {
    if (this.naConta === null) return;
    const itens = this.todos().flatMap((a) => {
      const textos = a.saindo().filter((m) => m.texto !== null);
      const saindo = textos.map(({ chave, texto, em, estado, falha }) => ({
        chave,
        texto,
        em,
        estado,
        falha,
      }));
      return saindo.length ? [{ id: a.id(), abertura: a.abertura, saindo }] : [];
    });
    this.guardarNaAba<OQueSaia>(SAINDO, itens.length ? { conta: this.naConta, itens } : null);
  }

  private trazerOQueSaia(): void {
    for (const { id, abertura, saindo } of this.daAba<OQueSaia>(SAINDO)?.itens ?? []) {
      const a = id ? this.atendimento(id) : (this.abrindo ??= this.novo());
      if (!id) {
        a.abertura ??= abertura;
        if (!this.atual()) this.atual.set(a);
      }
      const tem = new Set([...a.mensagens(), ...a.saindo()].map((m) => m.chave));
      const deVolta = saindo
        .filter((m) => !tem.has(m.chave))
        .map((m) => ({ ...m, imagem: null, estado: m.falha ? m.estado : 'esperando' }) as Saindo);
      a.saindo.update((l) => [...l, ...deVolta]);
    }
    this.mandarTudo();
  }

  /** O que esta aba guardou para a conta de agora (nulo: nada, ou era de outra). */
  private daAba<T extends NaAba>(onde: string): T | null {
    try {
      const r = JSON.parse(this.janela.sessionStorage.getItem(onde) ?? 'null') as T | null;
      return r && r.conta === this.naConta ? r : null;
    } catch {
      return null;
    }
  }

  private guardarNaAba<T extends NaAba>(onde: string, valor: T | null): void {
    try {
      if (valor) this.janela.sessionStorage.setItem(onde, JSON.stringify(valor));
      else this.janela.sessionStorage.removeItem(onde);
    } catch {
      // Sem armazenamento: o texto vale enquanto a página está aberta.
    }
  }
}

const mesmoDia = (x: number, y: number): boolean =>
  new Date(x).toDateString() === new Date(y).toDateString();

const deNovo = (m: Saindo): Saindo =>
  m.estado === 'falhou'
    ? { ...m, em: new Date().toISOString(), estado: 'enviando', falha: null }
    : m;

/** a nulo: o texto de começar. */
const chaveDoRascunho = (a: AtendimentoNaTela | null): string =>
  a ? String(a.id() || 'abrindo') : 'novo';

const juntos = (...textos: (string | null | undefined)[]): string =>
  textos.filter(Boolean).join('\n\n');

/** As linhas de antes e as que vêm depois delas, cada atendimento uma vez. */
function semRepetir(primeiros: readonly Resumo[], depois: readonly Resumo[]): Resumo[] {
  const tem = new Set(primeiros.map((x) => x.id));
  return [...primeiros, ...depois.filter((x) => !tem.has(x.id))];
}

/** O título e a frase do aviso do navegador (as mesmas do celular: AvisoDoSuporte.java). O texto de uma mensagem nunca vai nele. */
function avisoDe(contam: readonly Mensagem[], nome: string | null): [string, string] {
  const veio = (aviso: string) => contam.some((m) => m.aviso === aviso);
  const quem = nome ? `${nome}, do suporte` : 'Suporte';
  if (veio('entrou'))
    return [
      'Chegou a sua vez',
      nome ? `${quem}, entrou na sua conversa.` : 'A equipe entrou na sua conversa.',
    ];
  if (veio('trocou')) return [quem, 'Assumiu a sua conversa e já tem o histórico.'];
  const ultima = contam.at(-1)!;
  if (ultima.de === 'sistema') return [quem, `${mensagemDaqui(ultima).texto}.`];
  return [quem, ultima.tipo === 'imagem' ? 'Mandou uma imagem.' : 'Respondeu a sua mensagem.'];
}

const noSuporte = (url: string): boolean => /^\/portal-lider\/suporte(?:[/?#]|$)/.test(url);

/** "(2) Loja · Portal do Líder" vira "Loja". */
function nomeDaTela(titulo: string): string | null {
  const limpo = titulo.replace(/^\(\d+\+?\) /, '').replace(/ · Portal do Líder$/, '');
  return limpo && limpo !== 'Portal do Líder' ? limpo : null;
}
