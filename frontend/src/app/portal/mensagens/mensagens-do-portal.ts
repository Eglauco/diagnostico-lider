import { DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { computed, effect, inject, Service, signal, untracked } from '@angular/core';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';

import { falhaDe, situacaoDe } from '../comunidade/falhas-da-comunidade';
import type { MotivoDaDenuncia } from '../comunidade/motivos-da-denuncia';
import { ContaPortal } from '../conta/conta-portal';
import { LinhaDoPortal } from '../linha-do-portal';
import { NumeroNoTitulo } from '../numero-no-titulo';
import { PorTerminar } from './por-terminar';
import {
  chaveNova,
  DIGITANDO_A_CADA,
  DIGITANDO_NA_TELA,
  fusoDoAparelho,
  pedeOCartaoHoje,
} from './regras-das-mensagens';
import type {
  Achada,
  Ajustes,
  AvisoDaLinha,
  Combinado,
  Contador,
  Conversa,
  Escrever,
  Gravada,
  Hoje,
  Inicio,
  Item,
  Mensagem,
  Mudancas,
  NaTela,
  ParaQuem,
  RespostaDoCombinado,
  ResultadoDaBusca,
  SituacaoComAlguem,
  Trecho,
} from './tipos-das-mensagens';

export const API_DAS_MENSAGENS = '/api/portal/mensagens';
const API = API_DAS_MENSAGENS;
/** O bloqueio é um só, o da comunidade (escrito aqui para o cabeçalho não carregar a comunidade inteira). */
const API_DO_BLOQUEIO = '/api/portal/comunidade/lideres';
const enc = encodeURIComponent;

/** Sem a linha, de quanto em quanto tempo cada coisa é consultada, com a página à vista (ms). */
const PASSO = 4_000;
const LISTA_A_CADA = 30_000;
const CONTADOR_A_CADA = 60_000;
const HORA_A_CADA = 30_000;
/** Quem não tem mensagens (a equipe do painel, ou a chave geral desligada) confere só de vez em quando (ms). */
const CONFERE_SE_ABRIU = 5 * 60_000;
/** De quanto em quanto tempo ver se quem não estava recebendo voltou a receber, com a conversa na tela. */
const CONFERE_SE_VOLTOU = 45_000;
/** Trocar de página do portal desliga e liga o serviço: ele espera um pouco antes de parar (ms). */
const FOLGA_AO_SAIR = 3_000;
/** Uma mensagem que não sai tenta de novo sozinha duas vezes antes de avisar (ms). */
const NOVAS_TENTATIVAS = [2_000, 5_000];
/** Muitas de uma vez (20 em 30 s): elas esperam a vez, sem susto (ms). */
const RAPIDO_DEMAIS = 429;
/** Quantas aulas a coluna "Sobre a pessoa" guarda. */
const AULAS_DE_VOCES = 6;
const ESPERAS_DA_VEZ = [6_000, 10_000, 15_000];
/** Quantas vêm junto, antes da mensagem procurada: ela aparece no meio da conversa, e não no começo do que chegou. */
const COM_AS_DE_ANTES = 25;
/** Um pedido sem resposta neste tempo acabou: numa internet que não responde, nada fica "Enviando" para sempre (ms). */
const DEMORA = 20_000;
/** Quanto esperar depois da última letra para guardar o rascunho no servidor (ms). */
const ESPERA_DO_RASCUNHO = 1_200;
/** A mesma leitura não vai duas vezes ao servidor dentro deste tempo (ms). */
const MESMA_LEITURA = 10_000;
/** Quanto tempo o recado (com o "Desfazer") fica na tela (ms). */
const TEMPO_DO_RECADO = 7_000;
/** Entre as abas abertas do portal: ler numa apaga o número nas outras. */
const CANAL = 'portal-lider-mensagens';
const PEDIDO_NO_APARELHO = 'portal-lider-pedido:';
/** As mensagens que ainda não chegaram ao servidor ficam nesta aba: recarregar a página não perde nenhuma. */
const SAINDO_NO_APARELHO = 'portal-lider-mensagens-saindo';
/** De que conta é o que esta aba guarda: a sessão pode voltar com outra pessoa. */
const DONO_NA_ABA = 'portal-lider-mensagens-de';
/** Passado esse tempo, uma mensagem que ficou para trás não sai mais sozinha: a pessoa decide (ms). */
const AINDA_SAI_SOZINHA = 5 * 60_000;
const TEM_MENSAGENS = 'portal-lider-tem-mensagens';
const JA_PERGUNTEI = 'portal-lider-mensagens-ja-perguntei';

/** O que uma ação devolve: nulo quando deu certo, ou o que deu errado (para mostrar na tela). */
export type Falha = string | null;

/** Como terminou a leitura de uma conversa. */
export type LeituraDaConversa = 'ok' | 'sumiu' | { erro: string };

/** Uma conversa na tela: o que veio do servidor e as mensagens que ainda estão saindo deste aparelho. */
export interface ConversaNaTela extends Conversa {
  saindo: NaTela[];
}

/** Um recado curto no pé da tela, com o que dá para fazer a partir dele ("Desfazer", "Ver"). */
export interface Recado {
  texto: string;
  acao: { nome: string; fazer: () => void } | null;
}

/** Uma mensagem que estava saindo, com quem escreveu (o código do perfil) e a conversa dela. */
interface Saindo {
  de: string;
  codigo: string;
  m: NaTela;
  corpo: Escrever;
}

/** O que uma aba conta às outras. Cada uma diz de que conta é: outra pessoa pode ter entrado neste navegador. */
type EntreAbas = { conta: string | null } & (
  { tipo: 'lida'; codigo: string; ate: number; contador: Contador } | { tipo: 'mudou' }
);

const SEM_NADA: Contador = { conversas: 0, pedidos: 0, total: 0, disponivel: false };

const dormir = (ms: number) => new Promise<void>((fim) => setTimeout(fim, ms));

/** Falhas de quem está sem internet ou de um servidor reiniciando: vale tentar de novo sozinho. */
function passageira(erro: unknown): boolean {
  if (erro instanceof TimeoutError) return true;
  return erro instanceof HttpErrorResponse && [0, 502, 503, 504].includes(erro.status);
}

/** Não chegou, mas nada na mensagem está errado: quando a internet, a sessão ou a chave geral voltar, ela sai. */
const aindaSai = (erro: unknown) => passageira(erro) || [401, 403, 412].includes(situacaoDe(erro));

/** O servidor recusou porque não dá mais para escrever nesta conversa. */
function temImpedimento(erro: unknown): boolean {
  return (
    erro instanceof HttpErrorResponse &&
    !!(erro.error as { impedimento?: unknown } | null)?.impedimento
  );
}

/** As fixadas em cima; depois, a de movimento mais novo. */
function naOrdem(a: Item, b: Item): number {
  return Number(b.fixada) - Number(a.fixada) || b.em.localeCompare(a.em);
}

function comCombinado(m: Mensagem, c: Combinado): Mensagem {
  return m.combinado?.id === c.id ? { ...m, combinado: c } : m;
}

/** O combinado novo no lugar do antigo, com os abertos antes e o dia mais perto primeiro. */
function combinadosCom(lista: Combinado[], c: Combinado): Combinado[] {
  const aberto = (x: Combinado) => (x.situacao === 'aberto' ? 0 : 1);
  return [...lista.filter((x) => x.id !== c.id), c].sort(
    (a, b) =>
      aberto(a) - aberto(b) ||
      (aberto(a) === 0
        ? a.dia.localeCompare(b.dia)
        : (b.respondidoEm ?? '').localeCompare(a.respondidoEm ?? '')),
  );
}

const mesmaAula = (a: Trecho, b: Trecho) => a.conteudo === b.conteudo && a.aula === b.aula;

/** A aula que uma mensagem leva (nula: não leva, ou a mensagem foi apagada). */
const aulaDe = (m: Mensagem | undefined): Trecho | null =>
  (!m?.apagada && (m?.trecho ?? m?.olhares?.trecho)) || null;

/** As aulas de vocês com a da mensagem que chegou, em primeiro, ou sem a da que acabou de ser apagada. */
function aulasCom(
  c: ConversaNaTela,
  m: Mensagem,
  antes: Mensagem | undefined,
  nova: boolean,
): Trecho[] {
  const chegou = nova ? aulaDe(m) : null;
  if (chegou?.aula)
    return [chegou, ...c.aulas.filter((a) => !mesmaAula(a, chegou))].slice(0, AULAS_DE_VOCES);
  const saiu = m.apagada ? aulaDe(antes) : null;
  if (!saiu) return c.aulas;
  const emOutra = c.mensagens.some((x) => {
    const aula = x.seq === m.seq ? null : aulaDe(x);
    return !!aula && mesmaAula(aula, saiu);
  });
  return emOutra ? c.aulas : c.aulas.filter((a) => !mesmaAula(a, saiu));
}

/** A conversa com uma mensagem nova ou mudada: ela, os cartões do mesmo combinado e as respostas que a citam. */
function comMensagem(c: ConversaNaTela, m: Mensagem): ConversaNaTela {
  const antiga = c.mensagens.length > 0 && c.temAntes && m.seq < c.mensagens[0].seq;
  const antes = c.mensagens.find((x) => x.seq === m.seq);
  const nova = !antiga && !antes;
  let mensagens = c.mensagens.map((x) => {
    if (x.seq === m.seq) return m;
    let y = m.combinado ? comCombinado(x, m.combinado) : x;
    if (y.responde?.seq === m.seq && y.responde.apagada !== m.apagada)
      y = { ...y, responde: { ...y.responde, apagada: m.apagada } };
    return y;
  });
  if (nova) mensagens = [...mensagens, m].sort((a, b) => a.seq - b.seq);
  let combinados = c.combinados;
  // O cartão apagado leva o combinado dele.
  if (m.apagada) combinados = combinados.filter((k) => k.seq !== m.seq);
  else if (m.combinado) combinados = combinadosCom(combinados, m.combinado);
  return {
    ...c,
    mensagens,
    saindo: c.saindo.filter((x) => x.chave !== m.chave),
    combinados,
    aulas: aulasCom(c, m, antes, nova),
  };
}

/**
 * As Mensagens do Portal do Líder (/api/portal/mensagens): o número do ícone, a lista, as conversas abertas e a linha em
 * tempo real. O cabeçalho (e o player) liga o serviço enquanto o portal está aberto. Tudo o que a pessoa faz aparece na
 * hora: a mensagem entra na tela antes de chegar ao servidor (com a chave dela, que não deixa repetir) e as escolhas
 * voltam atrás se o servidor recusar. A linha só avisa: cada conversa tem uma versão, e o que se perdeu no caminho é
 * buscado por ela. Sem a linha, o serviço consulta de tempos em tempos. Uma leitura que demorou nunca apaga o que chegou
 * depois que ela saiu: vale a versão maior (a linha da lista e a conversa) ou o aviso mais novo (o número).
 */
@Service()
export class MensagensDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly linha = inject(LinhaDoPortal);
  private readonly porTerminar = inject(PorTerminar);
  private readonly titulo = inject(NumeroNoTitulo);
  private readonly documento = inject(DOCUMENT);
  private readonly janela = this.documento.defaultView!;

  // ——— O que o portal todo usa ———

  readonly contador = signal<Contador>(SEM_NADA);
  /** Falso: ninguém vê o ícone nem as entradas (a chave geral, ou a equipe do painel). */
  readonly disponivel = computed(() => this.contador().disponivel);
  /** O número já chegou do servidor ao menos uma vez. */
  readonly conferido = signal(false);
  /** O ícone do cabeçalho: antes de o servidor responder, vale o da última visita (a linha do menu não anda). */
  readonly noCabecalho = computed(() =>
    this.conferido() ? this.disponivel() : !!this.conta.pessoa() && this.tinha,
  );
  private readonly tinha = this.lerDoAparelho(TEM_MENSAGENS) === '1';
  /** Um recado curto no pé da tela, até a próxima ação ou alguns segundos. */
  readonly recado = signal<Recado | null>(null);
  /** O que o leitor de tela ouve sem sair de onde está. */
  readonly anuncio = signal('');
  /** A hora de agora, de meio em meio minuto: "agora" vira "10:42" e "hoje" vira "ontem" sem recarregar. */
  readonly agora = signal(Date.now());

  // ——— A lista ———

  readonly eu = signal<Inicio['eu'] | null>(null);
  readonly ajustes = signal<Ajustes | null>(null);
  readonly carregada = signal(false);
  readonly erro = signal<string | null>(null);
  private readonly itens = signal<ReadonlyMap<string, Item>>(new Map());
  private readonly hojeDoServidor = signal<Hoje[]>([]);
  /** Dá para começar uma conversa nova: ligadas e sem pausa. */
  readonly podeComecar = computed(() => {
    const a = this.ajustes();
    return !!a?.ligadas && !a.suspensaAte;
  });

  /** Os combinados de colegas sobre os quais você já foi perguntar: o cartão não insiste. */
  private readonly perguntados = signal<readonly string[]>(
    (this.lerDoAparelho(JA_PERGUNTEI) ?? '').split(',').filter(Boolean),
  );
  /**
   * Os combinados que chegaram ao dia (a lista mostra o primeiro): os que o servidor mandou e, nas conversas que já
   * passaram pela tela, os de agora. Os seus vêm antes.
   */
  readonly hoje = computed((): Hoje[] => {
    if (!this.ajustes()?.ligadas) return [];
    const [abertas, agora, vistos] = [this.abertas(), this.agora(), this.perguntados()];
    const doServidor = this.hojeDoServidor().filter(
      (h) => !abertas.has(h.codigo) && pedeOCartaoHoje(h.combinado, agora),
    );
    const daqui = [...abertas.values()].flatMap((c) =>
      c.combinados
        // De quem não está recebendo, nada a perguntar: o servidor também não manda o cartão.
        .filter((k) => (k.meu || c.recebe) && pedeOCartaoHoje(k, agora))
        .map((combinado) => ({ codigo: c.codigo, pessoa: c.pessoa, nome: c.nome, combinado })),
    );
    return [...daqui, ...doServidor]
      .filter((h) => h.combinado.meu || !vistos.includes(h.combinado.id))
      .sort(
        (a, b) =>
          Number(b.combinado.meu) - Number(a.combinado.meu) ||
          a.combinado.dia.localeCompare(b.combinado.dia),
      );
  });

  /** As conversas (os pedidos recebidos ficam à parte), com as fixadas em cima. */
  readonly conversas = computed(() =>
    [...this.itens().values()].filter((i) => i.situacao !== 'pedido-recebido').sort(naOrdem),
  );
  /** Quem quer falar com você, o mais novo primeiro. */
  readonly pedidos = computed(() =>
    [...this.itens().values()]
      .filter((i) => i.situacao === 'pedido-recebido')
      .sort((a, b) => b.em.localeCompare(a.em)),
  );
  /** Quem você acabou de bloquear ou desbloquear (a comunidade lê de novo o que tinha dessa pessoa). */
  readonly bloqueio = signal<{ codigo: string } | null>(null);
  /** Quem está escrevendo para você agora. */
  readonly digitando = signal<ReadonlySet<string>>(new Set());

  // ——— As conversas que já passaram pela tela ———

  private readonly abertas = signal<ReadonlyMap<string, ConversaNaTela>>(new Map());
  /** A conversa que está na tela agora (as páginas avisam). */
  readonly naTela = signal<string | null>(null);
  /** A aba está à vista e em foco: só assim uma mensagem na tela conta como lida. */
  readonly emFoco = signal(false);

  private ligados = 0;
  private funcionando = false;
  private parada: ReturnType<typeof setTimeout> | undefined;
  private relogio: ReturnType<typeof setInterval> | undefined;
  private canal: BroadcastChannel | null = null;
  /** Para de escutar a linha do portal (nula: não está escutando). */
  private sairDaLinha: (() => void) | null = null;
  private pedidoDoInicio: Promise<void> | null = null;
  private proximoInicio: Promise<void> | null = null;
  private inicioEm = 0;
  private contadorEm = 0;
  /** Quando os ajustes e o "É hoje" mudaram por aqui: uma leitura da lista que saiu antes disso já está velha neles. */
  private ajustesEm = 0;
  private hojeEm = 0;
  /** Os números que a linha contou e as leituras do número: vale o mais novo. */
  private avisosDoNumero = 0;
  private leiturasDoNumero = 0;
  private numeroDaLeitura = 0;
  private listasNaTela = 0;
  private escondidaEm = 0;
  /** Quando cada linha da lista mudou por aqui: uma leitura que saiu antes disso já está velha. */
  private readonly mexidas = new Map<string, number>();
  private readonly buscando = new Map<string, Promise<void>>();
  /** A versão que a linha já contou e a tela ainda não tem. */
  private readonly faltam = new Map<string, number>();
  private readonly filas = new Map<string, Promise<void>>();
  private readonly corpos = new Map<string, Escrever>();
  /** As conversas em que uma mensagem não saiu: as escritas depois esperam atrás dela, na ordem. */
  private readonly paradas = new Set<string>();
  /** As que a pessoa descartou sem saber se tinham chegado: se aparecerem na conversa, são apagadas. */
  private readonly descartadas = new Set<string>();
  /** As que estavam saindo quando a página recarregou: voltam quando a conversa delas abrir. */
  private deAntes: Saindo[] = this.lerAsQueSaiam();
  private readonly digitandoAte = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly rascunhos = new Map<string, ReturnType<typeof setTimeout>>();
  /** Os rascunhos que o servidor ainda não guardou, os que estão indo agora e quando cada um mudou por aqui. */
  private readonly porGuardar = new Set<string>();
  private readonly guardandoAgora = new Set<string>();
  private readonly rascunhoEm = new Map<string, number>();
  /** Os que a sessão acabou antes de guardar: voltam quando a conversa deles abrir de novo. */
  private rascunhosDeAntes = new Map<string, string>();
  /** Até onde cada conversa foi contada como lida, e quando. */
  private readonly leituras = new Map<string, { ate: number; em: number; novidade: boolean }>();
  /** As leituras que ainda não chegaram ao servidor (sem internet): vão quando a linha voltar. */
  private readonly porContar = new Map<string, number>();
  private readonly contando = new Map<string, Promise<void>>();
  private digiteiEm = 0;
  /** O que ainda não deu certo em cada conversa (ou combinado), com a chave que levou. */
  private readonly tentativas = new Map<string, { corpo: string; chave: string }>();
  private relogioDoRecado: ReturnType<typeof setTimeout> | undefined;
  private alternada = false;
  /** A marca da conta que está na memória (nula: ninguém) e a de quem escreveu o que esta aba guarda. */
  private naConta: string | null = null;
  private donoDaAba = this.lerDaAba(DONO_NA_ABA);
  private jaConheceu = false;
  /** A pessoa clicou em Sair: nada mais sai nem entra até alguém entrar de novo. */
  private deSaida = false;
  /** Muda quando a memória é esquecida: a resposta de um pedido de antes não vale mais. */
  private vida = 0;

  private readonly mudouOFoco = () => {
    this.emFoco.set(this.documento.visibilityState === 'visible' && this.documento.hasFocus());
  };
  /** Sem internet, o que a pessoa escreve espera aqui e sai sozinho quando ela volta. */
  readonly semInternet = signal(false);
  private readonly esperando: (() => void)[] = [];
  private readonly mudouAInternet = () => {
    this.semInternet.set(!this.janela.navigator.onLine);
    if (this.semInternet()) return;
    for (const seguir of this.esperando.splice(0)) seguir();
    this.mandarAsQueFicaram();
  };
  private readonly mudouAVista = () => {
    this.mudouOFoco();
    if (this.documento.visibilityState !== 'visible') {
      this.escondidaEm = Date.now();
      for (const codigo of [...this.rascunhos.keys()]) void this.salvarRascunho(codigo);
      return;
    }
    if (Date.now() - this.escondidaEm > CONTADOR_A_CADA) void this.atualizarTudo();
  };
  /** Com mensagem saindo, o navegador pergunta antes de fechar a aba. */
  private readonly antesDeFechar = (e: BeforeUnloadEvent) => {
    // Outra conta entrou neste navegador: a página recarrega sozinha, e o que estava aqui não é dela.
    if (this.conta.trocando) return;
    const saindo = [...this.abertas().values()].flatMap((c) => c.saindo);
    if (saindo.some((m) => m.envio === 'enviando')) e.preventDefault();
  };

  constructor() {
    this.conta.aoSair({ antes: () => this.levarOsRascunhos(), saiu: () => this.sairDaConta() });
    effect(() => {
      const marca = this.conta.pessoa()?.conta ?? null;
      untracked(() => this.mudouAConta(marca));
    });
    effect(() => {
      this.contador();
      untracked(() => this.numerarOTitulo());
    });
    effect(() => {
      if (this.conferido()) this.guardarNoAparelho(TEM_MENSAGENS, this.disponivel() ? '1' : null);
    });
    effect(() => {
      this.abertas();
      untracked(() => this.guardarAsQueSaem());
    });
  }

  /** Liga enquanto o portal está aberto; a função devolvida desliga. */
  ligar(): () => void {
    clearTimeout(this.parada);
    this.ligados++;
    if (!this.funcionando) this.comecar();
    let desligou = false;
    return () => {
      if (desligou) return;
      desligou = true;
      if (--this.ligados === 0) this.parada = setTimeout(() => this.parar(), FOLGA_AO_SAIR);
    };
  }

  /** Uma lista de conversas está na tela: sem a linha, ela é lida a cada 30 s. A função devolvida diz que saiu. */
  comListaNaTela(): () => void {
    this.listasNaTela++;
    void this.carregar();
    return () => {
      this.listasNaTela = Math.max(0, this.listasNaTela - 1);
    };
  }

  private comecar(): void {
    this.funcionando = true;
    this.escondidaEm = Date.now();
    this.mudouOFoco();
    this.mudouAInternet();
    this.documento.addEventListener('visibilitychange', this.mudouAVista);
    this.janela.addEventListener('online', this.mudouAInternet);
    this.janela.addEventListener('offline', this.mudouAInternet);
    this.janela.addEventListener('focus', this.mudouOFoco);
    this.janela.addEventListener('blur', this.mudouOFoco);
    this.janela.addEventListener('beforeunload', this.antesDeFechar);
    if (typeof BroadcastChannel !== 'undefined') {
      this.canal = new BroadcastChannel(CANAL);
      this.canal.onmessage = (e: MessageEvent<EntreAbas>) => this.deOutraAba(e.data);
    }
    this.relogio = setInterval(() => this.consultar(), PASSO);
    void this.lerContador();
  }

  private parar(): void {
    if (this.ligados > 0 || !this.funcionando) return;
    this.funcionando = false;
    clearInterval(this.relogio);
    this.documento.removeEventListener('visibilitychange', this.mudouAVista);
    this.janela.removeEventListener('online', this.mudouAInternet);
    this.janela.removeEventListener('offline', this.mudouAInternet);
    this.janela.removeEventListener('focus', this.mudouOFoco);
    this.janela.removeEventListener('blur', this.mudouOFoco);
    this.janela.removeEventListener('beforeunload', this.antesDeFechar);
    this.canal?.close();
    this.canal = null;
    this.deixarALinha();
    void this.levarOsRascunhos();
    const saindo = [...this.deAntes, ...this.asQueSaem()];
    this.esquecer();
    this.deAntes = saindo;
    this.numerarOTitulo();
  }

  /**
   * A sessão acabou, voltou ou é de outra conta: nada da anterior fica na memória. O que ela escreveu e não saiu espera
   * nesta aba, caso seja ela mesma quem entre de novo; se entrar outra pessoa, some.
   */
  private mudouAConta(marca: string | null): void {
    if (marca === this.naConta) return;
    if (this.naConta !== null) {
      const naoSairam = this.deSaida ? [] : [...this.deAntes, ...this.asQueSaem()];
      const rascunhos = this.deSaida ? [] : [...this.rascunhosDeAntes, ...this.osPorGuardar()];
      this.esquecer();
      this.deAntes = naoSairam;
      this.rascunhosDeAntes = new Map(rascunhos);
    }
    this.naConta = marca;
    if (marca === null) return;
    this.deSaida = false;
    if (this.donoDaAba !== marca) {
      this.esquecerOQueEscreveu();
      this.donoDaAba = marca;
      this.guardarNaAba(DONO_NA_ABA, marca);
    }
    if (this.jaConheceu && this.funcionando) void this.lerContador();
    this.jaConheceu = true;
  }

  /** Saiu da conta: a linha fecha e nada fica nesta aba (o computador pode ser de outros). */
  private sairDaConta(): void {
    this.deSaida = true;
    this.esquecer();
    this.esquecerOQueEscreveu();
    this.donoDaAba = null;
    this.guardarNaAba(DONO_NA_ABA, null);
  }

  private esquecer(): void {
    this.vida++;
    for (const t of [...this.digitandoAte.values(), ...this.rascunhos.values()]) clearTimeout(t);
    clearTimeout(this.relogioDoRecado);
    for (const mapa of [
      this.digitandoAte,
      this.rascunhos,
      this.rascunhoEm,
      this.mexidas,
      this.buscando,
      this.faltam,
      this.filas,
      this.corpos,
      this.leituras,
      this.porContar,
      this.contando,
      this.tentativas,
    ])
      mapa.clear();
    for (const lista of [this.paradas, this.descartadas, this.porGuardar, this.guardandoAgora])
      lista.clear();
    this.pedidoDoInicio = null;
    this.proximoInicio = null;
    this.inicioEm = 0;
    this.contadorEm = 0;
    this.ajustesEm = 0;
    this.hojeEm = 0;
    this.deixarALinha();
    this.contador.set(SEM_NADA);
    this.conferido.set(false);
    this.eu.set(null);
    this.ajustes.set(null);
    this.carregada.set(false);
    this.erro.set(null);
    this.itens.set(new Map());
    this.hojeDoServidor.set([]);
    this.digitando.set(new Set());
    this.abertas.set(new Map());
    this.recado.set(null);
  }

  /**
   * Todo pedido passa por aqui: ele tem hora para acabar e é da conta que o fez. Se ela saiu no meio, a resposta não
   * chega a ninguém. Com `ateOFim`, o pedido termina mesmo que a aba feche.
   */
  private async pedir<T>(
    metodo: 'GET' | 'POST' | 'PUT' | 'DELETE',
    endereco: string,
    { corpo, params, ateOFim }: { corpo?: unknown; params?: HttpParams; ateOFim?: boolean } = {},
  ): Promise<T> {
    const vida = this.vida;
    try {
      const r = await firstValueFrom(
        this.http
          .request<T>(metodo, endereco, { body: corpo, params, keepalive: ateOFim })
          .pipe(timeout(DEMORA)),
      );
      if (vida === this.vida) return r;
    } catch (e) {
      if (vida === this.vida) throw e;
    }
    return new Promise<never>(() => undefined);
  }

  // ——— O número do ícone ———

  /** Um número que chegou por um aviso (a linha, outra aba): o de uma leitura no meio do caminho já está velho. */
  private contar(n: Contador): void {
    this.avisosDoNumero++;
    this.porContador(n);
  }

  /** Vai ler o número: a função devolvida só o põe na tela se nada mais novo chegou enquanto ele vinha. */
  private lendoONumero(): (n: Contador) => void {
    const vez = ++this.leiturasDoNumero;
    const avisos = this.avisosDoNumero;
    return (n) => {
      if (avisos !== this.avisosDoNumero || vez < this.numeroDaLeitura) {
        this.conferido.set(true);
        return;
      }
      this.numeroDaLeitura = vez;
      this.porContador(n);
    };
  }

  private porContador(n: Contador): void {
    const voltou = this.conferido() && !this.disponivel() && n.disponivel;
    this.contador.set(n);
    this.conferido.set(true);
    // A chave geral foi ligada de novo: a tela volta sozinha, e o que esperava sai.
    if (!voltou) return;
    if (this.carregada() || this.listasNaTela) this.lerTudoDeNovo();
    this.mandarAsQueFicaram();
  }

  async lerContador(): Promise<void> {
    if (this.deSaida) return;
    this.contadorEm = Date.now();
    const chegou = this.lendoONumero();
    try {
      chegou(await this.pedir<Contador>('GET', `${API}/contador`));
      this.abrirLinha();
    } catch {
      // Sem internet, ou o servidor reiniciando: a próxima consulta tenta de novo.
    }
  }

  private abrirLinha(): void {
    if (!this.funcionando || this.deSaida || !this.disponivel() || this.sairDaLinha) return;
    this.sairDaLinha = this.linha.ouvir({
      recebeu: (a) => this.recebeu(a as AvisoDaLinha),
      abriu: () => void this.atualizarTudo(),
    });
  }

  private deixarALinha(): void {
    this.sairDaLinha?.();
    this.sairDaLinha = null;
  }

  private numerarOTitulo(): void {
    this.titulo.contar('mensagens', this.funcionando ? this.contador().total : 0);
  }

  // ——— Sem a linha ———

  private consultar(): void {
    const agora = Date.now();
    if (agora - this.agora() > HORA_A_CADA) this.agora.set(agora);
    if (this.deSaida) return;
    this.verSeAPausaAcabou(agora);
    this.verSeVoltou(agora);
    if (this.janela.navigator.onLine) void this.mandarOQueFaltou();
    if (this.documento.visibilityState !== 'visible') return;
    if (this.linha.aberta()) {
      // Com a linha, só o que ela avisou e a busca não conseguiu trazer.
      const naTela = this.naTela();
      if (naTela && this.faltam.has(naTela)) void this.buscarMudancas(naTela);
      return;
    }
    if (!this.disponivel()) {
      if (agora - this.contadorEm > CONFERE_SE_ABRIU || !this.conferido()) void this.lerContador();
      return;
    }
    const aberta = this.naTela();
    if (aberta && this.conversa(aberta)) void this.buscarMudancas(aberta);
    if (this.listasNaTela) {
      if (agora - this.inicioEm > LISTA_A_CADA) void this.carregar(true);
    } else if (agora - this.contadorEm > CONTADOR_A_CADA) void this.lerContador();
  }

  /** O prazo da pausa das mensagens passou com o portal aberto: tudo volta sem recarregar a página. */
  private verSeAPausaAcabou(agora: number): void {
    const ate = this.ajustes()?.suspensaAte;
    if (!ate || Date.parse(ate) > agora) return;
    this.ajustes.update((a) => a && { ...a, suspensaAte: null, decisao: null });
    this.lerTudoDeNovo();
  }

  private conferiuEm = 0;

  /** Quem desligou as mensagens pode ligar de novo sem que nada avise: a conversa na tela confere de vez em quando. */
  private verSeVoltou(agora: number): void {
    const aberta = this.naTela();
    const porque = aberta ? this.conversa(aberta)?.impedimento : null;
    if (!aberta || !this.emFoco() || (porque !== 'indisponivel' && porque !== 'pausadas')) return;
    if (agora - this.conferiuEm < CONFERE_SE_VOLTOU) return;
    this.conferiuEm = agora;
    void this.abrirConversa(aberta);
  }

  private lerTudoDeNovo(): void {
    void this.carregar(true);
    const aberta = this.naTela();
    if (aberta) void this.abrirConversa(aberta);
  }

  /** A linha, a aba ou a internet voltou: busca o que aconteceu no intervalo. */
  private async atualizarTudo(): Promise<void> {
    if (!this.disponivel() || this.deSaida) return;
    const aberta = this.naTela();
    if (aberta && this.conversa(aberta)) void this.buscarMudancas(aberta);
    this.mandarAsQueFicaram();
    // Primeiro o que a pessoa leu sem internet: a lista já volta com o número certo.
    await this.mandarOQueFaltou();
    if (this.carregada() || this.listasNaTela) void this.carregar(true);
    else void this.lerContador();
  }

  /** As leituras e os rascunhos que ainda não chegaram ao servidor. */
  private async mandarOQueFaltou(): Promise<void> {
    await Promise.all([
      ...[...this.porContar].map(([codigo, ate]) => this.contarQueLeu(codigo, ate)),
      ...[...this.porGuardar]
        .filter((codigo) => !this.rascunhos.has(codigo))
        .map((codigo) => this.salvarRascunho(codigo)),
    ]);
  }

  /** As que não saíram com o servidor reiniciando ou a internet ruim vão de novo quando a linha volta. */
  private mandarAsQueFicaram(): void {
    for (const c of this.abertas().values()) this.retomar(c.codigo);
  }

  /** As que pararam de sair voltam para a fila, na ordem em que foram escritas (e a que a pessoa escolheu). */
  private retomar(codigo: string, escolhida: string | null = null): void {
    this.paradas.delete(codigo);
    for (const m of this.conversa(codigo)?.saindo ?? []) {
      if (m.envio !== 'falhou' || !this.corpos.has(m.chave)) continue;
      const sozinha = !m.falha && Date.now() - Date.parse(m.em) < AINDA_SAI_SOZINHA;
      if (!sozinha && m.chave !== escolhida) continue;
      this.marcarEnvio(codigo, m.chave, { envio: 'enviando', falha: undefined });
      this.naFila(codigo, m.chave);
    }
  }

  // ——— A lista ———

  /** Lê a lista. Sem forcar, só se ainda não leu (ou se a leitura já está velha e a linha caiu). */
  carregar(forcar = false): Promise<void> {
    if (this.deSaida) return Promise.resolve();
    if (this.pedidoDoInicio) {
      if (!forcar) return this.pedidoDoInicio;
      // Várias pedidas durante a mesma leitura viram uma só, logo depois dela.
      this.proximoInicio ??= this.pedidoDoInicio.then(() => {
        this.proximoInicio = null;
        return this.carregar(true);
      });
      return this.proximoInicio;
    }
    const velha = !this.linha.aberta() && Date.now() - this.inicioEm > LISTA_A_CADA;
    if (!forcar && this.carregada() && !velha) return Promise.resolve();
    this.pedidoDoInicio = this.lerInicio().finally(() => (this.pedidoDoInicio = null));
    return this.pedidoDoInicio;
  }

  private async lerInicio(): Promise<void> {
    const saiu = Date.now();
    this.inicioEm = saiu;
    const chegouONumero = this.lendoONumero();
    try {
      const i = await this.pedir<Inicio>('GET', API);
      this.eu.set(i.eu);
      if (this.ajustesEm < saiu) this.ajustes.set(i.ajustes);
      chegouONumero(i.contador);
      this.contadorEm = saiu;
      if (!this.carregada() || this.hojeEm < saiu) this.hojeDoServidor.set(i.hoje ?? []);
      this.trocarALista(i.conversas, saiu);
      this.trazerAsQueSaiam();
      this.erro.set(null);
      this.carregada.set(true);
      this.abrirLinha();
    } catch (e) {
      if (situacaoDe(e) === 403) void this.lerContador();
      this.erro.set(
        falhaDe(
          e,
          'Não deu para abrir as suas mensagens agora. Confira a internet e tente de novo.',
        ),
      );
    }
  }

  /** A lista que chegou. O que mudou por aqui depois que o pedido saiu (ou uma versão mais nova) vale mais do que ela. */
  private trocarALista(vieram: Item[], saiu: number): void {
    const daqui = this.itens();
    const novos = new Map(vieram.map((i) => [i.codigo, i]));
    for (const [codigo, quando] of this.mexidas) {
      if (quando < saiu) this.mexidas.delete(codigo);
      else if (daqui.has(codigo)) novos.set(codigo, daqui.get(codigo)!);
      else novos.delete(codigo);
    }
    for (const [codigo, i] of novos) {
      const tela = daqui.get(codigo);
      const vale = tela && tela.versao > i.versao ? tela : i;
      novos.set(codigo, { ...vale, ...this.rascunhoDaqui(codigo, saiu) });
    }
    this.itens.set(novos);
    this.acertarAsAbertas(novos);
  }

  /** As conversas que já passaram pela tela acompanham a lista: a que mudou busca o que falta; a que saiu dela, sai. */
  private acertarAsAbertas(novos: ReadonlyMap<string, Item>): void {
    for (const c of this.abertas().values()) {
      const i = novos.get(c.codigo);
      const guarda = c.situacao === 'nova' || c.saindo.length || this.porGuardar.has(c.codigo);
      if (i && i.versao > c.versao) void this.buscarMudancas(c.codigo, i.versao);
      else if (!i && !guarda && c.codigo !== this.naTela()) this.tirarDaMemoria(c.codigo);
    }
  }

  /** O rascunho desta aba, quando ele é mais novo do que o que chega do servidor (nulo: não é). */
  private rascunhoDaqui(
    codigo: string,
    saiu = Number.MAX_SAFE_INTEGER,
  ): { rascunho: string | null } | null {
    if (!this.porGuardar.has(codigo) && (this.rascunhoEm.get(codigo) ?? 0) < saiu) return null;
    const c = this.conversa(codigo) ?? this.item(codigo);
    return c ? { rascunho: c.rascunho } : null;
  }

  item(codigo: string | null | undefined): Item | null {
    return codigo ? (this.itens().get(codigo) ?? null) : null;
  }

  private porItem(i: Item): void {
    this.mexidas.set(i.codigo, Date.now());
    this.itens.update((m) => new Map(m).set(i.codigo, i));
  }

  /** A linha da lista como o servidor a mandou (nula: a conversa saiu dela). */
  private receberItem(codigo: string, i: Item | null): void {
    if (!i) {
      this.tirarItem(codigo);
      return;
    }
    // Uma resposta que demorou não leva a linha para trás.
    if (i.versao < (this.item(codigo)?.versao ?? 0)) return;
    this.porItem({ ...i, ...this.rascunhoDaqui(codigo) });
    // Quem responde a um cartão seu também leu: a linha da lista já sabe, e a conversa acompanha.
    const u = i.ultima;
    if (u?.minha && u.lida && (this.conversa(codigo)?.lidaPelaOutra ?? 0) < u.seq)
      this.mudar(codigo, (c) => ({ ...c, lidaPelaOutra: u.seq }));
  }

  /** A resposta de uma escolha sua. Se a conversa andou enquanto ela vinha, só a escolha vale. */
  private receberEscolha(codigo: string, i: Item): void {
    if (i.versao >= (this.item(codigo)?.versao ?? 0)) {
      this.porItem({ ...i, ...this.rascunhoDaqui(codigo) });
      return;
    }
    const { silenciada, fixada, arquivada, marcadaNaoLida } = i;
    this.mudarItem(codigo, () => ({ silenciada, fixada, arquivada, marcadaNaoLida }));
  }

  private mudarItem(codigo: string, f: (i: Item) => Partial<Item>): void {
    const i = this.itens().get(codigo);
    if (i) this.porItem({ ...i, ...f(i) });
  }

  private tirarItem(codigo: string): void {
    this.mexidas.set(codigo, Date.now());
    this.itens.update((m) => {
      const n = new Map(m);
      n.delete(codigo);
      return n;
    });
  }

  // ——— O que a linha avisa ———

  private recebeu(a: AvisoDaLinha): void {
    switch (a.t) {
      case 'mudou':
        this.receberItem(a.c, a.i);
        this.contar(a.n);
        if (a.m) this.acertarHoje(a.c, a.m);
        if (a.m && !a.m.minha) {
          this.parouDeDigitar(a.c);
          const chegou = a.i?.naoLidas && !a.i.silenciada && a.i.ultima?.seq === a.m.seq;
          if (chegou && a.c !== this.naTela()) this.anunciar(`${a.i!.nome} mandou uma mensagem.`);
        }
        this.aplicar(a.c, a.v, a.m, a.s);
        break;
      case 'lida':
        if (a.i !== undefined) this.receberItem(a.c, a.i);
        if (a.n) this.contar(a.n);
        this.mudar(a.c, (c) =>
          a.de === 'outra'
            ? { ...c, lidaPelaOutra: Math.max(c.lidaPelaOutra ?? 0, a.ate) }
            : { ...c, lidaAte: Math.max(c.lidaAte, a.ate) },
        );
        break;
      case 'digitando':
        this.estaDigitando(a.c);
        break;
      case 'lista':
        this.lerTudoDeNovo();
        break;
      case 'contador':
        this.contar(a.n);
        break;
      default:
        break;
    }
  }

  /** O cartão "É hoje" acompanha o combinado que acabou de ser respondido, remarcado ou apagado. */
  private acertarHoje(codigo: string, m: Mensagem): void {
    const k = m.combinado;
    if (!m.apagada && !k) return;
    this.hojeEm = Date.now();
    this.hojeDoServidor.update((lista) =>
      m.apagada
        ? lista.filter((h) => h.codigo !== codigo || h.combinado.seq !== m.seq)
        : lista.map((h) => (h.combinado.id === k?.id ? { ...h, combinado: k } : h)),
    );
  }

  private estaDigitando(codigo: string): void {
    clearTimeout(this.digitandoAte.get(codigo));
    this.digitandoAte.set(
      codigo,
      setTimeout(() => this.parouDeDigitar(codigo), DIGITANDO_NA_TELA),
    );
    if (!this.digitando().has(codigo)) this.digitando.update((s) => new Set(s).add(codigo));
  }

  private parouDeDigitar(codigo: string): void {
    clearTimeout(this.digitandoAte.get(codigo));
    this.digitandoAte.delete(codigo);
    if (!this.digitando().has(codigo)) return;
    this.digitando.update((s) => {
      const n = new Set(s);
      n.delete(codigo);
      return n;
    });
  }

  /** Você está escrevendo: conta para o outro lado, no máximo uma vez a cada 3 s. */
  escrevendo(codigo: string): void {
    const agora = Date.now();
    if (agora - this.digiteiEm < DIGITANDO_A_CADA) return;
    if (this.conversa(codigo)?.situacao !== 'aceita') return;
    this.digiteiEm = agora;
    this.linha.dizer({ t: 'digitando', c: codigo });
  }

  private deOutraAba(m: EntreAbas): void {
    if (this.deSaida || m.conta !== this.naConta) return;
    if (m.tipo === 'mudou') {
      void this.atualizarTudo();
      return;
    }
    this.contar(m.contador);
    this.mudarItem(m.codigo, () => ({ naoLidas: 0, marcadaNaoLida: false }));
    this.mudar(m.codigo, (c) => ({ ...c, lidaAte: Math.max(c.lidaAte, m.ate) }));
  }

  private avisarAsAbas(): void {
    this.canal?.postMessage({ conta: this.naConta, tipo: 'mudou' } satisfies EntreAbas);
  }

  // ——— Uma conversa ———

  /** A conversa como está agora (nula: ainda não passou pela tela). */
  conversa(codigo: string | null | undefined): ConversaNaTela | null {
    return codigo ? (this.abertas().get(codigo) ?? null) : null;
  }

  private mudar(codigo: string, f: (c: ConversaNaTela) => ConversaNaTela): void {
    this.abertas.update((m) => {
      const c = m.get(codigo);
      return c ? new Map(m).set(codigo, f(c)) : m;
    });
  }

  /**
   * Lê a conversa. A que já passou pela tela continua à vista enquanto a leitura nova chega, com as mensagens antigas
   * que a pessoa já tinha buscado (as que mudaram no intervalo vêm pelas mudanças). `doZero`: o servidor pediu para
   * recomeçar, e só vale o que ele mandou agora.
   */
  async abrirConversa(codigo: string, doZero = false): Promise<LeituraDaConversa> {
    const saiu = Date.now();
    try {
      const nova = await this.pedir<Conversa>('GET', `${API}/${enc(codigo)}`);
      this.guardarConversa(codigo, nova, saiu, doZero);
      return 'ok';
    } catch (e) {
      if (situacaoDe(e) === 404) {
        this.tirarDaMemoria(codigo);
        return 'sumiu';
      }
      if (situacaoDe(e) === 403) void this.lerContador();
      return {
        erro: falhaDe(
          e,
          'Não deu para abrir a conversa agora. Confira a internet e tente de novo.',
        ),
      };
    }
  }

  private guardarConversa(codigo: string, nova: Conversa, saiu: number, doZero = false): void {
    const antes = this.conversa(codigo);
    const junta = juntar(antes, nova, doZero);
    const primeira = nova.mensagens[0]?.seq;
    // As antigas que ficaram na tela são da versão de antes: o que mudou nelas desde então vem pelas mudanças.
    const comAntigas = primeira !== undefined && junta.mensagens[0].seq < primeira;
    const versao = antes && comAntigas && antes.versao < nova.versao ? antes.versao : nova.versao;
    const sabida = Math.max(this.faltam.get(codigo) ?? 0, antes?.versao ?? 0, nova.versao);
    this.abertas.update((m) =>
      new Map(m).set(codigo, { ...junta, versao, ...this.rascunhoDaqui(codigo, saiu) }),
    );
    this.trazerAsQueSaiam();
    this.apagarAsDescartadas(codigo);
    if (sabida > versao) void this.buscarMudancas(codigo, sabida);
    else this.faltam.delete(codigo);
    const escrito = this.rascunhosDeAntes.get(codigo);
    if (escrito === undefined) return;
    this.rascunhosDeAntes.delete(codigo);
    this.guardarRascunho(codigo, escrito);
  }

  /** A versão que alguém já contou: a tela fica devendo até a busca trazer. */
  private anotarVersao(codigo: string, versao: number): void {
    if (versao > (this.faltam.get(codigo) ?? 0)) this.faltam.set(codigo, versao);
  }

  /** Busca o que mudou desde a versão que a tela tem (uma busca por vez em cada conversa). */
  buscarMudancas(codigo: string, versao = 0): Promise<void> {
    this.anotarVersao(codigo, versao);
    const emVoo = this.buscando.get(codigo);
    if (emVoo) return emVoo;
    const sabia = this.faltam.get(codigo) ?? 0;
    const pedido = this.lerMudancas(codigo).then((leu) => {
      this.buscando.delete(codigo);
      // Não deu: a versão continua anotada, e a próxima consulta tenta de novo.
      if (!leu) return;
      const falta = this.faltam.get(codigo) ?? 0;
      this.faltam.delete(codigo);
      // Mudou mais alguma coisa enquanto esta busca estava no caminho.
      if (falta > Math.max(sabia, this.conversa(codigo)?.versao ?? falta))
        void this.buscarMudancas(codigo, falta);
    });
    this.buscando.set(codigo, pedido);
    return pedido;
  }

  /** Falso: não deu para ler agora. */
  private async lerMudancas(codigo: string): Promise<boolean> {
    const c = this.conversa(codigo);
    if (!c) return false;
    try {
      const r = await this.pedir<Mudancas>('GET', `${API}/${enc(codigo)}/mudancas`, {
        params: new HttpParams().set('desde', c.versao),
      });
      if (r.recarregar) return (await this.abrirConversa(codigo, true)) === 'ok';
      const tela = this.conversa(codigo)?.mensagens ?? [];
      if (r.mensagens.some((m) => !m.minha)) this.parouDeDigitar(codigo);
      this.mudar(codigo, (x) => ({
        ...r.mensagens.reduce(comMensagem, x),
        versao: Math.max(x.versao, r.versao),
        situacao: r.situacao,
        impedimento: r.impedimento,
        frase: r.frase,
        recebe: r.recebe,
        lidaPelaOutra:
          r.lidaPelaOutra === null ? null : Math.max(x.lidaPelaOutra ?? 0, r.lidaPelaOutra),
      }));
      for (const m of r.mensagens) this.acertarHoje(codigo, m);
      this.apagarAsDescartadas(codigo);
      if (r.mensagens.some((m) => levavaUmaAula(m, tela))) void this.abrirConversa(codigo);
      return true;
    } catch (e) {
      if (situacaoDe(e) === 404) {
        this.tirarDaMemoria(codigo);
        return true;
      }
      if (situacaoDe(e) === 403) void this.lerContador();
      // A próxima consulta (ou a volta da linha) tenta de novo.
      return false;
    }
  }

  private aplicar(
    codigo: string,
    versao: number,
    m: Mensagem | null,
    situacao: Conversa['situacao'],
  ): void {
    const c = this.conversa(codigo);
    // Ainda está abrindo: a leitura confere se já veio com isto.
    if (!c) this.anotarVersao(codigo, versao);
    if (!c || versao <= c.versao) return;
    const seguida = versao === c.versao + 1 && situacao === c.situacao;
    // Quando não dava para escrever, a busca traz também o que dá para fazer agora: a pessoa pode ter voltado.
    const normal = c.recebe && !c.impedimento;
    if (!m || !seguida || !normal || levavaUmaAula(m, c.mensagens)) {
      void this.buscarMudancas(codigo, versao);
      return;
    }
    this.mudar(codigo, (x) => ({ ...comMensagem(x, m), versao }));
    this.apagarAsDescartadas(codigo);
  }

  /** O que uma gravação sua devolveu: a mensagem, a versão e a linha da lista. */
  private gravou(codigo: string, g: Gravada): void {
    this.receberItem(codigo, g.item);
    this.acertarHoje(codigo, g.mensagem);
    const c = this.conversa(codigo);
    if (!c) {
      this.anotarVersao(codigo, g.versao);
      return;
    }
    const jaTem = g.versao <= c.versao && c.mensagens.some((m) => m.seq === g.mensagem.seq);
    if (!jaTem) this.mudar(codigo, (x) => comMensagem(x, g.mensagem));
    // O pedido saiu: a tela vira a conversa na hora, com o assunto (a frase do servidor vem com as mudanças).
    if (g.situacao !== c.situacao || (!c.sobre && g.item?.sobre))
      this.mudar(codigo, (x) => ({
        ...x,
        situacao: g.situacao,
        sobre: x.sobre ?? g.item?.sobre ?? null,
      }));
    if (g.versao === c.versao + 1 && g.situacao === c.situacao)
      this.mudar(codigo, (x) => ({ ...x, versao: Math.max(x.versao, g.versao) }));
    else if (g.versao > c.versao) void this.buscarMudancas(codigo, g.versao);
    this.apagarAsDescartadas(codigo);
  }

  /** As 30 mensagens de antes (ou, com `ate`, até ela: no máximo 1.000 por vez). */
  async lerAntes(codigo: string, ate?: number): Promise<Falha> {
    const c = this.conversa(codigo);
    if (!c?.temAntes || !c.mensagens.length) return null;
    const primeira = c.mensagens[0].seq;
    let params = new HttpParams().set('antesDe', primeira);
    if (ate !== undefined) params = params.set('desde', ate);
    try {
      const r = await this.pedir<{ mensagens: Mensagem[]; temAntes: boolean }>(
        'GET',
        `${API}/${enc(codigo)}/mensagens`,
        { params },
      );
      this.mudar(codigo, (x) => {
        // A conversa recomeçou enquanto a página vinha: ela não encosta mais no que está na tela.
        if (!x.mensagens.length || x.mensagens[0].seq > primeira) return x;
        const tem = new Set(x.mensagens.map((m) => m.seq));
        const vieram = r.mensagens.filter((m) => !tem.has(m.seq));
        const jaTinha = !vieram.length && !!r.mensagens.length;
        return {
          ...x,
          mensagens: [...vieram, ...x.mensagens],
          temAntes: jaTinha ? x.temAntes : r.temAntes,
        };
      });
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para buscar as mensagens de antes. Tente de novo.');
    }
  }

  /** Busca as de antes até esta mensagem estar na conversa, em quantas vezes for preciso. */
  async lerAte(codigo: string, seq: number): Promise<Falha> {
    const desde = Math.max(1, seq - COM_AS_DE_ANTES);
    for (;;) {
      const c = this.conversa(codigo);
      const primeira = c?.mensagens[0]?.seq ?? 0;
      if (!c?.temAntes || primeira <= seq) return null;
      const falha = await this.lerAntes(codigo, desde);
      if (falha) return falha;
      if ((this.conversa(codigo)?.mensagens[0]?.seq ?? 0) >= primeira) return null;
    }
  }

  /**
   * Você viu até esta mensagem (a página só chama com ela na tela, a aba à vista e em foco). Vale também para o pedido que
   * você recebeu: ele sai do número, e quem pediu não fica sabendo.
   */
  async ler(codigo: string, ate: number): Promise<void> {
    const c = this.conversa(codigo);
    const i = this.item(codigo);
    if (!c || (c.situacao !== 'aceita' && c.situacao !== 'pedido-recebido')) return;
    // Quem parou no meio continua com o número do que ainda não viu; relendo as antigas, o que já foi lido continua lido.
    const lida = Math.max(ate, c.lidaAte);
    const faltam = c.mensagens.filter((m) => !m.minha && !m.apagada && m.seq > lida).length;
    const ultima = this.leituras.get(codigo);
    const repetida = !!ultima && ultima.ate >= ate && Date.now() - ultima.em < MESMA_LEITURA;
    const jaContou = (ate <= c.lidaAte && (i?.naoLidas ?? 0) <= faltam) || repetida;
    // "Aceitou o seu pedido" e "as duas respostas abriram" também acabam na leitura, mesmo sem mensagem nova.
    const novidade = !!i?.novidade && !(repetida && ultima?.novidade);
    if (jaContou && !i?.marcadaNaoLida && !novidade) return;
    this.leituras.set(codigo, { ate, em: Date.now(), novidade });
    this.mudar(codigo, (x) => ({ ...x, lidaAte: Math.max(x.lidaAte, ate) }));
    this.mudarItem(codigo, () => ({ naoLidas: faltam, marcadaNaoLida: false, novidade: null }));
    await this.contarQueLeu(codigo, ate);
  }

  /** Uma leitura por vez em cada conversa, sempre com a última mensagem vista. */
  private contarQueLeu(codigo: string, ate: number): Promise<void> {
    this.porContar.set(codigo, Math.max(ate, this.porContar.get(codigo) ?? 0));
    const emVoo = this.contando.get(codigo);
    if (emVoo) return emVoo;
    const pedido = this.levarQueLeu(codigo).finally(() => this.contando.delete(codigo));
    this.contando.set(codigo, pedido);
    return pedido;
  }

  private async levarQueLeu(codigo: string): Promise<void> {
    try {
      for (let ate = this.porContar.get(codigo); ate; ate = this.porContar.get(codigo)) {
        const chegou = this.lendoONumero();
        const contador = await this.pedir<Contador>('PUT', `${API}/${enc(codigo)}/leitura`, {
          corpo: { ate },
        });
        if (this.porContar.get(codigo) === ate) this.porContar.delete(codigo);
        chegou(contador);
        this.canal?.postMessage({
          conta: this.naConta,
          tipo: 'lida',
          codigo,
          ate,
          contador,
        } satisfies EntreAbas);
      }
    } catch (e) {
      if (!passageira(e) && situacaoDe(e) !== RAPIDO_DEMAIS) this.porContar.delete(codigo);
    }
  }

  // ——— Escrever ———

  /**
   * Manda uma mensagem: ela entra na tela na hora, "Enviando", e sai na ordem em que foi escrita. Sem internet, tenta de
   * novo sozinha antes de avisar. O trecho leva a aula (para o cartão aparecer já pronto).
   */
  enviar(
    codigo: string,
    corpo: Omit<Escrever, 'chave'>,
    previa: Partial<Pick<Mensagem, 'trecho' | 'responde'>> = {},
  ): void {
    // Uma de antes que não saiu vai primeiro.
    if (this.paradas.has(codigo)) this.retomar(codigo);
    const chave = chaveNova();
    const local: NaTela = {
      seq: Number.MAX_SAFE_INTEGER,
      chave,
      minha: true,
      tipo: corpo.tipo,
      texto: corpo.texto ?? null,
      em: new Date().toISOString(),
      editada: false,
      apagada: false,
      contaExcluida: false,
      guardada: false,
      editavelAte: null,
      responde: null,
      reacoes: [],
      trecho: null,
      combinado: null,
      comoFoi: null,
      olhares: null,
      alerta: null,
      ...previa,
      envio: 'enviando',
    };
    this.mudar(codigo, (c) => ({ ...c, saindo: [...c.saindo, local] }));
    this.corpos.set(chave, { chave, ...corpo });
    this.naFila(codigo, chave);
  }

  /**
   * Manda e espera o servidor (o pedido e os cartões, em que ele confere mais coisas). Se ele não explica o que houve, a
   * falha é a `padrao` (vazia, ela volta vazia: quem chamou monta a frase).
   */
  async mandar(
    codigo: string,
    corpo: Omit<Escrever, 'chave'>,
    padrao = 'Não deu para enviar agora. O que você escreveu continua aqui: tente de novo.',
  ): Promise<Falha> {
    const inteiro = corpo.dia ? { ...corpo, fuso: fusoDoAparelho() } : corpo;
    const falha = await this.gravar(
      codigo,
      this.pedir<Gravada>('POST', `${API}/${enc(codigo)}/mensagens`, {
        corpo: { chave: this.mesmaChave(codigo, inteiro), ...inteiro },
      }),
      padrao,
    );
    if (falha === null) this.tentativas.delete(codigo);
    return falha;
  }

  /** Manda de novo a que não saiu e, com ela, as que esperavam atrás. */
  tentarDeNovo(codigo: string, chave: string): void {
    this.retomar(codigo, chave);
  }

  /** Desistiu de uma mensagem que não saiu. */
  descartar(codigo: string, chave: string): void {
    const m = this.conversa(codigo)?.saindo.find((x) => x.chave === chave);
    this.corpos.delete(chave);
    this.mudar(codigo, (c) => ({ ...c, saindo: c.saindo.filter((x) => x.chave !== chave) }));
    if (!m || m.falha) return;
    // Sem a resposta do servidor, ela pode ter chegado.
    this.descartadas.add(chave);
    void this.buscarMudancas(codigo);
  }

  /** Uma que a pessoa descartou tinha chegado: sai da conversa para os dois. */
  private apagarAsDescartadas(codigo: string): void {
    if (!this.descartadas.size) return;
    for (const m of this.conversa(codigo)?.mensagens ?? []) {
      if (!m.minha || !this.descartadas.delete(m.chave) || m.apagada) continue;
      void this.apagar(codigo, m.seq).then((falha) => {
        if (falha) this.descartadas.add(m.chave);
      });
    }
  }

  private naFila(codigo: string, chave: string): void {
    const antes = this.filas.get(codigo) ?? Promise.resolve();
    this.filas.set(
      codigo,
      antes.then(() => this.sair(codigo, chave)),
    );
  }

  private async sair(codigo: string, chave: string): Promise<void> {
    const vida = this.vida;
    let esperas = 0;
    for (let vez = 0; ; vez++) {
      if (this.semInternet()) await new Promise<void>((seguir) => this.esperando.push(seguir));
      const corpo = this.corpos.get(chave);
      if (!corpo || vida !== this.vida) return;
      // A de antes não saiu: esta espera atrás dela, para a conversa não trocar de ordem.
      if (this.paradas.has(codigo)) {
        this.marcarEnvio(codigo, chave, { envio: 'falhou', falha: undefined });
        return;
      }
      try {
        const g = await this.pedir<Gravada>('POST', `${API}/${enc(codigo)}/mensagens`, { corpo });
        this.corpos.delete(chave);
        this.gravou(codigo, g);
        return;
      } catch (e) {
        if (situacaoDe(e) === RAPIDO_DEMAIS && esperas < ESPERAS_DA_VEZ.length) {
          await dormir(ESPERAS_DA_VEZ[esperas++]);
          vez--;
          continue;
        }
        if (this.semInternet()) {
          vez--;
          continue;
        }
        if (vez < NOVAS_TENTATIVAS.length && passageira(e)) {
          await dormir(NOVAS_TENTATIVAS[vez]);
          continue;
        }
        const saiDepois = aindaSai(e);
        if (saiDepois) this.paradas.add(codigo);
        // A frase do impedimento já entra no lugar do campo. Quando ele volta, ela não vale mais para a mensagem.
        const falha = saiDepois
          ? undefined
          : temImpedimento(e)
            ? 'Não enviada.'
            : falhaDe(e, '') || undefined;
        this.marcarEnvio(codigo, chave, { envio: 'falhou', falha });
        // Deixou de dar para escrever (a pessoa desligou, por exemplo): o campo dá lugar à frase do servidor.
        if (situacaoDe(e) === 409) void this.abrirConversa(codigo);
        if (situacaoDe(e) === 403) void this.lerContador();
        this.anunciar('A mensagem não foi enviada.');
        return;
      }
    }
  }

  private asQueSaem(): Saindo[] {
    const de = this.eu()?.codigo;
    if (!de) return [];
    return [...this.abertas().values()].flatMap((c) =>
      c.saindo.flatMap((m) => {
        const corpo = this.corpos.get(m.chave);
        return corpo ? [{ de, codigo: c.codigo, m, corpo }] : [];
      }),
    );
  }

  /** As que estavam saindo quando a página recarregou voltam para a conversa (a chave não deixa nada se repetir). */
  private trazerAsQueSaiam(): void {
    const de = this.eu()?.codigo;
    if (!de || !this.deAntes.length) return;
    const minhas = this.deAntes.filter((s) => s.de === de);
    const abertas = this.abertas();
    this.deAntes = minhas.filter((s) => !abertas.has(s.codigo));
    for (const { codigo, m, corpo } of minhas) {
      const c = abertas.get(codigo);
      if (!c || this.corpos.has(m.chave) || c.mensagens.some((x) => x.chave === m.chave)) continue;
      const envio = Date.now() - Date.parse(m.em) < AINDA_SAI_SOZINHA ? 'enviando' : 'falhou';
      this.corpos.set(m.chave, corpo);
      this.mudar(codigo, (x) => ({
        ...x,
        saindo: [...x.saindo, { ...m, envio, falha: undefined }],
      }));
      if (envio === 'enviando') this.naFila(codigo, m.chave);
    }
  }

  private lerAsQueSaiam(): Saindo[] {
    try {
      const lista: unknown = JSON.parse(
        this.janela.sessionStorage.getItem(SAINDO_NO_APARELHO) ?? '[]',
      );
      return Array.isArray(lista) ? (lista as Saindo[]) : [];
    } catch {
      return [];
    }
  }

  private guardarAsQueSaem(): void {
    const lista = [...this.deAntes, ...this.asQueSaem()];
    try {
      const s = this.janela.sessionStorage;
      if (lista.length) s.setItem(SAINDO_NO_APARELHO, JSON.stringify(lista));
      else if (s.getItem(SAINDO_NO_APARELHO)) s.removeItem(SAINDO_NO_APARELHO);
    } catch {
      // Navegação privada: as mensagens que estão saindo ficam só na memória.
    }
  }

  private marcarEnvio(codigo: string, chave: string, como: Pick<NaTela, 'envio' | 'falha'>): void {
    this.mudar(codigo, (c) => ({
      ...c,
      saindo: c.saindo.map((m) => (m.chave === chave ? { ...m, ...como } : m)),
    }));
  }

  editar(codigo: string, seq: number, texto: string): Promise<Falha> {
    return this.gravar(
      codigo,
      this.pedir<Gravada>('PUT', `${API}/${enc(codigo)}/mensagens/${seq}`, { corpo: { texto } }),
      'Não deu para editar agora. Tente de novo.',
    );
  }

  /** Apaga para os dois: some na hora e volta se o servidor recusar. */
  async apagar(codigo: string, seq: number): Promise<Falha> {
    const c = this.conversa(codigo);
    const antes = c?.mensagens.find((m) => m.seq === seq);
    if (!c || !antes) return null;
    this.trocar(codigo, {
      ...antes,
      apagada: true,
      texto: null,
      reacoes: [],
      trecho: null,
      combinado: null,
      comoFoi: null,
      olhares: null,
    });
    const falha = await this.gravar(
      codigo,
      this.pedir<Gravada>('DELETE', `${API}/${enc(codigo)}/mensagens/${seq}`),
      'Não deu para apagar agora. Tente de novo.',
    );
    // Volta inteira, com o combinado e a aula de novo nas listas de vocês.
    if (falha) this.mudar(codigo, (x) => ({ ...comMensagem(x, antes), aulas: c.aulas }));
    return falha;
  }

  /** A sua reação (uma por mensagem): a mesma de novo tira. */
  async reagir(codigo: string, seq: number, reacao: string): Promise<Falha> {
    const antes = this.conversa(codigo)?.mensagens.find((m) => m.seq === seq);
    if (!antes) return null;
    const minha = antes.reacoes.find((r) => r.minha)?.reacao;
    const nova = minha === reacao ? null : reacao;
    const dosOutros = antes.reacoes.filter((r) => !r.minha);
    this.trocar(codigo, {
      ...antes,
      reacoes: nova ? [...dosOutros, { reacao: nova, minha: true }] : dosOutros,
    });
    const falha = await this.gravar(
      codigo,
      this.pedir<Gravada>('PUT', `${API}/${enc(codigo)}/mensagens/${seq}/reacao`, {
        corpo: { reacao: nova },
      }),
      'Não deu para reagir agora. Tente de novo.',
    );
    if (falha) this.trocar(codigo, antes);
    return falha;
  }

  private trocar(codigo: string, m: Mensagem): void {
    this.mudar(codigo, (c) => comMensagem(c, m));
  }

  /** O mesmo, mandado de novo depois de uma falha, leva a mesma chave: se a primeira vez chegou, nada se repete. */
  private mesmaChave(onde: string, corpo: object): string {
    const texto = JSON.stringify(corpo);
    const antes = this.tentativas.get(onde);
    if (antes?.corpo === texto) return antes.chave;
    const chave = chaveNova();
    this.tentativas.set(onde, { corpo: texto, chave });
    return chave;
  }

  private async gravar(codigo: string, pedido: Promise<Gravada>, padrao: string): Promise<Falha> {
    try {
      this.gravou(codigo, await pedido);
      return null;
    } catch (e) {
      if (situacaoDe(e) === 409) void this.abrirConversa(codigo);
      if (situacaoDe(e) === 403) void this.lerContador();
      return falhaDe(e, padrao);
    }
  }

  // ——— Os cartões ———

  /** "Estou junto": quem recebeu o combinado diz que torce (ou deixa de dizer). */
  estouJunto(codigo: string, c: Combinado, junto: boolean): Promise<Falha> {
    this.comCombinadoNaTela(codigo, { ...c, junto });
    return this.gravar(
      codigo,
      this.pedir<Gravada>('PUT', `${API}/combinados/${enc(c.id)}/junto`, { corpo: { junto } }),
      'Não deu para marcar agora. Tente de novo.',
    ).then((falha) => {
      if (falha) this.comCombinadoNaTela(codigo, c);
      return falha;
    });
  }

  private comCombinadoNaTela(codigo: string, c: Combinado): void {
    this.mudar(codigo, (x) => ({
      ...x,
      mensagens: x.mensagens.map((m) => comCombinado(m, c)),
      combinados: combinadosCom(x.combinados, c),
    }));
  }

  /** Conta como foi o seu combinado (ou remarca). */
  async contarComoFoi(codigo: string, id: string, r: RespostaDoCombinado): Promise<Falha> {
    const falha = await this.gravar(
      codigo,
      this.pedir<Gravada>('POST', `${API}/combinados/${enc(id)}/resposta`, {
        corpo: { chave: this.mesmaChave(id, r), ...r, fuso: fusoDoAparelho() },
      }),
      'Não deu para guardar agora. O que você escreveu continua aqui: tente de novo.',
    );
    if (!falha) {
      this.tentativas.delete(id);
      this.hojeEm = Date.now();
      this.hojeDoServidor.update((h) => h.filter((x) => x.combinado.id !== id));
    }
    return falha;
  }

  /** Foi perguntar a um colega como foi o combinado de hoje. */
  jaPerguntei(id: string): void {
    this.perguntados.update((p) => [...p.filter((x) => x !== id), id].slice(-20));
    this.guardarNoAparelho(JA_PERGUNTEI, this.perguntados().join(','));
  }

  responderOlhares(codigo: string, id: string, texto: string): Promise<Falha> {
    return this.gravar(
      codigo,
      this.pedir<Gravada>('POST', `${API}/olhares/${enc(id)}/resposta`, { corpo: { texto } }),
      'Não deu para enviar agora. O que você escreveu continua aqui: tente de novo.',
    );
  }

  /** A "pergunta para começar" do conteúdo: a sugestão dos dois olhares. */
  async perguntaDe(conteudo: string): Promise<string | null> {
    try {
      const r = await this.pedir<{ pergunta: string | null }>('GET', `${API}/pergunta`, {
        params: new HttpParams().set('conteudo', conteudo),
      });
      return r.pergunta?.trim() || null;
    } catch {
      return null;
    }
  }

  // ——— Pedidos ———

  async aceitar(codigo: string): Promise<Falha> {
    const saiu = Date.now();
    try {
      const c = await this.pedir<Conversa>('POST', `${API}/${enc(codigo)}/aceitar`, { corpo: {} });
      this.guardarConversa(codigo, c, saiu);
      this.mudarItem(codigo, () => ({ situacao: 'aceita', naoLidas: 0 }));
      this.recontar();
      return null;
    } catch (e) {
      // O pedido saiu de lá enquanto a tela estava aberta (quem mandou apagou): ela mostra como ficou.
      if ([404, 409].includes(situacaoDe(e))) void this.abrirConversa(codigo);
      return falhaDe(e, 'Não deu para aceitar agora. Confira a internet e tente de novo.');
    }
  }

  async recusar(codigo: string): Promise<Falha> {
    try {
      await this.pedir('POST', `${API}/${enc(codigo)}/recusar`, { corpo: {} });
      this.sairDaMemoria(codigo);
      this.recontar();
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para recusar agora. Confira a internet e tente de novo.');
    }
  }

  /** O pedido respondido já podia estar fora do número (abrir tira): quem conta é o servidor. */
  private recontar(): void {
    void this.lerContador();
    this.avisarAsAbas();
  }

  /** O que dá para fazer com alguém agora (o botão do perfil). */
  situacaoCom(codigo: string): Promise<SituacaoComAlguem> {
    return this.pedir<SituacaoComAlguem>('GET', `${API}/${enc(codigo)}/situacao`);
  }

  // ——— As escolhas de cada conversa ———

  silenciar(codigo: string, silenciada: boolean): Promise<Falha> {
    return this.escolher(
      codigo,
      { silenciada },
      silenciada
        ? 'Conversa silenciada: ela não avisa mais você.'
        : 'Os avisos desta conversa voltaram.',
    );
  }

  fixar(codigo: string, fixada: boolean): Promise<Falha> {
    return this.escolher(
      codigo,
      { fixada },
      fixada ? 'Conversa fixada no alto da lista.' : 'Conversa solta da lista.',
    );
  }

  arquivar(codigo: string, arquivada: boolean): Promise<Falha> {
    return this.escolher(
      codigo,
      { arquivada },
      arquivada ? 'Conversa arquivada.' : 'A conversa voltou para a lista.',
      () => void this.arquivar(codigo, !arquivada),
    );
  }

  async marcarNaoLida(codigo: string): Promise<Falha> {
    const marcadaNaoLida = !!this.item(codigo)?.marcadaNaoLida;
    this.mudarItem(codigo, () => ({ marcadaNaoLida: true }));
    try {
      const i = await this.pedir<Item>('PUT', `${API}/${enc(codigo)}/opcoes`, {
        corpo: { naoLida: true },
      });
      this.receberEscolha(codigo, i);
      void this.lerContador();
      this.avisarAsAbas();
      return null;
    } catch (e) {
      this.mudarItem(codigo, () => ({ marcadaNaoLida }));
      return falhaDe(e, 'Não deu para marcar agora. Tente de novo.');
    }
  }

  private async escolher(
    codigo: string,
    mudanca: Partial<Pick<Item, 'silenciada' | 'fixada' | 'arquivada'>>,
    recado: string,
    desfazer: (() => void) | null = null,
  ): Promise<Falha> {
    // Se o servidor recusar, volta só o que esta escolha mudou: a conversa pode ter andado enquanto isso.
    const volta = (x: Item | ConversaNaTela | null) =>
      x && soAsChaves(x, Object.keys(mudanca) as (keyof typeof mudanca)[]);
    const [doItem, daConversa] = [volta(this.item(codigo)), volta(this.conversa(codigo))];
    this.mudarItem(codigo, () => mudanca);
    this.mudar(codigo, (c) => ({ ...c, ...mudanca }));
    try {
      const i = await this.pedir<Item>('PUT', `${API}/${enc(codigo)}/opcoes`, { corpo: mudanca });
      this.receberEscolha(codigo, i);
      this.dizer(recado, desfazer && { nome: 'Desfazer', fazer: desfazer });
      void this.lerContador();
      this.avisarAsAbas();
      return null;
    } catch (e) {
      this.mudarItem(codigo, () => ({ ...doItem }));
      this.mudar(codigo, (c) => ({ ...c, ...daConversa }));
      const falha = falhaDe(e, 'Não deu para guardar a sua escolha agora. Tente de novo.');
      this.dizer(falha);
      return falha;
    }
  }

  /** Limpa a conversa só para você: a outra pessoa continua com a dela. */
  async limpar(codigo: string): Promise<Falha> {
    try {
      await this.pedir('DELETE', `${API}/${enc(codigo)}`);
      this.sairDaMemoria(codigo);
      void this.lerContador();
      this.avisarAsAbas();
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para limpar agora. Confira a internet e tente de novo.');
    }
  }

  private sairDaMemoria(codigo: string): void {
    this.tirarItem(codigo);
    this.tirarDaMemoria(codigo);
  }

  /** Nada da conversa fica por aqui: nem o que ainda não saiu, nem o rascunho. */
  private tirarDaMemoria(codigo: string): void {
    for (const m of this.conversa(codigo)?.saindo ?? []) this.corpos.delete(m.chave);
    this.deAntes = this.deAntes.filter((s) => s.codigo !== codigo);
    clearTimeout(this.rascunhos.get(codigo));
    for (const mapa of [
      this.rascunhos,
      this.rascunhoEm,
      this.faltam,
      this.porContar,
      this.leituras,
    ])
      mapa.delete(codigo);
    this.porGuardar.delete(codigo);
    this.paradas.delete(codigo);
    this.abertas.update((m) => {
      const n = new Map(m);
      n.delete(codigo);
      return n;
    });
  }

  /** Bloqueia ou desbloqueia: vale para as mensagens e para a comunidade. */
  async bloquear(codigo: string, bloqueado: boolean): Promise<Falha> {
    try {
      await this.pedir('PUT', `${API_DO_BLOQUEIO}/${enc(codigo)}/bloqueio`, {
        corpo: { bloqueado },
      });
    } catch (e) {
      return falhaDe(
        e,
        `Não deu para ${bloqueado ? 'bloquear' : 'desbloquear'} agora. Confira a internet e tente de novo.`,
      );
    }
    this.bloqueio.set({ codigo });
    await Promise.all([
      this.conversa(codigo) || this.naTela() === codigo ? this.abrirConversa(codigo) : null,
      this.carregada() ? this.carregar(true) : this.lerContador(),
    ]);
    this.avisarAsAbas();
    return null;
  }

  /** Denuncia as mensagens escolhidas: a equipe só lê o que a pessoa marcou. */
  async denunciar(
    codigo: string,
    dados: { motivo: MotivoDaDenuncia; nota: string; mensagens: number[]; bloquear: boolean },
  ): Promise<Falha> {
    try {
      await this.pedir('POST', `${API}/${enc(codigo)}/denuncias`, {
        corpo: { ...dados, nota: dados.nota.trim() || null },
      });
      if (dados.bloquear) {
        this.bloqueio.set({ codigo });
        await this.abrirConversa(codigo);
        void this.carregar(true);
      }
      return null;
    } catch (e) {
      return falhaDe(
        e,
        'Não deu para enviar a denúncia agora. Confira a internet e tente de novo.',
      );
    }
  }

  // ——— Rascunhos ———

  /** O que a pessoa escreveu e não mandou: fica no servidor (passa do celular para o computador). */
  guardarRascunho(codigo: string, texto: string): void {
    const c = this.conversa(codigo);
    if (!c) return;
    const limpo = texto.trim() ? texto : '';
    if ((c.rascunho ?? '') === limpo) return;
    this.rascunhoEm.set(codigo, Date.now());
    this.porGuardar.add(codigo);
    this.mudar(codigo, (x) => ({ ...x, rascunho: limpo || null }));
    this.mudarItem(codigo, () => ({ rascunho: limpo || null }));
    clearTimeout(this.rascunhos.get(codigo));
    this.rascunhos.set(
      codigo,
      setTimeout(() => void this.salvarRascunho(codigo), limpo ? ESPERA_DO_RASCUNHO : 0),
    );
  }

  /** Um por vez em cada conversa: se a pessoa escreveu mais enquanto este ia, o texto novo vai logo depois. */
  private async salvarRascunho(codigo: string): Promise<void> {
    clearTimeout(this.rascunhos.get(codigo));
    this.rascunhos.delete(codigo);
    if (this.guardandoAgora.has(codigo)) return;
    this.guardandoAgora.add(codigo);
    try {
      for (let guardado: string | null = null; ;) {
        const texto = this.conversa(codigo)?.rascunho ?? '';
        if (!this.conversa(codigo) || texto === guardado) break;
        await this.pedir('PUT', `${API}/${enc(codigo)}/rascunho`, {
          corpo: { texto },
          ateOFim: true,
        });
        guardado = texto;
        if ((this.conversa(codigo)?.rascunho ?? '') === texto) {
          this.porGuardar.delete(codigo);
          this.rascunhoEm.set(codigo, Date.now());
        } else if (this.rascunhos.has(codigo)) break;
      }
    } catch (e) {
      // Sem internet ou sem sessão, ele continua por guardar: vai quando uma delas voltar.
      const vaiDepois = passageira(e) || [401, RAPIDO_DEMAIS].includes(situacaoDe(e));
      if (!vaiDepois) this.porGuardar.delete(codigo);
    }
    this.guardandoAgora.delete(codigo);
  }

  private osPorGuardar(): [string, string][] {
    return [...this.porGuardar].flatMap((codigo): [string, string][] => {
      const c = this.conversa(codigo);
      return c ? [[codigo, c.rascunho ?? '']] : [];
    });
  }

  /** A conta ou o portal está saindo da tela: o que falta guardar vai já, sem esperar a vez. */
  private levarOsRascunhos(): Promise<unknown> {
    return Promise.allSettled(
      this.osPorGuardar().map(([codigo, texto]) =>
        firstValueFrom(
          this.http.put(`${API}/${enc(codigo)}/rascunho`, { texto }, { keepalive: true }),
        ),
      ),
    );
  }

  /** Outra conta neste aparelho não encontra o que a anterior começou a escrever. */
  private esquecerOQueEscreveu(): void {
    this.deAntes = [];
    this.rascunhosDeAntes.clear();
    this.porTerminar.esquecerTudo();
    try {
      const s = this.janela.sessionStorage;
      s.removeItem(SAINDO_NO_APARELHO);
      for (const k of Object.keys(s)) if (k.startsWith(PEDIDO_NO_APARELHO)) s.removeItem(k);
    } catch {
      // Navegação privada: não havia nada guardado.
    }
  }

  private lerDaAba(chave: string): string | null {
    try {
      return this.janela.sessionStorage.getItem(chave);
    } catch {
      return null;
    }
  }

  private guardarNaAba(chave: string, valor: string | null): void {
    try {
      if (valor) this.janela.sessionStorage.setItem(chave, valor);
      else this.janela.sessionStorage.removeItem(chave);
    } catch {
      // Sem espaço ou navegação privada: fica só na memória.
    }
  }

  private lerDoAparelho(chave: string): string | null {
    try {
      return this.janela.localStorage.getItem(chave);
    } catch {
      return null;
    }
  }

  private guardarNoAparelho(chave: string, valor: string | null): void {
    try {
      if (valor === null) this.janela.localStorage.removeItem(chave);
      else this.janela.localStorage.setItem(chave, valor);
    } catch {
      // Navegação privada: na próxima visita, o ícone espera a resposta do servidor.
    }
  }

  /** O começo de um pedido fica só nesta aba (ainda não há conversa no servidor). */
  rascunhoDoPedido(codigo: string): string {
    return this.lerDaAba(PEDIDO_NO_APARELHO + codigo) ?? '';
  }

  guardarPedido(codigo: string, texto: string): void {
    this.guardarNaAba(PEDIDO_NO_APARELHO + codigo, texto.trim() ? texto : null);
  }

  // ——— Buscas ———

  paraQuem(tema: string | null, busca: string): Promise<ParaQuem> {
    let params = new HttpParams();
    if (tema) params = params.set('tema', tema);
    if (busca.trim()) params = params.set('busca', busca.trim());
    return this.pedir<ParaQuem>('GET', `${API}/pessoas`, { params });
  }

  /** As pessoas e as mensagens (sem codigo: em todas as conversas). */
  async buscar(q: string, codigo?: string): Promise<ResultadoDaBusca> {
    let params = new HttpParams().set('q', q.trim());
    if (codigo) params = params.set('codigo', codigo);
    const r = await this.pedir<Partial<ResultadoDaBusca>>('GET', `${API}/busca`, { params });
    return { pessoas: r.pessoas ?? [], mensagens: (r.mensagens ?? []) as Achada[] };
  }

  // ——— Os ajustes ———

  async salvarAjustes(
    mudanca: Partial<Pick<Ajustes, 'mostrarLeitura' | 'textoNoAviso' | 'porEmail'>> & {
      ligadas?: boolean;
      aceitoAsRegras?: boolean;
    },
  ): Promise<Falha> {
    const { ligadas, aceitoAsRegras, ...escolhas } = mudanca;
    const chaves = Object.keys(escolhas) as (keyof typeof escolhas)[];
    const daTela = this.ajustes();
    const antes = daTela && soAsChaves(daTela, chaves);
    const mudar = (so: Partial<Ajustes> | null) => {
      this.ajustesEm = Date.now();
      this.ajustes.update((a) => a && { ...a, ...so });
    };
    // As chaves mudam na hora; ligar e desligar as mensagens espera o servidor (a tela muda inteira).
    mudar(escolhas);
    try {
      const novos = await this.pedir<Ajustes>('PUT', `${API}/ajustes`, { corpo: mudanca });
      // Só o que este pedido mudou: outra chave pode ter mudado enquanto ele ia.
      mudar(soAsChaves(novos, chaves));
      if (ligadas === undefined && !aceitoAsRegras) return null;
      this.ajustes.set(novos);
      // Sem esperar: quem chamou ainda precisa dizer que deu certo, antes de a tela trocar.
      void this.carregar(true);
      const aberta = this.naTela();
      if (aberta && this.conversa(aberta)) void this.abrirConversa(aberta);
      this.avisarAsAbas();
      return null;
    } catch (e) {
      mudar(antes);
      return falhaDe(e, 'Não deu para guardar agora. Confira a internet e tente de novo.');
    }
  }

  // ——— Recados ———

  /** Mostra um recado no pé da tela (e o leitor de tela lê). */
  dizer(texto: string, acao: Recado['acao'] = null): void {
    this.recado.set({ texto, acao });
    this.soltarRecado();
  }

  segurarRecado(): void {
    clearTimeout(this.relogioDoRecado);
  }

  soltarRecado(): void {
    clearTimeout(this.relogioDoRecado);
    this.relogioDoRecado = setTimeout(() => this.recado.set(null), TEMPO_DO_RECADO);
  }

  /** O mesmo aviso duas vezes seguidas também é lido: alterna um espaço no fim. */
  anunciar(texto: string): void {
    this.alternada = !this.alternada;
    this.anuncio.set(this.alternada ? texto : `${texto} `);
  }
}

/** Um objeto só com estas chaves. */
function soAsChaves<T, K extends keyof T>(de: T, chaves: K[]): Pick<T, K> {
  return Object.fromEntries(chaves.map((k) => [k, de[k]])) as Pick<T, K>;
}

/** Apagaram uma aula que não está entre as mensagens da tela: só o servidor sabe como fica a lista de aulas de vocês. */
function levavaUmaAula(m: Mensagem, naTela: Mensagem[]): boolean {
  const comAula = m.tipo === 'trecho' || m.tipo === 'olhares';
  return m.apagada && comAula && !naTela.some((x) => x.seq === m.seq);
}

/**
 * A conversa que chegou com o que a tela já tinha: as mensagens mais antigas, sem buraco no meio, e as que estão saindo.
 * Uma leitura que demorou (de uma versão menor) só completa: o que a tela já sabe é mais novo.
 */
function juntar(antes: ConversaNaTela | null, nova: Conversa, doZero: boolean): ConversaNaTela {
  const daTela = antes && !doZero ? antes : null;
  const tela = daTela?.mensagens ?? [];
  const primeira = nova.mensagens[0]?.seq ?? 0;
  const ultima = nova.mensagens[nova.mensagens.length - 1]?.seq ?? 0;
  const atrasada = daTela && nova.versao < daTela.versao ? daTela : null;
  let vieram: Mensagem[] = nova.mensagens;
  if (atrasada) {
    const porSeq = new Map(tela.map((m) => [m.seq, m]));
    vieram = [
      ...nova.mensagens.map((m) => porSeq.get(m.seq) ?? m),
      ...tela.filter((m) => m.seq > ultima),
    ];
  }
  const semBuraco = nova.temAntes && (tela[tela.length - 1]?.seq ?? 0) >= primeira - 1;
  const antigas = semBuraco ? tela.filter((m) => m.seq < primeira) : [];
  const mensagens = [...antigas, ...vieram];
  const chaves = new Set(mensagens.map((m) => m.chave));
  return {
    ...nova,
    ...(atrasada &&
      soAsChaves(atrasada, [
        'situacao',
        'impedimento',
        'frase',
        'recebe',
        'bloqueada',
        'combinados',
        'aulas',
      ])),
    mensagens,
    temAntes: antigas.length && daTela ? daTela.temAntes : nova.temAntes,
    lidaAte: Math.max(antes?.lidaAte ?? 0, nova.lidaAte),
    lidaPelaOutra:
      nova.lidaPelaOutra === null ? null : Math.max(antes?.lidaPelaOutra ?? 0, nova.lidaPelaOutra),
    saindo: (antes?.saindo ?? []).filter((m) => !chaves.has(m.chave)),
  };
}
