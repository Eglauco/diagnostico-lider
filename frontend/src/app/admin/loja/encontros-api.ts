import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { numero } from '../../compartilhado/formatos';
import { API_ADMIN } from '../admin-modelos';

/*
 * Os encontros ao vivo da Loja no painel (/api/admin/loja/encontros, EncontrosDaLoja): a agenda, quem vai a cada um e o
 * cancelamento. Marcar e mudar uma data é da API dos itens (ItensApi.criarOpcao e salvarOpcao).
 */

/** Um encontro na agenda. aguardando: os pedidos que ainda esperam a aprovação da equipe. */
export interface EncontroNoPainel {
  opcao: number;
  itemId: number;
  item: string;
  miniatura: string | null;
  inicio: string;
  fim: string;
  /** "terça, 5 de janeiro, às 19h". */
  quando: string;
  vagas: number | null;
  ocupadas: number;
  aguardando: number;
  linkDaSala: string | null;
  ativa: boolean;
  canceladaEm: string | null;
  motivo: string | null;
}

/** O que basta para dizer como um encontro está (a agenda e o editor do item usam as mesmas frases). */
export type EstadoDoEncontro = Pick<
  EncontroNoPainel,
  'inicio' | 'fim' | 'vagas' | 'ocupadas' | 'linkDaSala' | 'ativa' | 'canceladaEm'
>;

/** Quem pediu uma vaga. levar: o que a pessoa escreveu que quer levar para o encontro. */
export interface Participante {
  numero: string;
  nome: string;
  email: string | null;
  feitoEm: string;
  /** aberto, concluido, cancelado ou recusado. */
  situacao: string;
  aguardaAprovacao: boolean;
  levar: string | null;
}

export interface QuemVai {
  encontro: EncontroNoPainel;
  pessoas: Participante[];
}

const UMA_HORA = 60 * 60 * 1000;
/** O link da sala vai no lembrete da véspera: a partir daqui, a falta dele vira um alerta. */
const FALTA_POUCO = 3 * 24 * UMA_HORA;

export const terminou = (e: EstadoDoEncontro, agora: number) => Date.parse(e.fim) <= agora;
export const semASala = (e: EstadoDoEncontro, agora: number) =>
  !e.linkDaSala &&
  !e.canceladaEm &&
  !terminou(e, agora) &&
  Date.parse(e.inicio) - agora <= FALTA_POUCO;

const CALMO = 'bg-nevoa-2 text-abeto-2 ring-1 ring-linha';
const CERTO = 'bg-ascensao-suave text-[#17714A]';
const ATENCAO = 'bg-plato-suave text-[#7A4D00]';

/** Como o encontro está: em texto, nunca só pela cor. Os prazos são os de RegrasDaLoja (1 hora antes; a sós, 1 dia). */
export function situacaoDoEncontro(
  e: EstadoDoEncontro,
  agora: number,
): { texto: string; classe: string } {
  if (e.canceladaEm) return { texto: 'Cancelado', classe: CALMO };
  if (terminou(e, agora)) return { texto: 'Já aconteceu', classe: CALMO };
  if (Date.parse(e.inicio) <= agora) return { texto: 'Acontecendo agora', classe: CERTO };
  if (!e.ativa) return { texto: 'Fechado para pedidos', classe: CALMO };
  if (e.vagas !== null && e.ocupadas >= e.vagas) return { texto: 'Lotado', classe: CERTO };
  if (Date.parse(e.inicio) - agora <= (e.vagas === 1 ? 24 : 1) * UMA_HORA)
    return { texto: 'Pedidos encerrados', classe: CALMO };
  return { texto: 'Recebendo pedidos', classe: CERTO };
}

/** O link da sala: pronto, ou faltando quando já é hora de pôr (nulo: ainda dá tempo, ou já não importa). */
export function salaDoEncontro(
  e: EstadoDoEncontro,
  agora: number,
): { texto: string; classe: string } | null {
  if (e.canceladaEm || terminou(e, agora)) return null;
  if (e.linkDaSala) return { texto: 'Sala pronta', classe: CALMO };
  return semASala(e, agora) ? { texto: 'Falta o link da sala', classe: ATENCAO } : null;
}

/** "18 de 40 vagas", "18 pessoas, sem limite de vagas", "Ninguém ainda". */
export function vagasDoEncontro(e: EstadoDoEncontro): string {
  if (e.vagas !== null)
    return `${numero(e.ocupadas)} de ${e.vagas === 1 ? '1 vaga' : `${numero(e.vagas)} vagas`}`;
  if (!e.ocupadas) return 'Ninguém ainda, sem limite de vagas';
  return `${e.ocupadas === 1 ? '1 pessoa' : `${numero(e.ocupadas)} pessoas`}, sem limite de vagas`;
}

const API_ENCONTROS = `${API_ADMIN}/loja/encontros`;

@Service()
export class EncontrosApi {
  private readonly http = inject(HttpClient);

  /** Os encontros dos últimos 30 dias e os próximos, do mais antigo para o mais novo. */
  agenda(): Promise<EncontroNoPainel[]> {
    return firstValueFrom(this.http.get<EncontroNoPainel[]>(API_ENCONTROS));
  }

  quemVai(opcao: number): Promise<QuemVai> {
    return firstValueFrom(this.http.get<QuemVai>(`${API_ENCONTROS}/${opcao}`));
  }

  /** O encontro não vai acontecer: os créditos voltam para todos, e cada pessoa recebe o motivo. */
  cancelar(opcao: number, motivo: string): Promise<QuemVai> {
    return firstValueFrom(
      this.http.post<QuemVai>(`${API_ENCONTROS}/${opcao}/cancelar`, { motivo }),
    );
  }
}
