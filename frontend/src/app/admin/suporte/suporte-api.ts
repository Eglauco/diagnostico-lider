import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

import { ContasDeTeste } from '../acesso/contas-de-teste';
import type {
  AgoraNaMesa,
  Ajustes,
  Assunto,
  Conferido,
  DiaDiferente,
  Historico,
  Lider,
  Mesa,
  MudancaGeral,
  NaEquipe,
  NaMinhaMesa,
  Numeros,
  Pronta,
  Registro,
  RegistroGeral,
  SituacaoDeQuemAtende,
} from './dados-do-suporte';

export const API_DO_SUPORTE = '/api/admin/suporte';
const API = API_DO_SUPORTE;
/** Um pedido da mesa que ficou pendurado não segura os próximos (ms). */
const ESPERA_DA_MESA = 15_000;

/** Os filtros do histórico, como vão no endereço (os vazios ficam de fora). por: "encerrado" conta o período pelo encerramento. */
export type FiltroDoHistorico = Partial<
  Record<
    | 'busca'
    | 'situacao'
    | 'de'
    | 'ate'
    | 'atendente'
    | 'assunto'
    | 'fim'
    | 'avaliacao'
    | 'testes'
    | 'por'
    | 'pagina',
    string
  >
>;

/** Como o atendimento termina pela equipe. */
export type ComoEncerrar = 'resolvido' | 'nao-resolvido' | 'inatividade';

/** O que a equipe faz numa conversa. Tudo devolve a conversa como ficou, com as mensagens depois da última que a tela tem. */
export type AcaoNaConversa = 'devolver' | 'perguntar' | 'avisar' | 'retomar';

/** As chamadas do Suporte no painel (/api/admin/suporte). Quem guarda o estado é a CentralDoSuporte. */
@Service()
export class SuporteApi {
  private readonly http = inject(HttpClient);
  private readonly contas = inject(ContasDeTeste);

  // ——— A mesa ———

  agora(): Promise<AgoraNaMesa> {
    return firstValueFrom(this.http.get<AgoraNaMesa>(`${API}/agora`));
  }

  /** ativo: a pessoa mexeu no painel desde a última leitura. Com a resposta inteira: o cabeçalho Date acerta o relógio da tela. */
  mesa(ativo: boolean): Promise<HttpResponse<Mesa>> {
    const params = ativo ? { ativo } : undefined;
    return firstValueFrom(
      this.http
        .get<Mesa>(`${API}/mesa`, { observe: 'response', params })
        .pipe(timeout(ESPERA_DA_MESA)),
    );
  }

  situar(situacao: SituacaoDeQuemAtende): Promise<Mesa> {
    return firstValueFrom(this.http.put<Mesa>(`${API}/eu/situacao`, { situacao }));
  }

  /** Nulo: não há ninguém esperando. */
  proximo(): Promise<NaMinhaMesa | null> {
    return firstValueFrom(this.http.post<NaMinhaMesa | null>(`${API}/proximo`, null));
  }

  // ——— Uma conversa ———

  um(id: number, depois: number): Promise<NaMinhaMesa> {
    return firstValueFrom(this.http.get<NaMinhaMesa>(this.de(id), { params: { depois } }));
  }

  assumir(id: number, tomar: boolean, depois: number): Promise<NaMinhaMesa> {
    return this.mandar(id, 'assumir', { tomar }, depois);
  }

  /** lidaAte: a última mensagem que estava na tela de quem respondeu. O que o líder escreveu depois continua sem ler. */
  escrever(
    id: number,
    mensagem: { chave: string; texto: string; lidaAte: number },
    depois: number,
  ): Promise<NaMinhaMesa> {
    return this.mandar(id, 'mensagens', mensagem, depois);
  }

  imagem(
    id: number,
    mensagem: { chave: string; arquivo: Blob; lidaAte: number },
    depois: number,
  ): Promise<NaMinhaMesa> {
    const corpo = new FormData();
    corpo.append('arquivo', mensagem.arquivo, 'imagem.jpg');
    corpo.append('chave', mensagem.chave);
    corpo.append('lidaAte', `${mensagem.lidaAte}`);
    return this.mandar(id, 'imagens', corpo, depois);
  }

  async ler(id: number, ate: number): Promise<void> {
    await firstValueFrom(this.http.put(`${this.de(id)}/leitura`, { ate }));
  }

  /** chave: a mesma ao tentar de novo, para a nota não sair duas vezes. */
  anotar(id: number, texto: string, chave: string, depois: number): Promise<NaMinhaMesa> {
    return this.mandar(id, 'notas', { texto, chave }, depois);
  }

  assunto(id: number, assunto: number, depois: number): Promise<NaMinhaMesa> {
    return firstValueFrom(
      this.http.put<NaMinhaMesa>(
        `${this.de(id)}/assunto`,
        { assunto },
        {
          params: { depois },
        },
      ),
    );
  }

  transferir(id: number, para: number, nota: string, depois: number): Promise<NaMinhaMesa> {
    return this.mandar(id, 'transferir', { para, nota: nota.trim() || null }, depois);
  }

  agir(id: number, acao: AcaoNaConversa, depois: number): Promise<NaMinhaMesa> {
    return this.mandar(id, acao, null, depois);
  }

  encerrar(
    id: number,
    fim: { como: ComoEncerrar; texto: string; chave: string; lidaAte: number },
    depois: number,
  ): Promise<NaMinhaMesa> {
    return this.mandar(id, 'encerrar', { ...fim, texto: fim.texto.trim() || null }, depois);
  }

  vista(id: number, depois: number): Promise<NaMinhaMesa> {
    return firstValueFrom(
      this.http.put<NaMinhaMesa>(`${this.de(id)}/avaliacao/vista`, null, { params: { depois } }),
    );
  }

  lider(id: number): Promise<Lider> {
    return firstValueFrom(this.http.get<Lider>(`${this.de(id)}/lider`));
  }

  registro(id: number): Promise<Registro> {
    return firstValueFrom(this.http.get<Registro>(`${this.de(id)}/registro`));
  }

  enderecoDoPdf(id: number): string {
    return this.contas.endereco(`${this.de(id)}/atendimento.pdf`);
  }

  // ——— O histórico e os números ———

  historico(filtro: FiltroDoHistorico): Promise<Historico> {
    return firstValueFrom(
      this.http.get<Historico>(`${API}/historico`, { params: parametros(filtro) }),
    );
  }

  enderecoDaPlanilha(filtro: FiltroDoHistorico): string {
    const { pagina: _pagina, ...semPagina } = filtro;
    const params = parametros(semPagina).toString();
    return this.contas.endereco(`${API}/historico.xlsx${params ? `?${params}` : ''}`);
  }

  numeros(de: string, ate: string): Promise<Numeros> {
    return firstValueFrom(this.http.get<Numeros>(`${API}/numeros`, { params: { de, ate } }));
  }

  registroGeral(antes: number | null): Promise<RegistroGeral> {
    return firstValueFrom(
      this.http.get<RegistroGeral>(`${API}/registro`, {
        params: antes === null ? {} : { antes },
      }),
    );
  }

  conferirORegistro(): Promise<Conferido> {
    return firstValueFrom(this.http.get<Conferido>(`${API}/registro/conferencia`));
  }

  // ——— Os ajustes ———

  ajustes(): Promise<Ajustes> {
    return firstValueFrom(this.http.get<Ajustes>(`${API}/ajustes`));
  }

  /** Só o que veio muda. */
  geral(mudanca: MudancaGeral): Promise<Ajustes> {
    return firstValueFrom(this.http.put<Ajustes>(`${API}/ajustes/geral`, mudanca));
  }

  /** Só os dias que mudaram: o que outra pessoa mudou nos outros fica. Uma hora vazia vai como nula, e o servidor diz em que dia falta. */
  semana(
    dias: { dia: number; periodos: { abre: number | null; fecha: number | null }[] }[],
  ): Promise<Ajustes> {
    return firstValueFrom(this.http.put<Ajustes>(`${API}/ajustes/semana`, { dias }));
  }

  /** fechar-hoje, ficar (mais uma hora aberto) ou normal (volta à tabela da semana). */
  deAgora(acao: 'fechar-hoje' | 'ficar' | 'normal'): Promise<Ajustes> {
    return firstValueFrom(this.http.post<Ajustes>(`${API}/ajustes/agora`, { acao }));
  }

  dia(dia: DiaDiferente): Promise<Ajustes> {
    return firstValueFrom(this.http.put<Ajustes>(`${API}/ajustes/dias`, dia));
  }

  tirarDia(dia: string): Promise<Ajustes> {
    return firstValueFrom(this.http.delete<Ajustes>(`${API}/ajustes/dias/${dia}`));
  }

  /** id nulo: um assunto novo. */
  salvarAssunto(
    id: number | null,
    assunto: Pick<Assunto, 'nome' | 'icone' | 'ativo' | 'dicas'>,
  ): Promise<Ajustes> {
    const url = `${API}/ajustes/assuntos`;
    return firstValueFrom(
      id === null
        ? this.http.post<Ajustes>(url, assunto)
        : this.http.put<Ajustes>(`${url}/${id}`, assunto),
    );
  }

  ordenarAssuntos(ids: number[]): Promise<Ajustes> {
    return firstValueFrom(this.http.put<Ajustes>(`${API}/ajustes/assuntos/ordem`, { ids }));
  }

  tirarAssunto(id: number): Promise<Ajustes> {
    return firstValueFrom(this.http.delete<Ajustes>(`${API}/ajustes/assuntos/${id}`));
  }

  /** id nula: uma resposta pronta nova. */
  salvarPronta(
    id: number | null,
    pronta: Pick<Pronta, 'atalho' | 'titulo' | 'texto'>,
  ): Promise<Ajustes> {
    const url = `${API}/ajustes/prontas`;
    return firstValueFrom(
      id === null
        ? this.http.post<Ajustes>(url, pronta)
        : this.http.put<Ajustes>(`${url}/${id}`, pronta),
    );
  }

  tirarPronta(id: number): Promise<Ajustes> {
    return firstValueFrom(this.http.delete<Ajustes>(`${API}/ajustes/prontas/${id}`));
  }

  prontas(): Promise<Pronta[]> {
    return firstValueFrom(this.http.get<Pronta[]>(`${API}/prontas`));
  }

  async usouAPronta(id: number): Promise<void> {
    await firstValueFrom(this.http.post(`${API}/prontas/${id}/uso`, null));
  }

  // ——— Quem atende (a tela é a dos Usuários) ———

  equipe(): Promise<NaEquipe[]> {
    return firstValueFrom(this.http.get<NaEquipe[]>(`${API}/atendentes`));
  }

  /** O ponto de partida de um usuário novo: a saudação de sempre. */
  modeloDaEquipe(): Promise<NaEquipe> {
    return firstValueFrom(this.http.get<NaEquipe>(`${API}/atendentes/modelo`));
  }

  /** Só o que veio muda. */
  salvarNaEquipe(
    usuario: number,
    mudanca: { atende?: boolean; nome?: string; saudacao?: string },
  ): Promise<NaEquipe[]> {
    return firstValueFrom(this.http.put<NaEquipe[]>(`${API}/atendentes/${usuario}`, mudanca));
  }

  fotoDaEquipe(usuario: number, foto: Blob): Promise<NaEquipe[]> {
    const corpo = new FormData();
    corpo.append('arquivo', foto, 'foto.jpg');
    return firstValueFrom(this.http.put<NaEquipe[]>(`${API}/atendentes/${usuario}/foto`, corpo));
  }

  tirarFotoDaEquipe(usuario: number): Promise<NaEquipe[]> {
    return firstValueFrom(this.http.delete<NaEquipe[]>(`${API}/atendentes/${usuario}/foto`));
  }

  // ——— Apoio ———

  private de(id: number): string {
    return `${API}/atendimentos/${id}`;
  }

  private mandar(id: number, acao: string, corpo: unknown, depois: number): Promise<NaMinhaMesa> {
    return firstValueFrom(
      this.http.post<NaMinhaMesa>(`${this.de(id)}/${acao}`, corpo, { params: { depois } }),
    );
  }
}

function parametros(filtro: FiltroDoHistorico): HttpParams {
  let params = new HttpParams();
  for (const [nome, valor] of Object.entries(filtro)) if (valor) params = params.set(nome, valor);
  return params;
}
