import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { Assinatura } from '../../compartilhado/fila-de-perguntas';
import { ContaPortal } from '../conta/conta-portal';
import type { Membro } from './dados-da-comunidade';
import { falhaDe } from './falhas-da-comunidade';

const API = '/api/portal/comunidade';
const enc = encodeURIComponent;

/** Até onde vai uma pergunta (a mesma conta do servidor: TEXTO_DA_PERGUNTA, em RegrasDaComunidade.java). */
export const LIMITE_DA_PERGUNTA = 600;
/** Quantas perguntas cabem numa conversa, com as do "Perguntar de novo" (PERGUNTAS_POR_CONVERSA, no servidor). */
export const PERGUNTAS_POR_CONVERSA = 10;

/** Quem responde: o mentor da aula ou a equipe da plataforma (sem mentor com acesso, ou porque ele passou para ela). */
export type DestinoDaPergunta = 'MENTOR' | 'EQUIPE';
/** Quem vê o seu nome numa pergunta ao mentor. */
export type QuemVeONome = 'NINGUEM' | 'MENTOR' | 'TODOS';

/** A resposta, assinada pelo mentor ou pela equipe da plataforma. */
export interface RespostaDaAula {
  id: string;
  texto: string;
  respondidaEm: string;
  autor: Assinatura;
  /** Quantos marcaram "Resolveu minha dúvida" (já conta com você, quando marquei). */
  resolveu: number;
  marquei: boolean;
}

/**
 * Uma pergunta como a API manda. sua: foi você quem perguntou. marquei: você marcou "Eu também" (euTambem já conta com
 * você). autor: quem perguntou, só quando a pessoa mostra o nome a todos. continuacoes: o "Perguntar de novo", em ordem.
 */
export interface PerguntaAoMentor {
  id: string;
  texto: string;
  criadoEm: string;
  /** O ponto do vídeo onde a dúvida surgiu, em segundos (o link leva o vídeo até ali). */
  noVideo: number | null;
  euTambem: number;
  marquei: boolean;
  sua: boolean;
  resposta: RespostaDaAula | null;
  para: DestinoDaPergunta;
  /** Só você e quem responde veem: as perguntas à equipe de antes do Suporte. */
  particular: boolean;
  /** O mentor passou para a equipe (ou a equipe, para o mentor). */
  passada: boolean;
  /** A sua escolha (nula nas perguntas dos colegas). */
  quemVeONome: QuemVeONome | null;
  autor: Membro | null;
  continuacoes: PerguntaAoMentor[];
}

/** Uma pergunta sua, com a aula em que você a fez (nula nas feitas à equipe fora de uma aula). */
export interface MinhaPergunta extends PerguntaAoMentor {
  conteudo: string | null;
  aula: string | null;
  conteudoNome: string | null;
  aulaNome: string | null;
}

/** Uma pergunta ao mentor da aula. Falar com a equipe é no Suporte. */
export interface NovaPergunta {
  conteudo: string;
  aula: string;
  texto: string;
  noVideo: number | null;
  quemVeONome: QuemVeONome;
}

/** Como está a leitura das perguntas de uma aula. */
export type LeituraDasPerguntas =
  | { estado: 'lendo' }
  | {
      estado: 'pronta';
      perguntas: PerguntaAoMentor[];
      /** Um mentor deste conteúdo entra na plataforma (sem isso, a equipe responde por ele). */
      mentorResponde: boolean;
      /** Você ensina este conteúdo: as perguntas chegam na sua tela, "Perguntas das aulas". */
      suaAula: boolean;
    }
  | { estado: 'falhou'; erro: string };

function chaveDa(conteudo: string, aula: string): string {
  return `${conteudo}|${aula}`;
}

/**
 * As perguntas das aulas no Portal do Líder (/api/portal/comunidade/perguntas): as feitas ao mentor ficam em cada aula, e
 * todos que assistem leem (com o nome de quem perguntou só se a pessoa quiser); as feitas à equipe, antes do Suporte, são só
 * de quem perguntou. O líder pergunta, pergunta de novo, marca "Eu também" e "Resolveu minha dúvida" (mudam na hora e voltam
 * atrás se o servidor recusar) e exclui a sua enquanto não há resposta. A equipe do painel só lê. O player, a gaveta das
 * perguntas e "Minhas perguntas" dividem as mesmas leituras: mudar numa atualiza as outras.
 */
@Service()
export class PerguntasDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);

  private readonly leituras = signal<ReadonlyMap<string, LeituraDasPerguntas>>(new Map());
  private readonly pedidos = new Map<string, Promise<void>>();
  private readonly emVoo = new Set<string>();

  /** As suas perguntas, de todas as aulas e as feitas à equipe (nulo: ainda não leu). */
  readonly minhas = signal<MinhaPergunta[] | null>(null);

  /** Perguntar e marcar: o líder e o mentor (a equipe do painel só lê). */
  readonly podeEscrever = computed(
    () => this.conta.mentor() !== null || (this.conta.lider() && !this.conta.equipe()),
  );
  /** A equipe do painel lê as perguntas, mas não pergunta nem marca. */
  readonly somenteLeitura = computed(() => this.conta.equipe() && !this.podeEscrever());

  /** A leitura das perguntas de uma aula (nula: ninguém pediu ainda). */
  leitura(conteudo: string, aula: string): LeituraDasPerguntas | null {
    return this.leituras().get(chaveDa(conteudo, aula)) ?? null;
  }

  /** As perguntas de uma aula, se já chegaram. */
  perguntas(conteudo: string, aula: string): PerguntaAoMentor[] | null {
    const l = this.leitura(conteudo, aula);
    return l?.estado === 'pronta' ? l.perguntas : null;
  }

  /**
   * Lê as perguntas de uma aula (as mais marcadas e as respondidas primeiro; depois as mais novas). Sem `forcar`, só a
   * primeira vez (ou depois de uma falha); com ela, lê de novo sem tirar da tela as que já estão.
   */
  carregar(conteudo: string, aula: string, forcar = false): Promise<void> {
    const chave = chaveDa(conteudo, aula);
    const pedido = this.pedidos.get(chave);
    if (pedido) return pedido;
    const atual = this.leituras().get(chave);
    if (!forcar && atual && atual.estado !== 'falhou') return Promise.resolve();
    if (atual?.estado !== 'pronta') this.guardar(chave, { estado: 'lendo' });
    const novo = firstValueFrom(
      this.http.get<{
        perguntas?: PerguntaAoMentor[];
        mentorResponde?: boolean;
        suaAula?: boolean;
      }>(`${API}/perguntas`, {
        params: new HttpParams().set('conteudo', conteudo).set('aula', aula),
      }),
    )
      .then((r) =>
        this.guardar(chave, {
          estado: 'pronta',
          perguntas: r.perguntas ?? [],
          mentorResponde: r.mentorResponde ?? false,
          suaAula: r.suaAula ?? false,
        }),
      )
      .catch((e: unknown) => {
        // Uma falha ao ler de novo não tira da tela as perguntas que já estavam.
        if (this.leituras().get(chave)?.estado === 'pronta') return;
        this.guardar(chave, {
          estado: 'falhou',
          erro: falhaDe(
            e,
            'Não deu para abrir as perguntas desta aula. Confira a internet e tente de novo.',
          ),
        });
      })
      .finally(() => this.pedidos.delete(chave));
    this.pedidos.set(chave, novo);
    return novo;
  }

  /** Lê as suas perguntas de todas as aulas (as que estão na tela ficam enquanto as novas chegam). */
  async lerMinhas(): Promise<void> {
    const r = await firstValueFrom(
      this.http.get<{ perguntas?: MinhaPergunta[] }>(`${API}/minhas-perguntas`),
    );
    this.minhas.set(r.perguntas ?? []);
  }

  /** Manda a pergunta: ela entra no alto da lista da aula e das suas. Devolve a falha (nula: enviada). */
  async perguntar(nova: NovaPergunta): Promise<string | null> {
    try {
      const p = await firstValueFrom(this.http.post<PerguntaAoMentor>(`${API}/perguntas`, nova));
      const chave = chaveDa(nova.conteudo, nova.aula);
      const atual = this.leituras().get(chave);
      if (atual?.estado === 'pronta') {
        this.guardar(chave, {
          ...atual,
          perguntas: [p, ...atual.perguntas.filter((x) => x.id !== p.id)],
        });
      } else {
        void this.carregar(nova.conteudo, nova.aula, true);
      }
      if (this.minhas()) void this.lerMinhas().catch(() => undefined);
      return null;
    } catch (e) {
      return falhaDe(
        e,
        'Não deu para enviar a sua pergunta. O texto continua no campo: tente de novo.',
        'texto',
      );
    }
  }

  /** "Perguntar de novo": continua a conversa com quem respondeu. */
  async deNovo(id: string, texto: string): Promise<string | null> {
    try {
      this.trocarConversa(
        await firstValueFrom(
          this.http.post<PerguntaAoMentor>(`${API}/perguntas/${enc(id)}/de-novo`, {
            texto,
            noVideo: null,
          }),
        ),
      );
      return null;
    } catch (e) {
      return falhaDe(
        e,
        'Não deu para enviar agora. O texto continua no campo: tente de novo.',
        'texto',
      );
    }
  }

  /** Muda quem vê o seu nome na conversa inteira (vale na hora, também no que já foi respondido). */
  async mostrarNome(id: string, quemVeONome: QuemVeONome): Promise<string | null> {
    try {
      this.trocarConversa(
        await firstValueFrom(
          this.http.put<PerguntaAoMentor>(`${API}/perguntas/${enc(id)}/nome`, { quemVeONome }),
        ),
      );
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para mudar agora. Confira a internet e tente de novo.');
    }
  }

  /** "Eu também" numa pergunta de outra pessoa: muda na hora e volta atrás se o servidor recusar. */
  async alternarEuTambem(p: PerguntaAoMentor): Promise<string | null> {
    const chave = `p${p.id}`;
    if (p.sua || this.emVoo.has(chave)) return null;
    this.emVoo.add(chave);
    const marcado = !p.marquei;
    const antes = { marquei: p.marquei, euTambem: p.euTambem };
    this.mudarPergunta(p.id, {
      marquei: marcado,
      euTambem: Math.max(0, p.euTambem + (marcado ? 1 : -1)),
    });
    try {
      const r = await firstValueFrom(
        this.http.put<{ euTambem: number; marquei: boolean }>(
          `${API}/perguntas/${enc(p.id)}/eu-tambem`,
          { marcado },
        ),
      );
      this.mudarPergunta(p.id, { marquei: r.marquei, euTambem: r.euTambem });
      return null;
    } catch (e) {
      this.mudarPergunta(p.id, antes);
      return falhaDe(e, 'Não deu para marcar agora. Confira a internet e tente de novo.');
    } finally {
      this.emVoo.delete(chave);
    }
  }

  /** "Resolveu minha dúvida" numa resposta: muda na hora e volta atrás se o servidor recusar. */
  async alternarResolveu(r: RespostaDaAula): Promise<string | null> {
    const chave = `r${r.id}`;
    if (this.emVoo.has(chave)) return null;
    this.emVoo.add(chave);
    const marcado = !r.marquei;
    const antes = { marquei: r.marquei, resolveu: r.resolveu };
    this.mudarResposta(r.id, {
      marquei: marcado,
      resolveu: Math.max(0, r.resolveu + (marcado ? 1 : -1)),
    });
    try {
      const f = await firstValueFrom(
        this.http.put<{ resolveu: number; marquei: boolean }>(
          `${API}/respostas-das-aulas/${enc(r.id)}/resolveu`,
          { marcado },
        ),
      );
      this.mudarResposta(r.id, { marquei: f.marquei, resolveu: f.resolveu });
      return null;
    } catch (e) {
      this.mudarResposta(r.id, antes);
      return falhaDe(e, 'Não deu para marcar agora. Confira a internet e tente de novo.');
    } finally {
      this.emVoo.delete(chave);
    }
  }

  /** Exclui a sua pergunta (só enquanto não há resposta): ela some da aula. */
  async excluir(id: string): Promise<string | null> {
    try {
      await firstValueFrom(this.http.delete(`${API}/perguntas/${enc(id)}`));
      this.emTodas((p) =>
        p.id === id ? null : { ...p, continuacoes: p.continuacoes.filter((c) => c.id !== id) },
      );
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para excluir agora. Confira a internet e tente de novo.');
    }
  }

  private guardar(chave: string, leitura: LeituraDasPerguntas): void {
    this.leituras.update((m) => new Map(m).set(chave, leitura));
  }

  /** A conversa inteira como o servidor devolveu, no lugar da que estava. */
  private trocarConversa(nova: PerguntaAoMentor): void {
    this.emTodas((p) => (p.id === nova.id ? { ...p, ...nova } : p));
  }

  private mudarPergunta(id: string, parte: Partial<PerguntaAoMentor>): void {
    this.emTodas((p) => (p.id === id ? { ...p, ...parte } : p));
  }

  private mudarResposta(id: string, parte: Partial<RespostaDaAula>): void {
    const mudar = <P extends PerguntaAoMentor>(p: P): P =>
      p.resposta?.id === id ? { ...p, resposta: { ...p.resposta, ...parte } } : p;
    this.emTodas((p) => ({ ...mudar(p), continuacoes: p.continuacoes.map(mudar) }));
  }

  /** Aplica a mudança em cada conversa das aulas lidas e das suas perguntas (nulo tira a conversa). */
  private emTodas(f: <P extends PerguntaAoMentor>(p: P) => P | null): void {
    const mudar = <P extends PerguntaAoMentor>(lista: P[]): P[] =>
      lista.map((p) => f(p)).filter((p): p is Awaited<P> & P => p !== null);
    this.leituras.update((m) => {
      const n = new Map(m);
      for (const [chave, l] of m) {
        if (l.estado === 'pronta') n.set(chave, { ...l, perguntas: mudar(l.perguntas) });
      }
      return n;
    });
    this.minhas.update((lista) => lista && mudar(lista));
  }
}
