import { HttpClient, HttpParams } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ContaPortal } from '../conta/conta-portal';
import { falhaDe } from './falhas-da-comunidade';

const API = '/api/portal/comunidade';
const enc = encodeURIComponent;

/** A resposta do mentor, guardada na aula. */
export interface RespostaDoMentor {
  texto: string;
  respondidaEm: string;
}

/**
 * Uma pergunta ao mentor como a API manda (GET /perguntas): sem o nome e sem a empresa de quem perguntou. sua: foi você
 * quem perguntou (só você sabe). marquei: você marcou "Eu também" (euTambem já conta com você).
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
  resposta: RespostaDoMentor | null;
}

/** Uma pergunta sua, com a aula em que você a fez (GET /minhas-perguntas). */
export interface MinhaPergunta extends PerguntaAoMentor {
  conteudo: string;
  aula: string;
  conteudoNome: string;
  aulaNome: string;
}

/** Como está a leitura das perguntas de uma aula. */
export type LeituraDasPerguntas =
  | { estado: 'lendo' }
  | { estado: 'pronta'; perguntas: PerguntaAoMentor[] }
  | { estado: 'falhou'; erro: string };

function chaveDa(conteudo: string, aula: string): string {
  return `${conteudo}|${aula}`;
}

/**
 * As perguntas ao mentor do Portal do Líder (/api/portal/comunidade/perguntas): ficam em cada aula, sem o nome de quem
 * perguntou, e todos que assistem a aula leem (de qualquer comunidade). O líder pergunta, marca "Eu também" (muda na hora e
 * volta atrás se o servidor recusar) e exclui a sua enquanto o mentor não respondeu. A equipe do painel só lê. O player
 * (a contagem no botão) e a gaveta das perguntas dividem a mesma leitura de cada aula.
 */
@Service()
export class PerguntasDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);

  private readonly leituras = signal<ReadonlyMap<string, LeituraDasPerguntas>>(new Map());
  private readonly pedidos = new Map<string, Promise<void>>();
  private readonly emVoo = new Set<string>();

  /** A equipe do painel lê as perguntas, mas não pergunta nem marca "Eu também". */
  readonly somenteLeitura = computed(() => this.conta.equipe());
  /** Perguntar e marcar "Eu também": só o líder (a equipe do painel só lê). */
  readonly podeEscrever = computed(
    () => !this.conta.equipe() && (this.conta.pessoa()?.papeis.includes('LIDER') ?? false),
  );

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
      this.http.get<{ perguntas?: PerguntaAoMentor[] }>(`${API}/perguntas`, {
        params: new HttpParams().set('conteudo', conteudo).set('aula', aula),
      }),
    )
      .then((r) => this.guardar(chave, { estado: 'pronta', perguntas: r.perguntas ?? [] }))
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

  /** Manda a pergunta ao mentor (com o ponto do vídeo, se a pessoa quis): ela entra no alto da lista da aula. */
  async perguntar(
    conteudo: string,
    aula: string,
    texto: string,
    noVideo: number | null,
  ): Promise<{ pergunta: PerguntaAoMentor } | { erro: string }> {
    try {
      const p = await firstValueFrom(
        this.http.post<PerguntaAoMentor>(`${API}/perguntas`, { conteudo, aula, texto, noVideo }),
      );
      const chave = chaveDa(conteudo, aula);
      const atual = this.leituras().get(chave);
      if (atual?.estado === 'pronta') {
        this.guardar(chave, {
          estado: 'pronta',
          perguntas: [p, ...atual.perguntas.filter((x) => x.id !== p.id)],
        });
      } else {
        void this.carregar(conteudo, aula, true);
      }
      return { pergunta: p };
    } catch (e) {
      return {
        erro: falhaDe(
          e,
          'Não deu para enviar a sua pergunta. O texto continua no campo: tente de novo.',
          'texto',
        ),
      };
    }
  }

  /** "Eu também" numa pergunta de outra pessoa: muda na hora e volta atrás se o servidor recusar. */
  async alternarEuTambem(conteudo: string, aula: string, id: string): Promise<string | null> {
    const chave = chaveDa(conteudo, aula);
    const p = this.perguntas(conteudo, aula)?.find((x) => x.id === id);
    if (!p || p.sua || this.emVoo.has(id)) return null;
    this.emVoo.add(id);
    const marcado = !p.marquei;
    const antes = { marquei: p.marquei, euTambem: p.euTambem };
    this.mudar(chave, id, (x) => ({
      marquei: marcado,
      euTambem: Math.max(0, x.euTambem + (marcado ? 1 : -1)),
    }));
    try {
      const r = await firstValueFrom(
        this.http.put<{ euTambem: number; marquei: boolean }>(
          `${API}/perguntas/${enc(id)}/eu-tambem`,
          { marcado },
        ),
      );
      this.mudar(chave, id, () => ({ marquei: r.marquei, euTambem: r.euTambem }));
      return null;
    } catch (e) {
      this.mudar(chave, id, () => antes);
      return falhaDe(e, 'Não deu para marcar agora. Confira a internet e tente de novo.');
    } finally {
      this.emVoo.delete(id);
    }
  }

  /** Exclui a sua pergunta (só enquanto o mentor não respondeu): ela some da aula. */
  async excluir(conteudo: string, aula: string, id: string): Promise<string | null> {
    try {
      await firstValueFrom(this.http.delete(`${API}/perguntas/${enc(id)}`));
      const chave = chaveDa(conteudo, aula);
      const atual = this.leituras().get(chave);
      if (atual?.estado === 'pronta') {
        this.guardar(chave, {
          estado: 'pronta',
          perguntas: atual.perguntas.filter((x) => x.id !== id),
        });
      }
      return null;
    } catch (e) {
      return falhaDe(e, 'Não deu para excluir agora. Confira a internet e tente de novo.');
    }
  }

  /** As perguntas que você fez, em todas as aulas, com o nome do conteúdo e da aula. */
  async minhasPerguntas(): Promise<MinhaPergunta[]> {
    const r = await firstValueFrom(
      this.http.get<{ perguntas?: MinhaPergunta[] }>(`${API}/minhas-perguntas`),
    );
    return r.perguntas ?? [];
  }

  private guardar(chave: string, leitura: LeituraDasPerguntas): void {
    this.leituras.update((m) => new Map(m).set(chave, leitura));
  }

  private mudar(
    chave: string,
    id: string,
    f: (p: PerguntaAoMentor) => Partial<PerguntaAoMentor>,
  ): void {
    const atual = this.leituras().get(chave);
    if (atual?.estado !== 'pronta') return;
    this.guardar(chave, {
      estado: 'pronta',
      perguntas: atual.perguntas.map((p) => (p.id === id ? { ...p, ...f(p) } : p)),
    });
  }
}
