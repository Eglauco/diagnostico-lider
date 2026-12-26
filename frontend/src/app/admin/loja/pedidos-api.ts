import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ContasDeTeste } from '../acesso/contas-de-teste';

/** A Loja no painel: o resumo, a chave geral, a fila de pedidos e os créditos (/api/admin/loja). */
export const API_DA_LOJA = '/api/admin/loja';

export interface ResumoDaLoja {
  trocasLigadas: boolean;
  alteradaEm: string | null;
  alteradaPor: string | null;
  aguardando: number;
  emAndamento: number;
  concluidosNoMes: number;
  /** Os créditos que todos os líderes têm para usar. */
  passivo: number;
  trocadosNoMes: number;
  itensPublicados: number;
  esgotados: number;
}

export type FiltroDaFila = 'aguardando' | 'andamento' | 'concluidos' | 'desfeitos' | 'todos';

export interface PedidoNaFila {
  numero: string;
  feitoEm: string;
  itemId: number;
  item: string;
  icone: string;
  preco: number;
  /** aberto, concluido, cancelado ou recusado. */
  situacao: string;
  aguardaAprovacao: boolean;
  etapa: number;
  etapas: string[];
  lider: string;
  email: string | null;
  contaId: number;
  /** A escolha numa linha (a turma, a dedicatória, a pergunta, o exemplar). */
  escolha: string | null;
  cidade: string | null;
  rastreio: string | null;
  previsto: string | null;
  fisico: boolean;
}

export interface EnderecoDoPedido {
  nome: string;
  cep: string;
  rua: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  uf: string;
}

export interface EventoDoPedido {
  /** criado, aprovado, etapa, rastreio, previsao, nota, cancelado, recusado ou endereco_apagado. */
  tipo: string;
  etapa: number | null;
  texto: string;
  em: string;
  quem: string | null;
}

export interface PedidoNoPainel {
  resumo: PedidoNaFila;
  endereco: EnderecoDoPedido | null;
  enderecoApagadoEm: string | null;
  opcao: string | null;
  linkDaSala: string | null;
  exemplar: number | null;
  motivo: string | null;
  eventos: EventoDoPedido[];
  saldoDoLider: number;
  podeAprovar: boolean;
  podeRecusar: boolean;
  podeAvancar: boolean;
  proximaEtapa: string | null;
  podeCancelar: boolean;
}

export interface SaldoDaConta {
  contaId: number;
  nome: string;
  email: string;
  saldo: number;
  ganhos: number;
  trocados: number;
}

export interface MovimentoDaConta {
  id: string;
  quando: string;
  /** ganho, boas-vindas, troca (um pedido), devolucao ou ajuste. */
  tipo: string;
  valor: number;
  titulo: string;
  detalhe: string | null;
  pedido: string | null;
}

export interface CreditosDaConta {
  contaId: number;
  nome: string;
  email: string;
  saldo: number;
  ganhos: number;
  trocados: number;
  movimentos: MovimentoDaConta[];
  pedidos: PedidoNaFila[];
}

/** O que o pedido está fazendo agora, em texto (o rótulo da fila e do detalhe). */
export function situacaoDoPedido(p: PedidoNaFila): { texto: string; classe: string } {
  if (p.situacao === 'cancelado') return { texto: 'Cancelado', classe: 'bg-nevoa-2 text-abeto-2 ring-1 ring-linha' };
  if (p.situacao === 'recusado') return { texto: 'Recusado', classe: 'bg-travada-suave text-[#A52B40]' };
  if (p.situacao === 'concluido') return { texto: p.etapas.at(-1) ?? 'Concluído', classe: 'bg-ascensao-suave text-[#17714A]' };
  if (p.aguardaAprovacao) return { texto: 'Aguarda confirmação', classe: 'bg-plato-suave text-[#7A4D00]' };
  return { texto: p.etapas[p.etapa] ?? 'Em andamento', classe: 'bg-nevoa text-abeto ring-1 ring-linha' };
}

const DIA_E_HORA = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});
const DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo' });

/** "12 de dez., 14:05". */
export function diaEHora(iso: string): string {
  return DIA_E_HORA.format(new Date(iso));
}

/** "12 de dez. de 2026". */
export function dia(iso: string): string {
  return DIA.format(new Date(iso));
}

@Service()
export class PedidosDaLojaApi {
  private readonly http = inject(HttpClient);
  private readonly contas = inject(ContasDeTeste);

  resumo(): Promise<ResumoDaLoja> {
    return firstValueFrom(this.http.get<ResumoDaLoja>(API_DA_LOJA));
  }

  ligarTrocas(trocasLigadas: boolean): Promise<ResumoDaLoja> {
    return firstValueFrom(this.http.put<ResumoDaLoja>(`${API_DA_LOJA}/configuracao`, { trocasLigadas }));
  }

  private parametros(situacao: FiltroDaFila, busca: string, item: number | null): HttpParams {
    let p = new HttpParams().set('situacao', situacao);
    if (busca.trim()) p = p.set('busca', busca.trim());
    if (item) p = p.set('item', item);
    return p;
  }

  fila(situacao: FiltroDaFila, busca: string, item: number | null): Promise<PedidoNaFila[]> {
    return firstValueFrom(this.http.get<PedidoNaFila[]>(`${API_DA_LOJA}/pedidos`, { params: this.parametros(situacao, busca, item) }));
  }

  /** O endereço da planilha da fila filtrada (com o endereço completo, para quem entrega). */
  planilha(situacao: FiltroDaFila, busca: string, item: number | null): string {
    return this.contas.endereco(`${API_DA_LOJA}/pedidos.xlsx?${this.parametros(situacao, busca, item).toString()}`);
  }

  pedido(numero: string): Promise<PedidoNoPainel> {
    return firstValueFrom(this.http.get<PedidoNoPainel>(`${API_DA_LOJA}/pedidos/${numero}`));
  }

  aprovar(numero: string): Promise<PedidoNoPainel> {
    return firstValueFrom(this.http.post<PedidoNoPainel>(`${API_DA_LOJA}/pedidos/${numero}/aprovar`, {}));
  }

  recusar(numero: string, motivo: string): Promise<PedidoNoPainel> {
    return firstValueFrom(this.http.post<PedidoNoPainel>(`${API_DA_LOJA}/pedidos/${numero}/recusar`, { motivo }));
  }

  cancelar(numero: string, motivo: string): Promise<PedidoNoPainel> {
    return firstValueFrom(this.http.post<PedidoNoPainel>(`${API_DA_LOJA}/pedidos/${numero}/cancelar`, { motivo }));
  }

  avancar(numero: string, rastreio: string | null, previsto: string | null): Promise<PedidoNoPainel> {
    return firstValueFrom(this.http.post<PedidoNoPainel>(`${API_DA_LOJA}/pedidos/${numero}/avancar`, { rastreio, previsto }));
  }

  rastreio(numero: string, rastreio: string | null): Promise<PedidoNoPainel> {
    return firstValueFrom(this.http.put<PedidoNoPainel>(`${API_DA_LOJA}/pedidos/${numero}/rastreio`, { rastreio }));
  }

  previsao(numero: string, previsto: string | null): Promise<PedidoNoPainel> {
    return firstValueFrom(this.http.put<PedidoNoPainel>(`${API_DA_LOJA}/pedidos/${numero}/previsao`, { previsto }));
  }

  nota(numero: string, texto: string): Promise<PedidoNoPainel> {
    return firstValueFrom(this.http.post<PedidoNoPainel>(`${API_DA_LOJA}/pedidos/${numero}/notas`, { texto }));
  }

  /** Os itens do catálogo, para o filtro da fila (id e nome). */
  itens(): Promise<{ id: number; nome: string }[]> {
    return firstValueFrom(this.http.get<{ id: number; nome: string }[]>(`${API_DA_LOJA}/itens`));
  }

  saldos(busca: string): Promise<SaldoDaConta[]> {
    const params = busca.trim() ? new HttpParams().set('busca', busca.trim()) : undefined;
    return firstValueFrom(this.http.get<SaldoDaConta[]>(`${API_DA_LOJA}/creditos`, { params }));
  }

  creditos(conta: number): Promise<CreditosDaConta> {
    return firstValueFrom(this.http.get<CreditosDaConta>(`${API_DA_LOJA}/creditos/${conta}`));
  }

  ajustar(conta: number, valor: number, motivo: string): Promise<CreditosDaConta> {
    return firstValueFrom(this.http.post<CreditosDaConta>(`${API_DA_LOJA}/creditos/${conta}/ajustes`, { valor, motivo }));
  }
}
