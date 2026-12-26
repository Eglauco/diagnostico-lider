import { signal } from '@angular/core';

/** O servidor dá "oi" a cada 25 s: sem nada nesse tempo, a linha caiu sem avisar (ms). */
const SILENCIO = 60_000;
/** A primeira volta é sorteada até aqui, para mil aparelhos não voltarem no mesmo segundo (ms). */
const PRIMEIRA_VOLTA = 5_000;
const VOLTA_MAIS_LONGA = 30_000;
/** Recusas seguidas sem nunca abrir até desconfiar da sessão (o navegador não conta que foi um 401). */
const RECUSAS = 3;
/** Os códigos do fechamento: a sessão não vale mais, o servidor reiniciou e há linhas demais (os mesmos do servidor). */
const SEM_SESSAO = 1008;
const REINICIOU = 1012;
const LINHAS_DEMAIS = 4008;

export interface QuemEscuta<A extends { t: string }> {
  /** Para onde ligar. Lido a cada tentativa: o que vai no endereço pode mudar. */
  endereco: () => string;
  /** Chegou um aviso. */
  recebeu: (aviso: A) => void;
  /** A linha abriu (a primeira vez também): o que aconteceu até agora precisa ser buscado. */
  abriu: () => void;
  /** Confere a sessão com o servidor: falso quando ela acabou (a linha não tenta mais). */
  sessaoVale: () => Promise<boolean>;
  /** Volta mais depressa ao cair, sem esperar até 5 s: para a equipe do Suporte, que são poucas pessoas. */
  comPressa?: boolean;
}

/**
 * Uma linha aberta com o servidor (WebSocket), que só avisa: o que grava vai sempre pela API. Cada aba tem a sua. Ela cai e
 * volta sozinha: a primeira volta em até 5 s sorteados e depois dobrando até 30 s; ao voltar a internet ou a aba, na hora.
 * Fecha ao sair da página (o navegador guarda a página pronta para o voltar) e reabre quando ela volta. Com linhas demais da
 * mesma pessoa, o servidor fecha a mais antiga, e ela só volta quando a aba for vista de novo. Sem linha, quem escuta consulta
 * de tempos em tempos.
 */
export class LinhaAoVivo<A extends { t: string }> {
  /** A linha está aberta: não é preciso consultar. */
  readonly aberta = signal(false);

  private readonly documento: Document;
  private readonly janela: Window;

  private quem: QuemEscuta<A> | null = null;
  private soquete: WebSocket | null = null;
  private espera: ReturnType<typeof setTimeout> | undefined;
  private vigia: ReturnType<typeof setTimeout> | undefined;
  private tentativas = 0;
  private recusas = 0;
  private ultimoSinal = 0;

  constructor(documento: Document) {
    this.documento = documento;
    this.janela = documento.defaultView!;
  }

  private readonly saiu = () => this.fechar();
  private readonly voltouAPagina = (e: PageTransitionEvent) => {
    if (e.persisted) this.abrirJa();
  };
  private readonly internetVoltou = () => this.abrirJa();
  private readonly mudouAVista = () => {
    if (this.documento.visibilityState !== 'visible') return;
    // O navegador atrasa os relógios das abas escondidas: ao voltar, confere se a linha ainda está viva.
    if (this.soquete && Date.now() - this.ultimoSinal > SILENCIO) this.fechar();
    if (!this.soquete) this.abrirJa();
  };

  ligar(quem: QuemEscuta<A>): void {
    if (this.quem) return;
    this.quem = quem;
    this.tentativas = 0;
    this.recusas = 0;
    this.janela.addEventListener('pagehide', this.saiu);
    this.janela.addEventListener('pageshow', this.voltouAPagina);
    this.janela.addEventListener('online', this.internetVoltou);
    this.documento.addEventListener('visibilitychange', this.mudouAVista);
    this.abrir();
  }

  desligar(): void {
    if (!this.quem) return;
    this.quem = null;
    this.janela.removeEventListener('pagehide', this.saiu);
    this.janela.removeEventListener('pageshow', this.voltouAPagina);
    this.janela.removeEventListener('online', this.internetVoltou);
    this.documento.removeEventListener('visibilitychange', this.mudouAVista);
    this.fechar();
  }

  /** Conta uma coisa que só passa ("digitando", "aqui"). Sem linha, ninguém fica sabendo, e tudo bem. */
  dizer(o_que: { t: string } & Record<string, unknown>): void {
    if (this.soquete?.readyState === WebSocket.OPEN) this.soquete.send(JSON.stringify(o_que));
  }

  private abrirJa(): void {
    if (!this.quem || this.soquete) return;
    this.tentativas = 0;
    this.abrir();
  }

  private abrir(): void {
    clearTimeout(this.espera);
    if (!this.quem || this.soquete) return;
    const { protocol, host } = this.janela.location;
    let soquete: WebSocket;
    try {
      soquete = new WebSocket(
        `${protocol === 'https:' ? 'wss' : 'ws'}://${host}${this.quem.endereco()}`,
      );
    } catch {
      this.agendar();
      return;
    }
    this.soquete = soquete;
    let abriu = false;
    soquete.onopen = () => {
      if (soquete !== this.soquete) return;
      abriu = true;
      this.recusas = 0;
      this.sinal();
      this.aberta.set(true);
      this.quem?.abriu();
    };
    soquete.onmessage = (e: MessageEvent<unknown>) => {
      if (soquete !== this.soquete) return;
      this.sinal();
      const aviso = lerAviso<A>(e.data);
      if (!aviso) return;
      if (aviso.t === 'oi') this.tentativas = 0;
      else this.quem?.recebeu(aviso);
    };
    soquete.onclose = (e) => {
      if (soquete !== this.soquete) return;
      this.soquete = null;
      this.aberta.set(false);
      clearTimeout(this.vigia);
      void this.caiu(e.code, abriu);
    };
  }

  private async caiu(codigo: number, tinhaAberto: boolean): Promise<void> {
    // Tentar de novo fecharia a linha de outra aba, que tentaria de novo e fecharia esta.
    if (codigo === LINHAS_DEMAIS) return;
    if (codigo === REINICIOU) {
      this.tentativas = 0;
      // "Já", mas não todos no mesmo instante.
      this.espera = setTimeout(() => this.abrir(), Math.random() * 1_000);
      return;
    }
    if (!tinhaAberto) this.recusas++;
    if (codigo === SEM_SESSAO || this.recusas >= RECUSAS) {
      this.recusas = 0;
      if (!(await this.quem?.sessaoVale())) return;
    }
    this.agendar();
  }

  private agendar(): void {
    if (!this.quem || this.soquete) return;
    const n = this.tentativas++;
    const primeira = this.quem.comPressa ? PRIMEIRA_VOLTA / 5 : PRIMEIRA_VOLTA;
    const teto = Math.min(VOLTA_MAIS_LONGA, primeira * 2 ** n);
    const quando = n === 0 ? Math.random() * teto : teto * (0.75 + Math.random() * 0.25);
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.abrir(), quando);
  }

  /** Chegou algo: o relógio do silêncio recomeça. */
  private sinal(): void {
    this.ultimoSinal = Date.now();
    clearTimeout(this.vigia);
    this.vigia = setTimeout(() => {
      this.fechar();
      this.abrirJa();
    }, SILENCIO);
  }

  private fechar(): void {
    clearTimeout(this.espera);
    clearTimeout(this.vigia);
    const soquete = this.soquete;
    this.soquete = null;
    this.aberta.set(false);
    soquete?.close();
  }
}

function lerAviso<A extends { t: string }>(dado: unknown): A | null {
  if (typeof dado !== 'string') return null;
  try {
    const aviso = JSON.parse(dado) as A | null;
    return aviso && typeof aviso === 'object' && typeof aviso.t === 'string' ? aviso : null;
  } catch {
    return null;
  }
}
