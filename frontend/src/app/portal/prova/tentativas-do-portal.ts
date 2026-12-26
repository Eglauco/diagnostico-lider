import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT, inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ContaPortal } from '../conta/conta-portal';
import { Aparelho } from '../uso-do-portal';

/** O que o portal manda ao terminar uma avaliação: a alternativa marcada e o tempo de cada pergunta. */
export interface TentativaPronta {
  /** Identifica a tentativa: mandar de novo (a rede caiu antes da nota chegar) não conta duas vezes. */
  chave: string;
  conteudo: string;
  modulo: number;
  /** Segundos desde a primeira pergunta. */
  duracao: number;
  aparelho: Aparelho;
  respostas: { pergunta: string; alternativa: string | null; segundos: number }[];
}

/** A nota que o servidor deu e o número da tentativa no módulo (1: a primeira vez). */
export interface ResultadoDaTentativa {
  acertos: number;
  total: number;
  numero: number;
}

/** Uma avaliação no meio: a pessoa foi responder ao Suporte e volta para a mesma pergunta. */
export interface EmPausa {
  conteudo: string;
  modulo: number;
  chave: string;
  indice: number;
  respostas: Record<string, string>;
  tempos: Record<string, number>;
  /** O que já levou (ms). */
  duracao: number;
}

/** Uma avaliação terminada que ainda não tem nota, de quem a fez. */
interface Guardada {
  email: string;
  tentativa: TentativaPronta;
}

const CHAVE = 'portal-lider:avaliacoes-sem-nota';
/** O servidor nunca vai aceitar: a avaliação saiu do portal (404) ou o pedido veio estragado (400). */
const SEM_VOLTA = new Set([400, 404]);
/** Os segundos que o servidor aceita, de uma pergunta e da avaliação inteira. */
const MAIOR_TEMPO = 86_400;

/** Um identificador novo para uma tentativa. */
export function novaChave(): string {
  const cripto = globalThis.crypto;
  if (typeof cripto?.randomUUID === 'function') return cripto.randomUUID();
  const b = cripto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * As avaliações dos módulos vão para o servidor, que corrige (o portal não sabe o gabarito) e devolve só
 * a nota. Até a nota chegar, a tentativa fica guardada nesta aba do navegador: se a rede cair, a página
 * recarregar ou a sessão vencer, as respostas não se perdem e vão de novo com a mesma chave. Fechar a
 * aba leva tudo junto.
 */
@Service()
export class TentativasDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);
  private readonly armazem = inject(DOCUMENT).defaultView?.sessionStorage ?? null;

  /** Manda a tentativa para a correção e devolve a nota. */
  async corrigir(tentativa: TentativaPronta): Promise<ResultadoDaTentativa> {
    const t: TentativaPronta = {
      ...tentativa,
      duracao: Math.min(MAIOR_TEMPO, Math.max(0, Math.round(tentativa.duracao))),
      respostas: tentativa.respostas.map((r) => ({ ...r, segundos: Math.min(MAIOR_TEMPO, Math.max(0, Math.round(r.segundos))) })),
    };
    this.guardar(t);
    try {
      const resultado = await firstValueFrom(this.http.post<ResultadoDaTentativa>('/api/portal/tentativas', t));
      this.esquecer(t.chave);
      return resultado;
    } catch (erro) {
      if (erro instanceof HttpErrorResponse && SEM_VOLTA.has(erro.status)) this.esquecer(t.chave);
      throw erro;
    }
  }

  /** A avaliação deste módulo que a pessoa terminou e ficou sem nota nesta aba (nula: nenhuma). */
  semNota(conteudo: string, modulo: number): TentativaPronta | null {
    const email = this.conta.pessoa()?.email;
    if (!email) return null;
    return this.ler().find((g) => g.email === email && g.tentativa.conteudo === conteudo && g.tentativa.modulo === modulo)?.tentativa ?? null;
  }

  emPausa: EmPausa | null = null;

  /** A que ficou no meio, se é a deste módulo. Uma avaliação aberta depois dela a esquece. */
  sairDaPausa(conteudo: string, modulo: number): EmPausa | null {
    const p = this.emPausa;
    this.emPausa = null;
    return p?.conteudo === conteudo && p.modulo === modulo ? p : null;
  }

  /** Desiste da tentativa sem nota (a pessoa preferiu fazer de novo). */
  esquecer(chave: string): void {
    this.escrever(this.ler().filter((g) => g.tentativa.chave !== chave));
  }

  private guardar(tentativa: TentativaPronta): void {
    const email = this.conta.pessoa()?.email;
    if (!email) return;
    const outras = this.ler().filter((g) => g.tentativa.chave !== tentativa.chave);
    this.escrever([...outras, { email, tentativa }].slice(-10));
  }

  private ler(): Guardada[] {
    try {
      const lidas: unknown = JSON.parse(this.armazem?.getItem(CHAVE) ?? '[]');
      return Array.isArray(lidas) ? (lidas as Guardada[]).filter((g) => !!g?.email && !!g.tentativa?.chave) : [];
    } catch {
      return [];
    }
  }

  private escrever(guardadas: Guardada[]): void {
    try {
      if (guardadas.length) this.armazem?.setItem(CHAVE, JSON.stringify(guardadas));
      else this.armazem?.removeItem(CHAVE);
    } catch {
      // Sem espaço ou sem permissão: a tentativa segue só na memória da página.
    }
  }
}
