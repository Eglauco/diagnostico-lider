import { computed, signal, type WritableSignal } from '@angular/core';

import type { ImagemReduzida } from '../../compartilhado/reduzir-imagem';
import { aberto, estadoDaqui, mensagemDaqui } from './regras-do-suporte';
import type { ContextoDoPedido, Conversa, Estado, Mensagem } from './tipos-do-suporte';

/** Uma mensagem que o servidor ainda não confirmou. */
export interface Saindo {
  /** A mesma em toda tentativa: repetir não manda duas vezes. */
  chave: string;
  texto: string | null;
  imagem: (ImagemReduzida & { previa: string }) | null;
  em: string;
  /** esperando: a internet (ou o servidor) não respondeu, e ela sai sozinha quando voltar. */
  estado: 'enviando' | 'esperando' | 'falhou';
  /** Por que não saiu. */
  falha: string | null;
}

/** O que vai com a primeira mensagem, até o servidor dar o número. */
export interface Abertura {
  chave: string;
  assunto: number | null;
  contexto: ContextoDoPedido | null;
}

/**
 * Um atendimento nesta aba: o que o servidor contou e o que ainda está saindo. Nasce sem número (0) quando a pessoa manda a
 * primeira mensagem, e a tela continua a mesma quando o servidor responde com ele.
 */
export class AtendimentoNaTela {
  readonly id: WritableSignal<number>;
  readonly estado = signal<Estado | null>(null);
  readonly mensagens = signal<readonly Mensagem[]>([]);
  readonly saindo = signal<readonly Saindo[]>([]);
  /** As mensagens já vieram (a barra do portal só conhece o estado). */
  readonly lido = signal(false);
  /** Por que não abriu. */
  readonly falha = signal<string | null>(null);
  /** Não existe, ou é de outra conta. */
  readonly sumiu = signal(false);
  /** O que está sendo feito agora: um botão por vez. */
  readonly fazendo = signal<string | null>(null);

  /** Ainda sem resposta do servidor também vale: a pessoa já pode escrever a próxima. */
  readonly aberto = computed(() => (this.estado() ? aberto(this.estado()) : !this.falha()));

  /** Só enquanto não tem número. */
  abertura: Abertura | null = null;
  buscando: Promise<void> | null = null;
  buscarDeNovo = false;
  mandando = false;
  /** Até onde esta aba já contou que leu. */
  contouAte = 0;
  /** Leu até aqui, e o servidor ainda não sabe: a internet caiu bem na hora. */
  porContar = 0;
  /** Até onde o que chegou já foi avisado (nulo: esta aba ainda não sabe o que há nele). */
  tocouAte: number | null = null;
  /** Quando esta aba soube dele pela última vez. */
  soubeEm = 0;
  /** Quando a linha contou alguma coisa daqui pela última vez. */
  private avisadoEm = 0;

  /** mudouASaida: o que ainda não saiu fica guardado na aba. */
  constructor(
    id = 0,
    private readonly mudouASaida: () => void = () => undefined,
  ) {
    this.id = signal(id);
  }

  /** O número da última mensagem que a tela tem: o servidor manda só as de depois. */
  get ultima(): number {
    return this.mensagens().at(-1)?.seq ?? 0;
  }

  /** O que a linha avisou. Falso: faltou alguma mensagem antes destas, e é preciso buscar. */
  avisou(e: Estado, novas: readonly Mensagem[]): boolean {
    this.avisadoEm = Date.now();
    this.porEstado(e);
    // Com a primeira leitura a caminho, é ela que confere se faltou alguma.
    if (!this.lido()) return true;
    const seguidas = !novas.length || novas[0].seq <= this.ultima + 1;
    if (seguidas) this.juntar(novas);
    return seguidas && this.ultima >= e.ultimaSeq;
  }

  /** O que um pedido trouxe. saiu: quando ele foi feito (o que a linha contou depois disso é mais novo). */
  receber(r: Conversa, saiu: number): void {
    this.receberEstado(r.estado, saiu);
    this.juntar(r.mensagens);
    this.lido.set(true);
    this.falha.set(null);
    this.sumiu.set(false);
  }

  receberEstado(e: Estado, saiu: number): void {
    const antes = this.estado();
    if (antes && e.versao === antes.versao && saiu < this.avisadoEm) return;
    this.porEstado(e);
  }

  /** Uma resposta que demorou não leva nada para trás. */
  private porEstado(e: Estado): void {
    this.soubeEm = Date.now();
    const antes = this.estado();
    if (antes && e.versao < antes.versao) return;
    // O que ela já leu e o servidor ainda não sabe (a leitura está a caminho, ou espera a internet) continua lido.
    const lida = Math.max(e.lidaPorMim, this.contouAte, this.porContar);
    const lidas = this.mensagens().filter(
      (m) => m.de === 'equipe' && m.seq > e.lidaPorMim && m.seq <= lida,
    ).length;
    this.estado.set({
      ...estadoDaqui(e),
      lidaPorMim: lida,
      novas: Math.max(0, e.novas - lidas),
    });
  }

  private juntar(novas: readonly Mensagem[]): void {
    if (!novas.length) return;
    const porSeq = new Map(this.mensagens().map((m) => [m.seq, m]));
    for (const m of novas) porSeq.set(m.seq, mensagemDaqui(m));
    this.mensagens.set([...porSeq.values()].sort((a, b) => a.seq - b.seq));
    const chegaram = new Set(novas.map((m) => m.chave));
    this.tirar((m) => chegaram.has(m.chave));
  }

  // ——— O que ainda não saiu ———

  mudarASaida(como: (l: readonly Saindo[]) => readonly Saindo[]): void {
    this.saindo.update(como);
    this.mudouASaida();
  }

  /** Tira da fila de saída (e solta a prévia da imagem). */
  tirar(quais: (m: Saindo) => boolean): void {
    const saem = this.saindo().filter(quais);
    if (!saem.length) return;
    soltarPrevias(saem);
    this.mudarASaida((l) => l.filter((m) => !saem.includes(m)));
  }

  /** A memória vai embora. O que não saiu continua guardado na aba. */
  soltar(): void {
    soltarPrevias(this.saindo());
    this.saindo.set([]);
  }

  // ——— O número ———

  /** O que se sabia era de outro, que terminou bem no meio do caminho: não serve a este. */
  recomecar(): void {
    this.estado.set(null);
    this.mensagens.set([]);
    this.lido.set(false);
    this.contouAte = this.porContar = this.avisadoEm = 0;
    this.tocouAte = null;
  }

  /** Os dois eram o mesmo atendimento: este fica com o que o outro já tinha. */
  herdar(outro: AtendimentoNaTela): void {
    this.estado.set(outro.estado());
    this.mensagens.set(outro.mensagens());
    this.lido.set(outro.lido());
    this.saindo.set([...outro.saindo(), ...this.saindo()]);
    outro.saindo.set([]);
    this.contouAte = outro.contouAte;
    this.porContar = outro.porContar;
    this.tocouAte = outro.tocouAte;
    this.avisadoEm = outro.avisadoEm;
  }
}

function soltarPrevias(quais: readonly Saindo[]): void {
  for (const m of quais) if (m.imagem) URL.revokeObjectURL(m.imagem.previa);
}
