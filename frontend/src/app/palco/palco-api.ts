import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Pergunta } from '../api/modelos';
import { LogoEmpresa, MarcaEmpresa } from '../compartilhado/tema-marca';

const API = '/api/public';

/** A marca de quem conduz a palestra (a página Sua marca do painel). */
export interface MarcaApresentador {
  nome: string | null;
  logo: LogoEmpresa | null;
  site: string | null;
}

/** O palco como a plateia vê no celular: as marcas e as perguntas, sem os pontos. */
export interface PalcoPublico {
  codigo: string;
  titulo: string;
  aberto: boolean;
  empresa: MarcaEmpresa;
  apresentador: MarcaApresentador;
  perguntas: Pergunta[];
}

export interface FaixaPalco {
  codigo: string;
  titulo: string;
  resumo: string;
  minima: number;
  maxima: number;
}

export interface ResultadoPalco {
  /** Guardado no aparelho para mostrar o resultado de novo e para responder de novo (nunca vai para o telão). */
  id: string;
  pontuacao: number;
  faixa: FaixaPalco;
  primeiroPasso: string | null;
  faixas: FaixaPalco[];
  aberto: boolean;
}

/** As escolhas, sem identificação. substitui: a resposta que este celular já deu (responder de novo troca). */
export interface RespostaPalco {
  respostas: { perguntaId: number; opcaoId: number }[];
  substitui: string | null;
}

// ------------------------------------------------------------------ telão

/** O que o telão carrega uma vez. */
export interface Telao {
  codigo: string;
  titulo: string;
  /** O endereço completo (vai no QR Code) e o que cabe no telão para digitar. */
  link: string;
  linkVisivel: string;
  empresa: MarcaEmpresa;
  apresentador: MarcaApresentador;
  faixas: FaixaTelao[];
  perguntas: PerguntaTelao[];
}

export interface FaixaTelao extends FaixaPalco {
  /** O texto da faixa escrito para a empresa: a legenda da revelação. */
  leitura: string | null;
}

export interface PerguntaTelao {
  id: number;
  codigo: string;
  dimensao: string | null;
  enunciado: string;
  /** O que o fecho diz de quem escolheu as respostas que mais travam ("não investem..."). */
  alerta: string | null;
  /** nivel: 0 (a resposta que mais trava a carreira) a 100 (a que mais move). */
  opcoes: { id: number; texto: string; nivel: number }[];
}

/** O que o telão busca a cada poucos segundos. */
export interface AoVivo {
  aberto: boolean;
  total: number;
  media: number | null;
  porFaixa: Record<string, number>;
  pontos: PontoSala[];
  /** id da opção → quantas pessoas a escolheram. */
  porOpcao: Record<string, number>;
  /** Quantas pessoas responderam no último minuto. */
  ultimoMinuto: number;
  agora: string;
}

export interface PontoSala {
  id: string;
  pontuacao: number;
  faixa: string;
}

@Service()
export class PalcoApi {
  private readonly http = inject(HttpClient);

  abrir(codigo: string): Promise<PalcoPublico> {
    return firstValueFrom(this.http.get<PalcoPublico>(`${API}/palcos/${encodeURIComponent(codigo)}`));
  }

  responder(codigo: string, resposta: RespostaPalco): Promise<ResultadoPalco> {
    return firstValueFrom(
      this.http.post<ResultadoPalco>(`${API}/palcos/${encodeURIComponent(codigo)}/respostas`, resposta),
    );
  }

  resultado(codigo: string, id: string): Promise<ResultadoPalco> {
    return firstValueFrom(
      this.http.get<ResultadoPalco>(`${API}/palcos/${encodeURIComponent(codigo)}/respostas/${encodeURIComponent(id)}`),
    );
  }

  telao(chave: string): Promise<Telao> {
    return firstValueFrom(this.http.get<Telao>(`${API}/telao/${encodeURIComponent(chave)}`));
  }

  aoVivo(chave: string): Promise<AoVivo> {
    return firstValueFrom(this.http.get<AoVivo>(`${API}/telao/${encodeURIComponent(chave)}/ao-vivo`));
  }
}
