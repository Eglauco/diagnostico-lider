import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import {
  ChavesDasMensagens,
  ContagensDaComunidade,
  ContaSuspensa,
  ContestacaoNoPainel,
  DecisaoDaContestacao,
  DecisaoDaDenuncia,
  DenunciaNoPainel,
  ItemDaFila,
  MensagemDenunciada,
  MudancaNasChaves,
  NumerosDasMensagens,
  PerguntaDeSegunda,
  PerguntasDeSegunda,
  PerguntasPorEmail,
  PessoaBloqueada,
  PessoaPausada,
  Plantao,
  PrazoDaPausa,
  QuemResponde,
  SituacaoDaFila,
  SituacaoDasDenuncias,
} from './dados-do-painel-da-comunidade';

/** A Comunidade no painel: a fila das perguntas das aulas e a moderação (/api/admin/comunidade). */
export const API_DA_COMUNIDADE_NO_PAINEL = '/api/admin/comunidade';
const API = API_DA_COMUNIDADE_NO_PAINEL;
/** As Mensagens entre líderes: as chaves gerais, os números e as mensagens de uma denúncia. */
const API_DAS_MENSAGENS = '/api/admin/mensagens';
const enc = encodeURIComponent;

/**
 * O painel da Comunidade: as perguntas que os líderes fizeram nas aulas (a equipe responde e assina como
 * equipe; o mentor responde na tela dele, no portal e no app), as denúncias de todas as comunidades, as contestações, quem foi
 * bloqueado, as contas suspensas e o plantão. As contagens das abas ficam aqui, para as duas abas atualizarem o mesmo número
 * depois de cada ação.
 */
@Service()
export class PainelDaComunidade {
  private readonly http = inject(HttpClient);

  /** As contagens das abas (nulas até chegarem; numa falha, as abas ficam sem número). */
  readonly contagens = signal<ContagensDaComunidade | null>(null);
  /**
   * As contas suspensas (ou de volta) desde que a aba abriu, pelo código: todos os cartões da mesma pessoa mostram na hora,
   * sem ler as listas de novo.
   */
  readonly suspensoes = signal<ReadonlyMap<string, boolean>>(new Map());

  async atualizarContagens(): Promise<void> {
    try {
      this.contagens.set(
        await firstValueFrom(this.http.get<ContagensDaComunidade>(`${API}/contagens`)),
      );
    } catch {
      // As abas continuam sem o número; a lista de cada uma mostra a própria falha.
    }
  }

  // ——— Perguntas das aulas ———

  /** quem: só as que esperam a equipe ou só as que esperam os mentores (nas respondidas, quem respondeu). */
  async fila(situacao: SituacaoDaFila, quem: QuemResponde): Promise<ItemDaFila[]> {
    const r = await firstValueFrom(
      this.http.get<{ itens?: ItemDaFila[] }>(`${API}/fila`, {
        params: new HttpParams().set('situacao', situacao).set('quem', quem),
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

  /** Passa uma pergunta que espera a equipe para o mentor do conteúdo (ele recebe o aviso). */
  async passarParaOMentor(pergunta: string): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/perguntas/${enc(pergunta)}/passar`, null));
  }

  perguntasPorEmail(): Promise<PerguntasPorEmail> {
    return firstValueFrom(this.http.get<PerguntasPorEmail>(`${API}/perguntas-por-email`));
  }

  /** Liga ou desliga para você o e-mail com as perguntas que esperam a equipe. */
  ligarPerguntasPorEmail(ligado: boolean): Promise<PerguntasPorEmail> {
    return firstValueFrom(
      this.http.put<PerguntasPorEmail>(`${API}/perguntas-por-email`, { ligado }),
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

  /** prazo: só ao remover mensagens, por quanto tempo a pessoa fica sem trocar mensagens. */
  async decidir(
    id: string,
    decisao: DecisaoDaDenuncia,
    nota: string,
    prazo: PrazoDaPausa | null = null,
    explicacao = '',
  ): Promise<void> {
    await firstValueFrom(
      this.http.post(`${API}/denuncias/${enc(id)}/decisao`, {
        decisao,
        nota: nota.trim() || null,
        prazo,
        explicacao: explicacao.trim() || null,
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

  // ——— Bloqueios e contas suspensas ———

  /** Quem foi bloqueado nos últimos 90 dias, com quem tem bloqueio novo primeiro. */
  async bloqueados(): Promise<PessoaBloqueada[]> {
    const r = await firstValueFrom(
      this.http.get<{ pessoas?: PessoaBloqueada[] }>(`${API}/bloqueios`),
    );
    return r.pessoas ?? [];
  }

  /** A equipe viu os bloqueios desta pessoa: eles deixam de ser novos. */
  async verBloqueios(codigo: string): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/bloqueios/${enc(codigo)}/visto`, null));
  }

  async suspensas(): Promise<ContaSuspensa[]> {
    const r = await firstValueFrom(this.http.get<{ contas?: ContaSuspensa[] }>(`${API}/suspensas`));
    return r.contas ?? [];
  }

  /** A pessoa sai de todos os aparelhos e recebe a explicação por e-mail. */
  async suspender(codigo: string, motivo: string, explicacao: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`${API}/contas/${enc(codigo)}/suspender`, { motivo, explicacao }),
    );
    this.mudouASuspensao(codigo, true);
  }

  async desfazerSuspensao(conta: ContaSuspensa): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/suspensas/${enc(conta.id)}/desfazer`, null));
    this.mudouASuspensao(conta.codigo, false);
  }

  /** codigo: nulo para quem nunca abriu a comunidade (nenhum cartão é dela, mas as listas são lidas de novo). */
  mudouASuspensao(codigo: string | null, suspensa: boolean): void {
    this.suspensoes.update((m) => (codigo ? new Map(m).set(codigo, suspensa) : new Map(m)));
  }

  // ——— Mensagens entre líderes ———

  /** Abre as mensagens que quem denunciou marcou. O servidor registra quem abriu e quando. */
  abrirMensagens(denuncia: string): Promise<MensagemDenunciada[]> {
    return firstValueFrom(
      this.http.post<MensagemDenunciada[]>(
        `${API_DAS_MENSAGENS}/denuncias/${enc(denuncia)}/abrir`,
        null,
      ),
    );
  }

  chavesDasMensagens(): Promise<ChavesDasMensagens> {
    return firstValueFrom(this.http.get<ChavesDasMensagens>(`${API_DAS_MENSAGENS}/geral`));
  }

  /** Troca as chaves gerais: valem para todos os líderes na hora. */
  trocarChavesDasMensagens(mudanca: MudancaNasChaves): Promise<ChavesDasMensagens> {
    return firstValueFrom(this.http.put<ChavesDasMensagens>(`${API_DAS_MENSAGENS}/geral`, mudanca));
  }

  numerosDasMensagens(): Promise<NumerosDasMensagens> {
    return firstValueFrom(this.http.get<NumerosDasMensagens>(`${API_DAS_MENSAGENS}/numeros`));
  }

  pessoasPausadas(): Promise<PessoaPausada[]> {
    return firstValueFrom(this.http.get<PessoaPausada[]>(`${API_DAS_MENSAGENS}/pausadas`));
  }

  /** Acaba com a pausa antes do prazo (denuncia: a decisão que pausou). A pessoa recebe um aviso. */
  async liberarMensagens(denuncia: string): Promise<void> {
    await firstValueFrom(
      this.http.post(`${API_DAS_MENSAGENS}/pausadas/${enc(denuncia)}/liberar`, null),
    );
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
