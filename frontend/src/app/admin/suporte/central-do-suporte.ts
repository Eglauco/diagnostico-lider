import { computed, DOCUMENT, effect, inject, Service, signal, untracked } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';

import { LinhaAoVivo } from '../../compartilhado/linha-ao-vivo';
import { falhaDe, situacaoDe } from '../../portal/comunidade/falhas-da-comunidade';
import { SessaoPainel } from '../acesso/sessao';
import { emAndamento, primeiroNome, quantoTempo } from './contas-do-suporte';
import { ConversaAberta, ImagemEscolhida, MensagemSaindo } from './conversa-aberta';
import type {
  AgoraNaMesa,
  Ajustes,
  Assunto,
  Mesa,
  NaMesa,
  NaMinhaMesa,
  Pronta,
  SituacaoDeQuemAtende,
} from './dados-do-suporte';
import { AcaoNaConversa, API_DO_SUPORTE, ComoEncerrar, SuporteApi } from './suporte-api';
import { ToquesDoSuporte } from './toques-do-suporte';

/** O que a linha do painel avisa (EventosDoSuporte.java): só o que mudou, nunca o que foi escrito. */
type AvisoDaMesa =
  | { t: 'oi' }
  | { t: 'mesa' }
  | { t: 'mudou'; a: number; s: number; v: number }
  | { t: 'digitando'; a: number }
  | { t: 'tela'; a: number; aqui: boolean }
  | { t: 'passaram'; a: number; de: string }
  | { t: 'chamar' };

export const ROTA_DO_SUPORTE = '/administrador/suporte';

const SEGUNDO = 1_000;
/** De quanto em quanto tempo a mesa é lida: sem a linha, com a linha (só por garantia) e, para quem não atende, só o número. */
const SEM_LINHA = 8 * SEGUNDO;
const COM_LINHA = 60 * SEGUNDO;
const SO_O_NUMERO = 60 * SEGUNDO;
/** Sem a linha por este tempo, e sem conseguir ler a mesa, a tela avisa. */
const AVISAR_SEM_LINHA = 6 * SEGUNDO;
/** De quanto em quanto tempo a fila volta a tocar (o servidor manda "chamar" no mesmo ritmo; sem a linha, conta-se aqui). */
const ENTRE_TOQUES = 20 * SEGUNDO;
/** O líder parou de escrever sem mandar nada. */
const PAROU_DE_DIGITAR = 6 * SEGUNDO;
/** "Digitando" e "ativo" saem no máximo uma vez neste tempo. */
const ENTRE_DIGITANDO = 2_500;
const ENTRE_ATIVO = 60 * SEGUNDO;
/** Uma escolha de ontem não vale hoje. */
const ESCOLHA_VALE = 12 * 3_600 * SEGUNDO;
/** Quantas conversas esta aba guarda prontas para voltar. */
const GUARDADAS = 25;
const ESCOLHA = 'dl.suporte.escolha';
const RASCUNHOS = 'dl.suporte.rascunhos';

const SEM_INTERNET = 'Sem conexão. Confira a internet e tente de novo.';
const UMA_POR_VEZ = 'Espere a ação anterior terminar e tente de novo.';
const FICOU_PARA_TRAS =
  'Uma mensagem sua não foi enviada. Resolva isso antes: ela está no fim da conversa.';
/** O que muda a conversa para o líder: sai depois do que a pessoa acabou de escrever ("Pronto!" antes de "Deu certo?"). */
const DEPOIS_DAS_MENSAGENS: ReadonlySet<string> = new Set([
  'perguntar',
  'avisar',
  'devolver',
  'dizer',
  'transferir',
  'encerrar',
]);

/** O que apareceu enquanto a pessoa estava em outra página do painel. */
export interface RecadoDaCentral {
  titulo: string;
  detalhe: string;
  /** A conversa que ele abre (nula: a fila). */
  atendimento: number | null;
}

/** Por que a pessoa deixou de atender sem ter escolhido isso. */
export type SaiuSemQuerer = 'caiu' | 'parado';

/**
 * A central do Suporte no painel: a mesa (a fila, as minhas conversas, as do time), as conversas abertas, a linha em tempo real e
 * os avisos. Vive enquanto o painel está aberto, em qualquer página: quem está atendendo continua atendendo ao olhar o cadastro de um
 * líder. A linha só avisa que algo mudou; o que se lê e o que se grava vai sempre pela API. Sem ela, a mesa é lida de tempos em
 * tempos.
 */
@Service()
export class CentralDoSuporte {
  private readonly api = inject(SuporteApi);
  private readonly sessao = inject(SessaoPainel);
  private readonly router = inject(Router);
  private readonly titulo = inject(Title);
  private readonly documento = inject(DOCUMENT);
  private readonly janela = this.documento.defaultView!;
  private readonly linha = new LinhaAoVivo<AvisoDaMesa>(this.documento);
  readonly toques = inject(ToquesDoSuporte);

  /** O número do menu (nulo: ainda não chegou). */
  readonly agora = signal<AgoraNaMesa | null>(null);
  readonly mesa = signal<Mesa | null>(null);
  /** A mesa não abriu nem uma vez. */
  readonly naoAbriu = signal(false);
  /** A hora do servidor, segundo a segundo: o relógio deste computador pode estar errado. */
  readonly relogio = signal(Date.now());
  /** Sem a linha há alguns segundos: a tela avisa. */
  readonly semLinha = signal(false);
  readonly saiuSemQuerer = signal<SaiuSemQuerer | null>(null);
  readonly recado = signal<RecadoDaCentral | null>(null);
  /** Nulas: ainda não chegaram, ou não deu para ler ({@link semAsProntas}). */
  readonly prontas = signal<readonly Pronta[] | null>(null);
  readonly semAsProntas = signal(false);
  readonly assuntos = signal<readonly Assunto[]>([]);
  /** As conversas em que o líder está escrevendo agora. */
  readonly quemDigita = signal<ReadonlySet<number>>(new Set());
  /** O painel está à vista e com o foco: só assim uma mensagem conta como lida. */
  readonly emFoco = signal(false);
  /** Uma janela, uma imagem ou a ficha está por cima da conversa: o que chega agora não foi visto. */
  readonly coberta = signal(false);
  /** Quem atende está vendo a conversa: com o painel em foco e sem nada por cima dela. */
  readonly vendo = computed(() => this.emFoco() && !this.coberta());
  /** Mudando entre disponível, em pausa e fora. */
  readonly mudando = signal<SituacaoDeQuemAtende | null>(null);

  readonly situacao = computed<SituacaoDeQuemAtende>(
    () => this.mesa()?.eu?.situacao ?? this.agora()?.situacao ?? 'fora',
  );
  /** O que espera por mim: quem está na fila (se eu atendo) e o que escreveram nas minhas conversas. */
  readonly numero = computed(() => {
    const a = this.agora();
    return a ? a.fila + a.novas : 0;
  });

  private readonly telas = signal(0);
  private readonly olhando = signal(0);
  /** A linha e a leitura da mesa: com ela na tela, com alguém acompanhando ou com a pessoa atendendo, em qualquer página do painel. */
  private readonly precisaDaMesa = computed(
    () => this.telas() > 0 || this.olhando() > 0 || this.situacao() !== 'fora',
  );
  private readonly ligada = signal(false);
  private readonly conversas = new Map<number, ConversaAberta>();
  private readonly rascunhos = new Map<number, string>();
  /** A nota que está sendo escrita em cada atendimento. A chave é deste texto: mandar de novo não o grava duas vezes. */
  private readonly notas = new Map<number, { texto: string; chave: string }>();
  private readonly param = new Map<number, ReturnType<typeof setTimeout>>();
  private ligacoes = 0;
  private batida: ReturnType<typeof setInterval> | undefined;
  private navegacao: Subscription | undefined;
  private sumiuORecado: ReturnType<typeof setTimeout> | undefined;
  /** Quanto o relógio do servidor está na frente do deste computador (ms). */
  private diferenca = 0;
  private leuEm = 0;
  private naoLeu = false;
  private tocouAFilaEm = 0;
  /** De quando são as respostas prontas e os assuntos desta aba. */
  private ajustadoEm: string | null = null;
  /** As que o aviso "passaram" já anunciou. */
  private readonly passadas = new Set<number>();
  /** Saiu da conta pelo menu: nada do que escreveu fica neste computador. */
  private saindoDaConta = false;
  private lendo = false;
  private lerDeNovo = false;
  private pedidos = 0;
  private aplicado = 0;
  private semLinhaDesde = 0;
  private digiteiEm = 0;
  private ativoEm = 0;
  /** Mexeu no painel desde a última leitura da mesa: sem a linha, é a leitura que conta isso ao servidor. */
  private usou = false;
  private naTela: number | null = null;

  private readonly mexeu = () => {
    if (this.toques.somPreso() && this.situacao() !== 'fora') void this.toques.soltarOSom();
    this.estaNaMesa();
  };
  /** Rolar e mover o mouse também contam: quem lê uma conversa comprida continua na mesa. */
  private readonly passou = (e: Event) => {
    // Sem movimento, é o navegador avisando que a página mudou debaixo do mouse parado.
    if (e instanceof MouseEvent && e.type === 'pointermove' && !e.movementX && !e.movementY) return;
    this.estaNaMesa();
  };
  private readonly mudouOFoco = () =>
    this.emFoco.set(this.documento.visibilityState === 'visible' && this.documento.hasFocus());
  private readonly voltouAVista = () => {
    this.mudouOFoco();
    if (this.documento.visibilityState === 'visible') void this.lerMesa();
  };
  /** Com algo que ainda não foi (saindo, esperando "Tentar de novo", ou uma imagem no campo), o navegador pergunta antes de fechar. */
  private readonly antesDeFechar = (e: BeforeUnloadEvent) => {
    if ([...this.conversas.values()].some((c) => c.temOQueMandar())) e.preventDefault();
  };

  private estaNaMesa(): void {
    this.usou = true;
    const agora = Date.now();
    if (agora - this.ativoEm < ENTRE_ATIVO) return;
    this.ativoEm = agora;
    this.linha.dizer({ t: 'ativo' });
  }

  constructor() {
    effect(() => {
      const precisa = this.ligada() && this.precisaDaMesa();
      untracked(() => {
        if (!precisa) {
          this.linha.desligar();
          return;
        }
        this.linha.ligar({
          endereco: () => `${API_DO_SUPORTE}/tempo-real`,
          recebeu: (aviso) => this.recebeu(aviso),
          abriu: () => this.abriuALinha(),
          sessaoVale: () => this.sessaoVale(),
          comPressa: true,
        });
      });
    });
    effect(() => {
      this.numero();
      this.situacao();
      untracked(() => this.numerarOTitulo());
    });
  }

  // ——— Ligar e desligar ———

  /** Liga enquanto o painel está aberto; a função devolvida desliga. */
  ligar(): () => void {
    if (++this.ligacoes === 1) this.comecar();
    let desligou = false;
    return () => {
      if (desligou) return;
      desligou = true;
      if (--this.ligacoes === 0) this.parar();
    };
  }

  /** A mesa está na tela: a linha abre, mesmo para quem não atende. A função devolvida diz que saiu. */
  comMesaNaTela(): () => void {
    this.telas.update((n) => n + 1);
    this.recado.set(null);
    void this.lerMesa();
    this.comOsAssuntos();
    return () => this.telas.update((n) => Math.max(0, n - 1));
  }

  /** Os Ajustes seguem a mesa (o Suporte abriu, alguém mudou algo), mesmo para quem não atende. A função devolvida diz que saiu. */
  acompanhar(): () => void {
    this.olhando.update((n) => n + 1);
    void this.lerMesa();
    return () => this.olhando.update((n) => Math.max(0, n - 1));
  }

  private comecar(): void {
    this.ligada.set(true);
    this.saindoDaConta = false;
    this.lerRascunhos();
    this.semLinhaDesde = Date.now();
    this.batida = setInterval(() => this.bater(), SEGUNDO);
    this.navegacao = this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      // O roteador troca o título logo depois deste aviso.
      .subscribe(() => setTimeout(() => this.numerarOTitulo()));
    this.mudouOFoco();
    this.documento.addEventListener('visibilitychange', this.voltouAVista);
    this.janela.addEventListener('focus', this.mudouOFoco);
    this.janela.addEventListener('blur', this.mudouOFoco);
    this.documento.addEventListener('pointerdown', this.mexeu, { capture: true, passive: true });
    this.documento.addEventListener('keydown', this.mexeu, { capture: true, passive: true });
    this.documento.addEventListener('pointermove', this.passou, { capture: true, passive: true });
    this.documento.addEventListener('wheel', this.passou, { capture: true, passive: true });
    this.janela.addEventListener('beforeunload', this.antesDeFechar);
    void this.lerOComeco();
  }

  /**
   * Saiu do painel (ou da conta): nada do Suporte fica na memória da aba. Se a sessão acabou no meio de um envio, o texto volta a ser
   * rascunho: ao entrar de novo, ele está no campo.
   */
  private parar(): void {
    this.ligada.set(false);
    if (!this.saindoDaConta) this.devolverOsTextos();
    this.rascunhos.clear();
    this.notas.clear();
    clearInterval(this.batida);
    clearTimeout(this.sumiuORecado);
    this.navegacao?.unsubscribe();
    this.documento.removeEventListener('visibilitychange', this.voltouAVista);
    this.janela.removeEventListener('focus', this.mudouOFoco);
    this.janela.removeEventListener('blur', this.mudouOFoco);
    this.documento.removeEventListener('pointerdown', this.mexeu, { capture: true });
    this.documento.removeEventListener('keydown', this.mexeu, { capture: true });
    this.documento.removeEventListener('pointermove', this.passou, { capture: true });
    this.documento.removeEventListener('wheel', this.passou, { capture: true });
    this.janela.removeEventListener('beforeunload', this.antesDeFechar);
    this.agora.set(null);
    this.mesa.set(null);
    this.naoAbriu.set(false);
    this.recado.set(null);
    this.saiuSemQuerer.set(null);
    this.semLinha.set(false);
    this.prontas.set(null);
    this.semAsProntas.set(false);
    this.ajustadoEm = null;
    this.naoLeu = false;
    this.passadas.clear();
    this.quemDigita.set(new Set());
    this.conversas.clear();
    this.aplicado = ++this.pedidos;
    this.numerarOTitulo();
  }

  /** Vai sair da conta: quem espera uma resposta sua volta para a fila na hora. */
  async antesDeSair(): Promise<void> {
    this.saindoDaConta = true;
    if (this.situacao() !== 'fora') {
      await Promise.race([
        this.api.situar('fora').catch(() => undefined),
        new Promise((ok) => setTimeout(ok, 2 * SEGUNDO)),
      ]);
    }
    // Daqui em diante ninguém pergunta nada ao servidor: a sessão vai acabar.
    clearInterval(this.batida);
    this.ligada.set(false);
  }

  /** Saiu mesmo: os rascunhos e a escolha de atender somem deste computador. */
  saiuDaConta(): void {
    this.rascunhos.clear();
    this.notas.clear();
    this.guardarRascunhos();
    guardarNoAparelho(ESCOLHA, null);
  }

  /** Não deu para sair (sem internet, por exemplo): a central volta a ligar, com tudo o que estava escrito. */
  continuaNaConta(): void {
    this.saindoDaConta = false;
    if (!this.ligacoes || this.ligada()) return;
    this.ligada.set(true);
    clearInterval(this.batida);
    this.batida = setInterval(() => this.bater(), SEGUNDO);
    void this.lerOComeco();
  }

  // ——— O relógio ———

  private bater(): void {
    const agora = Date.now();
    this.relogio.set(agora + this.diferenca);
    const precisa = this.precisaDaMesa();
    if (!precisa || this.linha.aberta()) this.semLinhaDesde = agora;
    this.semLinha.set(precisa && this.naoLeu && agora - this.semLinhaDesde > AVISAR_SEM_LINHA);
    const passou = agora - this.leuEm;
    if (precisa) {
      if (passou >= (this.linha.aberta() ? COM_LINHA : SEM_LINHA)) void this.lerMesa();
    } else if (passou >= SO_O_NUMERO && this.documento.visibilityState === 'visible') {
      void this.lerOComeco();
    }
  }

  // ——— A mesa ———

  /** O número do menu. Quem atende lê a mesa inteira logo em seguida: os avisos precisam dela. */
  private async lerOComeco(): Promise<void> {
    this.leuEm = Date.now();
    try {
      const a = await this.api.agora();
      if (!this.ligada()) return;
      this.agora.set(a);
      if (a.situacao !== 'fora' || this.querAtender()) void this.lerMesa();
    } catch {
      // O menu fica sem o número; a próxima volta tenta de novo.
    }
  }

  /** Lê a mesa. Uma leitura por vez: se pedirem durante, ela é refeita ao terminar. */
  async lerMesa(): Promise<void> {
    if (!this.ligada()) return;
    if (this.lendo) {
      this.lerDeNovo = true;
      return;
    }
    this.lendo = true;
    this.leuEm = Date.now();
    const pedido = ++this.pedidos;
    const usou = this.usou;
    this.usou = false;
    try {
      const r = await this.api.mesa(usou);
      this.naoLeu = false;
      this.acertarORelogio(r.headers.get('Date'));
      if (r.body) this.receberMesa(r.body, pedido);
    } catch (e) {
      this.naoLeu = true;
      this.usou ||= usou;
      if (!this.mesa()) this.naoAbriu.set(true);
      if (situacaoDe(e) === 401) this.lerDeNovo = false;
    } finally {
      this.lendo = false;
      if (this.lerDeNovo) {
        this.lerDeNovo = false;
        void this.lerMesa();
      }
    }
  }

  private acertarORelogio(data: string | null): void {
    const servidor = data ? Date.parse(data) : NaN;
    if (!Number.isFinite(servidor)) return;
    // O cabeçalho só tem segundos: uma diferença pequena é do arredondamento e da viagem.
    const diferenca = servidor + SEGUNDO / 2 - Date.now();
    this.diferenca = Math.abs(diferenca) > 2 * SEGUNDO ? diferenca : 0;
  }

  /** Uma leitura mais antiga que chegou depois não vale. */
  private receberMesa(nova: Mesa, pedido: number): void {
    if (!this.ligada() || pedido < this.aplicado) return;
    this.aplicado = pedido;
    const antes = this.mesa();
    this.mesa.set(nova);
    this.naoAbriu.set(false);
    this.agora.set({
      atendo: nova.atendo,
      situacao: nova.eu?.situacao ?? 'fora',
      fila: nova.fila.length,
      novas: nova.minhas.reduce((soma, c) => soma + c.novas, 0),
    });
    this.conferirAEscolha(nova.eu?.situacao ?? 'fora');
    const abertas = [...nova.fila, ...nova.minhas, ...nova.doTime];
    for (const item of abertas) this.mudouNaLista(item);
    // A que está na tela saiu das listas: encerrou, e sem a linha ninguém avisou.
    const naTela = this.naTela === null ? undefined : this.conversas.get(this.naTela);
    if (
      naTela?.dados() &&
      naTela.dados()!.resumo.situacao !== 'encerrado' &&
      !abertas.some((i) => i.id === naTela.id)
    ) {
      this.ficouVelha(naTela);
    }
    if (antes) this.contarNovidades(antes, nova);
    this.tocarSemALinha(nova);
    if (this.prontas() !== null && nova.ajustadoEm !== this.ajustadoEm) void this.lerOsAjustes();
  }

  /** A lista já sabe de algo que a conversa guardada não sabe. */
  private mudouNaLista(item: NaMesa): void {
    const c = this.conversas.get(item.id);
    const d = c?.dados();
    if (!c || !d) return;
    if (item.versao > d.resumo.versao) this.ficouVelha(c, item.versao);
    else if (item.versao === d.resumo.versao) {
      // Estar na tela, a posição na fila e os rostos mudam sem o atendimento mudar.
      c.dados.set({ ...d, resumo: item });
    }
  }

  private contarNovidades(antes: Mesa, nova: Mesa): void {
    const eu = nova.eu;
    if (!eu || eu.situacao === 'fora') return;
    const conhecidas = new Map(antes.minhas.map((c) => [c.id, c.novas]));
    if (!this.linha.aberta()) {
      // Alguém passou uma conversa para mim. A que assumi aqui já está aberta nesta aba.
      const chegou = nova.minhas.find(
        (c) =>
          !conhecidas.has(c.id) && !this.passadas.has(c.id) && !this.conversas.get(c.id)?.minha(),
      );
      if (chegou) {
        this.toques.tocar('mensagem');
        const sobre = chegou.assunto ? ` · ${chegou.assunto}` : '';
        this.avisar('Uma conversa chegou para você', `${chegou.nome}${sobre}`, chegou.id);
      }
    }
    this.passadas.clear();
    const escreveram = nova.minhas.filter(
      (c) => c.escreveu === 'lider' && c.novas > (conhecidas.get(c.id) ?? c.novas),
    );
    for (const c of escreveram) {
      if (this.estaVendo(c.id)) continue;
      this.toques.tocar('mensagem');
      this.avisar(primeiroNome(c.nome) + ' escreveu', c.assunto ?? 'No Suporte', c.id);
    }
    if (eu.situacao !== 'disponivel') return;
    const naFila = new Set(antes.fila.map((c) => c.id));
    const chegaram = nova.fila.filter((c) => (!c.recado || c.voltou) && !naFila.has(c.id));
    if (chegaram.length) this.chamarParaAFila(nova);
  }

  private chamarParaAFila(m: Mesa): void {
    const primeiro = m.fila[0];
    if (!primeiro) return;
    this.tocouAFilaEm = Date.now();
    this.toques.tocar('fila');
    const espera = quantoTempo(this.relogio() - Date.parse(primeiro.naFilaDesde));
    const nome = primeiroNome(primeiro.nome);
    this.avisar(
      m.fila.length === 1 ? 'Alguém pediu ajuda' : `${m.fila.length} pessoas na fila`,
      `${nome}${primeiro.assunto ? ` · ${primeiro.assunto}` : ''} · esperando há ${espera}`,
      null,
    );
  }

  /** Sem a linha, ninguém manda "chamar": a leitura da mesa insiste no mesmo ritmo. */
  private tocarSemALinha(m: Mesa): void {
    if (this.linha.aberta() || Date.now() - this.tocouAFilaEm < ENTRE_TOQUES) return;
    if (m.fila.some((c) => !c.recado || c.voltou)) this.chamaram();
  }

  /** O aviso do navegador (com o painel fora da vista) ou o recado no canto da tela (em outra página do painel). */
  private avisar(titulo: string, detalhe: string, atendimento: number | null): void {
    if (!this.documento.hasFocus()) {
      this.toques.avisar(titulo, detalhe, atendimento === null ? 'fila' : `${atendimento}`, () =>
        this.irPara(atendimento),
      );
    }
    if (this.telas() > 0) return;
    // No Histórico, nos Números e nos Ajustes, a conta da fila já está à vista, na aba Atender.
    if (atendimento === null && this.router.url.startsWith(ROTA_DO_SUPORTE)) return;
    this.recado.set({ titulo, detalhe, atendimento });
    clearTimeout(this.sumiuORecado);
    this.sumiuORecado = setTimeout(() => this.recado.set(null), 12 * SEGUNDO);
  }

  irPara(atendimento: number | null): void {
    this.recado.set(null);
    void this.router.navigate([ROTA_DO_SUPORTE], {
      queryParams: atendimento ? { atendimento } : {},
    });
  }

  private numerarOTitulo(): void {
    const n = this.ligada() && this.situacao() !== 'fora' ? this.numero() : 0;
    const limpo = this.titulo.getTitle().replace(/^\(\d+\+?\) /, '');
    this.titulo.setTitle(n ? `(${n > 99 ? '99+' : n}) ${limpo}` : limpo);
  }

  // ——— Atender, pausar, sair ———

  /** Devolve a frase do que deu errado (nula: deu certo). Chame dentro do clique: libera o som e pede os avisos. */
  async situar(situacao: SituacaoDeQuemAtende): Promise<string | null> {
    if (this.mudando()) return null;
    const estavaFora = this.situacao() === 'fora';
    this.mudando.set(situacao);
    if (situacao === 'disponivel') {
      void this.toques.soltarOSom().then(() => {
        if (estavaFora) this.toques.tocar('pronto');
      });
      void this.toques.pedirAvisos();
    }
    try {
      const m = await this.api.situar(situacao);
      this.escolher(situacao);
      // O número é o de agora: uma leitura pedida antes desta resposta ainda pode trazer a situação antiga.
      this.receberMesa(m, ++this.pedidos);
      return null;
    } catch (e) {
      return falhaDe(e, SEM_INTERNET);
    } finally {
      this.mudando.set(null);
    }
  }

  /** O que a pessoa escolheu, neste navegador: serve para notar quando ela saiu sem querer. */
  private escolher(situacao: SituacaoDeQuemAtende): void {
    guardarNoAparelho(
      ESCOLHA,
      JSON.stringify({ quem: this.sessao.usuario()?.id, situacao, em: Date.now() }),
    );
    this.saiuSemQuerer.set(null);
  }

  private escolha(): SituacaoDeQuemAtende | null {
    try {
      const e = JSON.parse(localStorage.getItem(ESCOLHA) ?? 'null') as {
        quem: number;
        situacao: SituacaoDeQuemAtende;
        em: number;
      } | null;
      const vale = e && e.quem === this.sessao.usuario()?.id && Date.now() - e.em < ESCOLHA_VALE;
      return vale ? e.situacao : null;
    } catch {
      return null;
    }
  }

  private querAtender(): boolean {
    const e = this.escolha();
    return e === 'disponivel' || e === 'pausa';
  }

  private conferirAEscolha(situacao: SituacaoDeQuemAtende): void {
    const quis = this.escolha();
    if (situacao === 'fora' && (quis === 'disponivel' || quis === 'pausa')) {
      this.saiuSemQuerer.set('caiu');
    } else if (situacao === 'pausa' && quis === 'disponivel') {
      this.saiuSemQuerer.set('parado');
    } else {
      this.saiuSemQuerer.set(null);
      // Assumir ou responder também põe a pessoa para atender.
      if (situacao !== 'fora' && quis !== situacao) this.escolher(situacao);
    }
  }

  /** Ficou fora ou em pausa, e é isso mesmo. */
  deixarAssim(): void {
    this.escolher(this.situacao());
  }

  // ——— A linha ———

  private recebeu(aviso: AvisoDaMesa): void {
    switch (aviso.t) {
      case 'mesa':
        void this.lerMesa();
        break;
      case 'mudou': {
        const c = this.conversas.get(aviso.a);
        if (c && aviso.v > (c.dados()?.resumo.versao ?? 0)) this.ficouVelha(c, aviso.v);
        break;
      }
      case 'digitando':
        this.estaDigitando(aviso.a);
        break;
      case 'tela':
        this.mudouNaTela(aviso.a, aviso.aqui);
        break;
      case 'passaram':
        this.passadas.add(aviso.a);
        this.toques.tocar('mensagem');
        this.avisar(`${aviso.de} passou uma conversa para você`, 'O histórico vai junto.', aviso.a);
        void this.lerMesa();
        break;
      case 'chamar':
        this.chamaram();
        break;
      default:
    }
  }

  /** De 20 em 20 segundos, enquanto alguém espera: só insiste com quem ainda pode pegar mais uma conversa. */
  private chamaram(): void {
    const m = this.mesa();
    if (!m || m.eu?.situacao !== 'disponivel' || !m.fila.length) return;
    const { podeEncerrarEm, porPessoa } = m.prazos;
    if (emAndamento(m.minhas, podeEncerrarEm, this.relogio()) >= porPessoa) return;
    this.chamarParaAFila(m);
  }

  private abriuALinha(): void {
    void this.lerMesa();
    for (const c of this.conversas.values()) this.ficouVelha(c);
  }

  /** O 401 do painel já leva a pessoa para a tela de entrar (sessaoExpiradaInterceptor). */
  private async sessaoVale(): Promise<boolean> {
    try {
      await this.api.agora();
      return true;
    } catch (e) {
      return situacaoDe(e) !== 401;
    }
  }

  private estaDigitando(id: number): void {
    this.quemDigita.update((s) => (s.has(id) ? s : new Set(s).add(id)));
    clearTimeout(this.param.get(id));
    this.param.set(
      id,
      setTimeout(() => this.parouDeDigitar(id), PAROU_DE_DIGITAR),
    );
  }

  private parouDeDigitar(id: number): void {
    clearTimeout(this.param.get(id));
    this.param.delete(id);
    if (!this.quemDigita().has(id)) return;
    this.quemDigita.update((s) => new Set([...s].filter((x) => x !== id)));
  }

  private mudouNaTela(id: number, naTela: boolean): void {
    const trocar = (l: NaMesa[]) => l.map((i) => (i.id === id ? { ...i, naTela } : i));
    this.mesa.update((m) =>
      m ? { ...m, fila: trocar(m.fila), minhas: trocar(m.minhas), doTime: trocar(m.doTime) } : m,
    );
    if (!naTela) this.parouDeDigitar(id);
    this.conversas
      .get(id)
      ?.dados.update((d) => (d ? { ...d, resumo: { ...d.resumo, naTela } } : d));
  }

  // ——— As conversas ———

  /** Abre um atendimento: o que já estava nesta aba aparece na hora, e o que mudou chega em seguida. */
  abrir(id: number): ConversaAberta {
    let c = this.conversas.get(id);
    if (c) {
      this.conversas.delete(id);
      this.conversas.set(id, c);
    } else {
      c = new ConversaAberta(id);
      this.conversas.set(id, c);
      this.esquecerAsAntigas();
    }
    if (c.velha || !this.linha.aberta()) void this.buscar(c);
    return c;
  }

  /** A conversa que está na tela (nula: nenhuma). */
  mostrar(id: number | null): void {
    this.naTela = id;
  }

  private esquecerAsAntigas(): void {
    for (const [id, c] of this.conversas) {
      if (this.conversas.size <= GUARDADAS) return;
      if (id !== this.naTela && !c.temOQueMandar()) this.conversas.delete(id);
    }
  }

  private ficouVelha(c: ConversaAberta, versao = 0): void {
    c.velha = true;
    c.versao = Math.max(c.versao, versao);
    // As que não estão na tela esperam ser abertas de novo.
    if (c.id === this.naTela) void this.buscar(c);
  }

  async buscar(c: ConversaAberta): Promise<void> {
    if (c.buscando) {
      c.buscarDeNovo = true;
      return;
    }
    c.buscando = true;
    try {
      this.receber(c, await this.api.um(c.id, c.ultima));
      c.falha.set(null);
    } catch (e) {
      c.velha = true;
      if (!c.dados()) {
        c.falha.set(falhaDe(e, 'Não deu para abrir este atendimento. Confira a internet.'));
      }
    } finally {
      c.buscando = false;
      if (c.buscarDeNovo) {
        c.buscarDeNovo = false;
        void this.buscar(c);
      }
    }
  }

  private receber(c: ConversaAberta, r: NaMinhaMesa): void {
    c.receber(r);
    // O que ele estava escrevendo chegou.
    if (r.mensagens.some((m) => m.de === 'lider')) this.parouDeDigitar(c.id);
  }

  /** Na tela, com o painel em foco e sem nada por cima: com uma janela aberta, o que chega ainda não foi visto. */
  private estaVendo(id: number): boolean {
    return this.naTela === id && !this.coberta() && this.documento.hasFocus();
  }

  /** Até esta, tudo passou pela tela de quem atende, com o painel em foco: o líder vê "Lida". */
  leu(c: ConversaAberta, ate: number): void {
    const antes = c.lidaAte;
    const novas = c.doLiderDepoisDe(antes);
    if (!c.minha() || !novas.some((m) => m.seq <= ate)) return;
    c.lidaAte = ate;
    const faltam = novas.filter((m) => m.seq > ate).length;
    this.mesa.update((m) =>
      m ? { ...m, minhas: m.minhas.map((i) => (i.id === c.id ? { ...i, novas: faltam } : i)) } : m,
    );
    this.api.ler(c.id, ate).catch(() => (c.lidaAte = antes));
  }

  // ——— Escrever ———

  escrever(c: ConversaAberta, texto: string): void {
    this.mandar(c, { texto, imagem: null });
  }

  /** Manda a imagem que está pronta no campo. */
  mandarImagem(c: ConversaAberta, imagem: ImagemEscolhida): void {
    c.imagem.set(null);
    this.mandar(c, { texto: null, imagem });
  }

  private mandar(c: ConversaAberta, m: Pick<MensagemSaindo, 'texto' | 'imagem'>): void {
    c.saindo.update((l) => [
      ...l,
      {
        ...m,
        chave: crypto.randomUUID(),
        lidaAte: c.ultima,
        em: new Date(this.relogio()).toISOString(),
        estado: 'enviando',
        falha: null,
      },
    ]);
    void this.despachar(c);
  }

  /** Manda de novo tudo o que ficou para trás, na ordem em que foi escrito. */
  tentarDeNovo(c: ConversaAberta): void {
    c.saindo.update((l) => l.map((m) => ({ ...m, estado: 'enviando' as const, falha: null })));
    void this.despachar(c);
  }

  descartar(c: ConversaAberta, chave: string): void {
    const m = c.saindo().find((x) => x.chave === chave);
    if (m?.imagem) URL.revokeObjectURL(m.imagem.previa);
    c.saindo.update((l) => l.filter((x) => x.chave !== chave));
  }

  /** Uma por vez, na ordem. A internet que piscou tem três tentativas; o que o servidor recusou para e espera a pessoa. */
  private async despachar(c: ConversaAberta): Promise<void> {
    if (c.mandando) return;
    c.mandando = true;
    try {
      for (;;) {
        const m = c.saindo().find((x) => x.estado === 'enviando');
        if (!m) return;
        const falha = await this.mandarUma(c, m);
        if (falha === null) {
          this.descartar(c, m.chave);
          continue;
        }
        c.saindo.update((l) => l.map((x) => ({ ...x, estado: 'falhou' as const, falha })));
        void this.buscar(c);
        return;
      }
    } finally {
      c.mandando = false;
    }
  }

  /** Nula: foi. Vazia: a internet. Senão, o que o servidor explicou. */
  private async mandarUma(c: ConversaAberta, m: MensagemSaindo): Promise<string | null> {
    for (let vez = 0; ; vez++) {
      try {
        const { chave, lidaAte, texto, imagem } = m;
        const r = imagem
          ? await this.api.imagem(c.id, { chave, lidaAte, arquivo: imagem.arquivo }, c.ultima)
          : await this.api.escrever(c.id, { chave, lidaAte, texto: texto ?? '' }, c.ultima);
        this.receber(c, r);
        return null;
      } catch (e) {
        const situacao = situacaoDe(e);
        const passa = situacao === 0 || situacao >= 502;
        if (!passa) return falhaDe(e, '');
        if (vez === 2) return '';
        await new Promise((ok) => setTimeout(ok, (vez + 1) * 1_500));
      }
    }
  }

  /** O líder vê "Ana está digitando". */
  digitando(c: ConversaAberta): void {
    if (!c.minha() || Date.now() - this.digiteiEm < ENTRE_DIGITANDO) return;
    this.digiteiEm = Date.now();
    this.linha.dizer({ t: 'digitando', a: c.id });
  }

  rascunho(id: number): string {
    return this.rascunhos.get(id) ?? '';
  }

  guardarRascunho(id: number, texto: string): void {
    if (texto.trim()) this.rascunhos.set(id, texto);
    else this.rascunhos.delete(id);
    this.guardarRascunhos();
  }

  // A nota interna tem o rascunho dela: trocar de conversa, ou fechar a ficha, não a perde.

  nota(id: number): string {
    return this.notas.get(id)?.texto ?? '';
  }

  guardarNota(id: number, texto: string): void {
    if (texto.trim()) this.notas.set(id, { texto, chave: crypto.randomUUID() });
    else this.notas.delete(id);
    this.guardarRascunhos();
  }

  /** Uma que não foi volta para o campo, para a pessoa mudar o que quiser. */
  devolverAoCampo(c: ConversaAberta, m: MensagemSaindo): void {
    if (m.texto) this.guardarRascunho(c.id, juntar(m.texto, this.rascunho(c.id)));
    this.descartar(c, m.chave);
  }

  /** O que ainda não chegou ao servidor volta para o campo, na ordem em que foi escrito. */
  private devolverOsTextos(): void {
    for (const c of this.conversas.values()) {
      const textos = c.saindo().flatMap((m) => (m.texto ? [m.texto] : []));
      if (textos.length) this.guardarRascunho(c.id, juntar(...textos, this.rascunho(c.id)));
    }
  }

  /** Os da mesma pessoa: numa aba em que outra entrou, os textos de antes somem. */
  private lerRascunhos(): void {
    try {
      const g = JSON.parse(sessionStorage.getItem(RASCUNHOS) ?? 'null') as Guardados | null;
      if (!g) return;
      if (g.quem !== this.sessao.usuario()?.id) {
        sessionStorage.removeItem(RASCUNHOS);
        return;
      }
      for (const [id, texto] of g.mensagens) this.rascunhos.set(id, texto);
      for (const [id, texto] of g.notas) {
        this.notas.set(id, { texto, chave: crypto.randomUUID() });
      }
    } catch {
      // Sem armazenamento: os rascunhos valem até recarregar.
    }
  }

  /** Só nesta aba: some ao fechar. */
  private guardarRascunhos(): void {
    try {
      const quem = this.sessao.usuario()?.id;
      if (quem !== undefined && (this.rascunhos.size || this.notas.size)) {
        const guardados: Guardados = {
          quem,
          mensagens: [...this.rascunhos],
          notas: [...this.notas].map(([id, n]) => [id, n.texto]),
        };
        sessionStorage.setItem(RASCUNHOS, JSON.stringify(guardados));
      } else sessionStorage.removeItem(RASCUNHOS);
    } catch {
      // Idem.
    }
  }

  // ——— As ações ———

  /** Quem assume em seguida: devolve a conversa (nula: não há mais ninguém) ou a frase do que deu errado. */
  async proximo(): Promise<{ id: number | null; falha: string | null }> {
    try {
      const r = await this.api.proximo();
      void this.lerMesa();
      if (!r) return { id: null, falha: null };
      const c = this.abrirCom(r);
      return { id: c.id, falha: null };
    } catch (e) {
      return { id: null, falha: falhaDe(e, SEM_INTERNET) };
    }
  }

  private abrirCom(r: NaMinhaMesa): ConversaAberta {
    let c = this.conversas.get(r.resumo.id);
    if (!c) {
      c = new ConversaAberta(r.resumo.id);
      this.conversas.set(c.id, c);
      this.esquecerAsAntigas();
    }
    c.receber(r);
    return c;
  }

  assumir(c: ConversaAberta, tomar = false): Promise<string | null> {
    return this.fazer(c, 'assumir', () => this.api.assumir(c.id, tomar, c.ultima));
  }

  agir(c: ConversaAberta, acao: AcaoNaConversa): Promise<string | null> {
    return this.fazer(c, acao, () => this.api.agir(c.id, acao, c.ultima));
  }

  transferir(c: ConversaAberta, para: number, nota: string): Promise<string | null> {
    return this.fazer(c, 'transferir', () => this.api.transferir(c.id, para, nota, c.ultima));
  }

  encerrar(
    c: ConversaAberta,
    como: ComoEncerrar,
    texto: string,
    chave: string,
    /** A última mensagem que a pessoa viu: se o líder escreveu depois, o servidor não encerra. */
    lidaAte: number,
  ): Promise<string | null> {
    return this.fazer(c, 'encerrar', () =>
      this.api.encerrar(c.id, { como, texto, chave, lidaAte }, c.ultima),
    );
  }

  /** Manda uma mensagem e espera o servidor: para o que só pode acontecer depois dela. */
  dizer(c: ConversaAberta, texto: string, chave: string): Promise<string | null> {
    const lidaAte = c.ultima;
    return this.fazer(c, 'dizer', () =>
      this.api.escrever(c.id, { chave, texto, lidaAte }, c.ultima),
    );
  }

  /** Grava uma nota. A mesma chave em toda tentativa: repetir não grava duas vezes. */
  anotar(c: ConversaAberta, texto: string, chave: string): Promise<string | null> {
    return this.fazer(c, 'anotar', () => this.api.anotar(c.id, texto, chave, c.ultima));
  }

  /** Grava a nota que está escrita na ficha (veja {@link guardarNota}). */
  async anotarORascunho(c: ConversaAberta): Promise<string | null> {
    const nota = this.notas.get(c.id);
    if (!nota) return null;
    const falha = await this.anotar(c, nota.texto, nota.chave);
    // Quem continuou escrevendo enquanto gravava não perde o que escreveu.
    if (falha === null && this.notas.get(c.id) === nota) this.guardarNota(c.id, '');
    return falha;
  }

  mudarAssunto(c: ConversaAberta, assunto: number): Promise<string | null> {
    return this.fazer(c, 'assunto', () => this.api.assunto(c.id, assunto, c.ultima));
  }

  /** "Já olhei": a avaliação sai de Pede atenção. */
  jaOlhei(c: ConversaAberta): Promise<string | null> {
    return this.fazer(c, 'vista', () => this.api.vista(c.id, c.ultima));
  }

  /** Uma ação por vez em cada conversa. Devolve a frase do que deu errado (nula: deu certo). */
  private async fazer(
    c: ConversaAberta,
    nome: string,
    pedir: () => Promise<NaMinhaMesa>,
  ): Promise<string | null> {
    if (c.fazendo()) return UMA_POR_VEZ;
    c.fazendo.set(nome);
    try {
      if (DEPOIS_DAS_MENSAGENS.has(nome)) {
        while (c.mandando) await new Promise((ok) => setTimeout(ok, 100));
        if (c.saindo().length) return FICOU_PARA_TRAS;
      }
      this.receber(c, await pedir());
      void this.lerMesa();
      return null;
    } catch (e) {
      // Um 409 é de quem perdeu a corrida: a tela precisa mostrar como a conversa ficou.
      if (situacaoDe(e) === 409) {
        void this.buscar(c);
        void this.lerMesa();
      }
      return falhaDe(e, SEM_INTERNET);
    } finally {
      c.fazendo.set(null);
    }
  }

  // ——— As respostas prontas e os assuntos ———

  /** Quem precisa dos assuntos ou das respostas prontas chama ao abrir: a leitura é uma só. */
  comOsAssuntos(): void {
    if (this.prontas() === null) void this.lerOsAjustes();
  }

  private async lerOsAjustes(): Promise<void> {
    try {
      const a = await this.api.ajustes();
      if (this.ligada()) this.trocarOsAjustes(a);
    } catch {
      // Com as de antes na mão, elas servem; sem nenhuma, o "/" diz que não abriu.
      this.semAsProntas.set(this.prontas() === null);
    }
  }

  private trocarOsAjustes(a: Ajustes): void {
    this.semAsProntas.set(false);
    this.ajustadoEm = a.alteradoEm;
    this.prontas.set(a.prontas);
    this.assuntos.set(a.assuntos);
  }

  usouAPronta(id: number): void {
    this.api.usouAPronta(id).catch(() => undefined);
  }

  /** Os ajustes mudaram nesta aba: a mesa e as respostas prontas acompanham. */
  mudaramOsAjustes(a: Ajustes): void {
    this.trocarOsAjustes(a);
    void this.lerMesa();
  }
}

/** Os rascunhos no navegador, com o dono. */
interface Guardados {
  quem: number;
  mensagens: [number, string][];
  notas: [number, string][];
}

/** Um embaixo do outro, com uma linha em branco no meio; os vazios não contam. */
export function juntar(...textos: string[]): string {
  return textos.filter((t) => t.trim()).join('\n\n');
}

function guardarNoAparelho(chave: string, valor: string | null): void {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch {
    // Sem armazenamento: a tela só não nota que a pessoa caiu.
  }
}
