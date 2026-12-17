import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import {
  ContagensDaComunidade,
  ContestacaoNoPainel,
  DecisaoDaContestacao,
  DecisaoDaDenuncia,
  DenunciaNoPainel,
  ItemDaFila,
  PerguntaDeSegunda,
  PerguntasDeSegunda,
  Plantao,
  SituacaoDaFila,
  SituacaoDasDenuncias,
} from './dados-do-painel-da-comunidade';

/** A Comunidade no painel: a fila das perguntas ao mentor e a moderação (/api/admin/comunidade). */
export const API_DA_COMUNIDADE_NO_PAINEL = '/api/admin/comunidade';
const API = API_DA_COMUNIDADE_NO_PAINEL;
const enc = encodeURIComponent;

/**
 * O painel da Comunidade: as perguntas que os líderes fizeram nas aulas (a equipe responde em nome do mentor, e uma
 * resposta pode cobrir várias perguntas da mesma aula), as denúncias de todas as comunidades, as contestações e o
 * plantão. As contagens das abas ficam aqui, para as duas abas atualizarem o mesmo número depois de cada ação.
 */
@Service()
export class PainelDaComunidade {
  private readonly http = inject(HttpClient);

  /** As contagens das abas (nulas até chegarem; numa falha, as abas ficam sem número). */
  readonly contagens = signal<ContagensDaComunidade | null>(null);

  async atualizarContagens(): Promise<void> {
    try {
      this.contagens.set(
        await firstValueFrom(this.http.get<ContagensDaComunidade>(`${API}/contagens`)),
      );
    } catch {
      // As abas continuam sem o número; a lista de cada uma mostra a própria falha.
    }
  }

  // ——— Perguntas ao mentor ———

  async fila(situacao: SituacaoDaFila): Promise<ItemDaFila[]> {
    const r = await firstValueFrom(
      this.http.get<{ itens?: ItemDaFila[] }>(`${API}/fila`, {
        params: new HttpParams().set('situacao', situacao),
      }),
    );
    return r.itens ?? [];
  }

  /** Publica uma resposta para uma ou mais perguntas da mesma aula (cada pessoa recebe o aviso no sino). */
  responder(perguntas: string[], texto: string): Promise<ItemDaFila> {
    return firstValueFrom(this.http.post<ItemDaFila>(`${API}/respostas`, { perguntas, texto }));
  }

  /** Corrige uma resposta já publicada (o texto novo fica no lugar, na aula). */
  corrigir(resposta: string, texto: string): Promise<ItemDaFila> {
    return firstValueFrom(
      this.http.put<ItemDaFila>(`${API}/respostas/${enc(resposta)}`, { texto }),
    );
  }

  // ——— Denúncias ———

  async denuncias(situacao: SituacaoDasDenuncias): Promise<DenunciaNoPainel[]> {
    const r = await firstValueFrom(
      this.http.get<{ denuncias?: DenunciaNoPainel[] }>(`${API}/denuncias`, {
        params: new HttpParams().set('situacao', situacao),
      }),
    );
    return (r.denuncias ?? []).map((d) => ({ ...d, notas: d.notas ?? [] }));
  }

  async decidir(id: string, decisao: DecisaoDaDenuncia, nota: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`${API}/denuncias/${enc(id)}/decisao`, {
        decisao,
        nota: nota.trim() || null,
      }),
    );
  }

  async contestacoes(): Promise<ContestacaoNoPainel[]> {
    const r = await firstValueFrom(
      this.http.get<{ contestacoes?: ContestacaoNoPainel[] }>(`${API}/contestacoes`),
    );
    return r.contestacoes ?? [];
  }

  async decidirContestacao(id: string, decisao: DecisaoDaContestacao): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/contestacoes/${enc(id)}/decisao`, { decisao }));
  }

  // ——— Pergunta de segunda ———

  async perguntasDeSegunda(): Promise<PerguntasDeSegunda> {
    return comIdsEmTexto(
      await firstValueFrom(this.http.get<PerguntasDeSegunda>(`${API}/perguntas-de-segunda`)),
    );
  }

  /**
   * Salva a lista inteira, na ordem do rodízio (a pergunta nova vai sem id). O servidor devolve a lista como ficou; se
   * não devolver nada, lê de novo.
   */
  async salvarPerguntasDeSegunda(perguntas: PerguntaDeSegunda[]): Promise<PerguntasDeSegunda> {
    const corpo = {
      perguntas: perguntas.map((p) =>
        p.id ? { id: p.id, texto: p.texto, ativa: p.ativa } : { texto: p.texto, ativa: p.ativa },
      ),
    };
    const r = await firstValueFrom(
      this.http.put<PerguntasDeSegunda | null>(`${API}/perguntas-de-segunda`, corpo),
    );
    return r?.perguntas ? comIdsEmTexto(r) : this.perguntasDeSegunda();
  }

  // ——— Plantão ———

  plantao(): Promise<Plantao> {
    return firstValueFrom(this.http.get<Plantao>(`${API}/plantao`));
  }

  /** Salva o plantão (o servidor devolve o que ficou; se não devolver nada, vale o que foi mandado). */
  async salvarPlantao(plantao: Plantao): Promise<Plantao> {
    const r = await firstValueFrom(this.http.put<Plantao | null>(`${API}/plantao`, plantao));
    return r ?? plantao;
  }
}

/** Os ids como texto (o servidor pode mandar números), para comparar com o destaSemana sem surpresa. */
function comIdsEmTexto(r: PerguntasDeSegunda): PerguntasDeSegunda {
  const texto = (id: unknown): string | null =>
    id === null || id === undefined || id === '' ? null : String(id);
  return {
    perguntas: (r.perguntas ?? []).map((p) => ({
      id: texto(p.id),
      texto: p.texto ?? '',
      ativa: p.ativa !== false,
    })),
    destaSemana: texto(r.destaSemana),
  };
}
