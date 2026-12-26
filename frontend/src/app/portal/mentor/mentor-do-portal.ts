import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { ItemDaFila, SituacaoDaFila } from '../../compartilhado/fila-de-perguntas';
import { ContaPortal } from '../conta/conta-portal';

const API = '/api/portal/mentor';
const enc = encodeURIComponent;

/** Um conteúdo do mentor, para o filtro da tela dele. */
export interface ConteudoDoMentor {
  id: string;
  nome: string;
  esperando: number;
}

export interface FilaDoMentor {
  itens: ItemDaFila[];
  conteudos: ConteudoDoMentor[];
  /** Todas as perguntas sem resposta dos conteúdos dele (sem o filtro). */
  esperando: number;
}

/** O e-mail das perguntas novas: a primeira na hora e as seguintes juntas; uma vez por dia; ou nenhum. */
export type AvisoPorEmail = 'NA_HORA' | 'UMA_VEZ_POR_DIA' | 'DESLIGADO';

/**
 * A parte do mentor no portal (/api/portal/mentor): as perguntas das aulas dele, responder, corrigir, passar para a
 * equipe e como ele quer os e-mails. O número do menu sai daqui.
 */
@Service()
export class MentorDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);

  /** Quantas perguntas esperam a resposta do mentor (o número do menu). */
  readonly esperando = signal(0);

  /** Lê o número do menu (só para quem é mentor). Se falhar, fica o que estava. */
  async contar(): Promise<void> {
    if (!this.conta.mentor()) return;
    try {
      const r = await firstValueFrom(this.http.get<{ esperando: number }>(`${API}/esperando`));
      this.esperando.set(r.esperando);
    } catch {
      // O número é um extra do menu.
    }
  }

  async fila(situacao: SituacaoDaFila, conteudo: string | null): Promise<FilaDoMentor> {
    let params = new HttpParams().set('situacao', situacao);
    if (conteudo) params = params.set('conteudo', conteudo);
    const r = await firstValueFrom(this.http.get<FilaDoMentor>(`${API}/perguntas`, { params }));
    this.esperando.set(r.esperando);
    return r;
  }

  /** Uma resposta para uma ou mais perguntas da mesma aula. */
  responder(perguntas: string[], texto: string): Promise<ItemDaFila> {
    return firstValueFrom(this.http.post<ItemDaFila>(`${API}/respostas`, { perguntas, texto }));
  }

  corrigir(resposta: string, texto: string): Promise<ItemDaFila> {
    return firstValueFrom(
      this.http.put<ItemDaFila>(`${API}/respostas/${enc(resposta)}`, { texto }),
    );
  }

  /** Passa uma pergunta para a equipe da plataforma (ela sai da sua lista). */
  async passar(pergunta: string): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/perguntas/${enc(pergunta)}/passar`, null));
  }

  async avisos(): Promise<AvisoPorEmail> {
    const r = await firstValueFrom(
      this.http.get<{ avisoPorEmail: AvisoPorEmail }>(`${API}/avisos`),
    );
    return r.avisoPorEmail;
  }

  async salvarAvisos(avisoPorEmail: AvisoPorEmail): Promise<AvisoPorEmail> {
    const r = await firstValueFrom(
      this.http.put<{ avisoPorEmail: AvisoPorEmail }>(`${API}/avisos`, { avisoPorEmail }),
    );
    return r.avisoPorEmail;
  }
}
