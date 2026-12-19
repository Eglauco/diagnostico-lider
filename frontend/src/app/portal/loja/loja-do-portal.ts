import { HttpClient } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { problemaDe } from '../../api/diagnostico-api';
import { ContaPortal } from '../conta/conta-portal';
import {
  Endereco,
  fmt,
  ItemDaLoja,
  Movimento,
  Pedido,
  prazo,
  semanasAte,
  SituacaoDoPedido,
  TipoDeMovimento,
} from './dados-da-loja';

const API = '/api/portal/loja';

export type Situacao = 'trocar' | 'quase' | 'adiante' | 'esgotado' | 'em-breve' | 'limite' | 'consulta';

/** Como o item está para você agora: o rótulo (com ícone, nunca só cor), o texto e o progresso. */
export interface EstadoDoItem {
  situacao: Situacao;
  titulo: string;
  texto: string;
  faltam: number;
  /** De 0 a 1: quanto do preço o seu saldo já cobre. */
  progresso: number;
  /** Mostrar a barra (não aparece quando o item não está ao seu alcance por outro motivo). */
  barra: boolean;
}

/** O que a confirmação manda junto com o pedido. */
export interface EscolhaDaTroca {
  /** A turma ou o horário (o id da opção). */
  opcao?: string;
  /** A pergunta, o nome da dedicatória ou o e-mail da cópia da carta. */
  texto?: string;
  comDedicatoria?: boolean;
  semNome?: boolean;
  endereco?: Endereco;
  guardarEndereco?: boolean;
}

/** O resultado da confirmação: o pedido feito, ou a falha (nada gasto) com o motivo e o campo, se houver. */
export type ResultadoDaTroca =
  | { tipo: 'feito'; pedido: Pedido }
  | { tipo: 'falha'; codigo: string; texto: string; campo: string | null };

/** Os pedidos para você: ligados, ou o motivo (a chave geral, a da empresa ou a conta da equipe). */
export interface Trocas {
  ligadas: boolean;
  motivo: 'geral' | 'empresa' | 'equipe' | null;
  empresa: string | null;
}

interface MovimentoDaApi extends Omit<Movimento, 'quando'> {
  quando: string;
}

interface PedidoDaApi extends Omit<Pedido, 'feitoEm' | 'datas' | 'previsto' | 'cancelado'> {
  feitoEm: string;
  datas: (string | null)[];
  previsto: string | null;
  cancelado: string | null;
}

interface Vitrine {
  trocas: Trocas;
  saldo: number;
  reservado: number;
  noMes: number;
  mes: string;
  porSemana: number | null;
  meta: string | null;
  emAndamento: number;
  boasVindas: MovimentoDaApi | null;
  endereco: Endereco | null;
  avisos: string[];
  trocasNoMes: number;
  limiteDoMes: number;
  itens: ItemDaLoja[];
}

function data(valor: string | null): Date | null {
  return valor ? new Date(valor) : null;
}

function movimento(m: MovimentoDaApi): Movimento {
  return { ...m, quando: new Date(m.quando), tipo: m.tipo as TipoDeMovimento };
}

function pedido(p: PedidoDaApi): Pedido {
  return {
    ...p,
    feitoEm: new Date(p.feitoEm),
    datas: p.datas.map(data),
    previsto: data(p.previsto),
    cancelado: data(p.cancelado),
    situacao: p.situacao as SituacaoDoPedido,
  };
}

/**
 * A Loja do Portal do Líder (/api/portal/loja): a vitrine com o seu saldo e o estado de cada item (o servidor
 * diz o que bloqueia o pedido), a meta, o "Avise-me", os pedidos e o extrato. As páginas chamam
 * `carregar()` ao abrir; um pedido novo e o cancelamento atualizam tudo.
 */
@Service()
export class LojaDoPortal {
  private readonly http = inject(HttpClient);
  private readonly conta = inject(ContaPortal);

  private readonly vitrine = signal<Vitrine | null>(null);
  /** A empresa que a equipe via na última leitura: se ela mudou, a vitrine é lida de novo. */
  private visaoLida: number | null | undefined;
  readonly carregando = signal(false);
  readonly erro = signal<string | null>(null);
  readonly pedidos = signal<Pedido[]>([]);
  readonly pedidosCarregados = signal(false);
  /** O extrato, do mais recente ao mais antigo. */
  readonly movimentos = signal<Movimento[]>([]);
  readonly extratoCarregado = signal(false);

  readonly pronta = computed(() => this.vitrine() !== null);
  readonly itens = computed<ItemDaLoja[]>(() => this.vitrine()?.itens ?? []);
  private readonly porId = computed(() => new Map(this.itens().map((i) => [i.id, i])));
  readonly saldo = computed(() => this.vitrine()?.saldo ?? 0);
  readonly reservado = computed(() => this.vitrine()?.reservado ?? 0);
  readonly noMes = computed(() => this.vitrine()?.noMes ?? 0);
  readonly mes = computed(() => this.vitrine()?.mes ?? '');
  readonly porSemana = computed(() => this.vitrine()?.porSemana ?? null);
  readonly trocas = computed<Trocas>(() => this.vitrine()?.trocas ?? { ligadas: false, motivo: 'geral', empresa: null });
  readonly trocasLigadas = computed(() => this.trocas().ligadas);
  readonly empresa = computed(() => this.trocas().empresa);
  readonly emAndamento = computed(() => this.vitrine()?.emAndamento ?? 0);
  readonly trocasNoMes = computed(() => this.vitrine()?.trocasNoMes ?? 0);
  readonly limiteDoMes = computed(() => this.vitrine()?.limiteDoMes ?? 3);
  readonly endereco = computed(() => this.vitrine()?.endereco ?? null);
  readonly meta = computed(() => this.vitrine()?.meta ?? null);
  readonly avisos = computed<ReadonlySet<string>>(() => new Set(this.vitrine()?.avisos ?? []));
  /** As boas-vindas recentes (os primeiros 14 dias), para a faixa de boas-vindas da vitrine. */
  readonly boasVindas = computed(() => {
    const b = this.vitrine()?.boasVindas;
    return b ? movimento(b) : null;
  });
  readonly itemDaMeta = computed(() => {
    const id = this.meta();
    return id ? (this.porId().get(id) ?? null) : null;
  });
  /** Os itens pela escada de preços. */
  readonly escada = computed(() => [...this.itens()].sort((a, b) => a.preco - b.preco));
  /** Quantos itens o seu saldo já alcança. */
  readonly alcancados = computed(() => this.itens().filter((i) => i.preco <= this.saldo()).length);
  /** O primeiro item acima do seu saldo. */
  readonly proximoDegrau = computed(() => this.escada().find((i) => i.preco > this.saldo()) ?? null);
  /** O item mais barato (o "primeiro item da Loja"). */
  readonly maisBarato = computed(() => this.escada()[0] ?? null);

  item(id: string | null | undefined): ItemDaLoja | null {
    return id ? (this.porId().get(id) ?? null) : null;
  }

  /** Lê a vitrine (o saldo, o catálogo, a meta). Sem `forcar`, só a primeira vez ou depois de um erro. */
  async carregar(forcar = true): Promise<void> {
    const visao = this.conta.visao()?.empresaId;
    if (!forcar && this.vitrine() && visao === this.visaoLida) return;
    this.carregando.set(true);
    try {
      this.vitrine.set(await firstValueFrom(this.http.get<Vitrine>(API)));
      this.visaoLida = visao;
      this.erro.set(null);
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para abrir a Loja agora.');
    } finally {
      this.carregando.set(false);
    }
  }

  async carregarPedidos(): Promise<void> {
    try {
      const lista = await firstValueFrom(this.http.get<PedidoDaApi[]>(`${API}/pedidos`));
      this.pedidos.set(lista.map(pedido));
      this.pedidosCarregados.set(true);
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para abrir os seus pedidos agora.');
    }
  }

  async carregarExtrato(): Promise<void> {
    try {
      const r = await firstValueFrom(this.http.get<{ saldo: number; movimentos: MovimentoDaApi[] }>(`${API}/extrato`));
      this.movimentos.set(r.movimentos.map(movimento));
      this.extratoCarregado.set(true);
    } catch (e) {
      this.erro.set(problemaDe(e).detail ?? 'Não deu para abrir o extrato agora.');
    }
  }

  /** O pedido ainda não terminou nem foi cancelado. */
  aberto(p: Pedido): boolean {
    return p.situacao === 'aberto';
  }

  /** Como o item está para você (lê os sinais: serve em template e em computed). */
  estado(item: ItemDaLoja): EstadoDoItem {
    const saldo = this.saldo();
    const faltam = Math.max(0, item.preco - saldo);
    const progresso = Math.min(1, saldo / item.preco);
    const base = { faltam, progresso, barra: false };
    const b = item.bloqueio;
    if (b) return { ...base, situacao: b.situacao, titulo: b.titulo, texto: b.texto };
    if (!faltam) return { ...base, situacao: 'trocar', titulo: 'Dá para pedir', texto: 'Seu saldo já basta.', progresso: 1 };
    const semanas = semanasAte(faltam, this.porSemana());
    const quase = faltam <= item.preco * 0.2 || semanas <= 4;
    return {
      ...base,
      barra: true,
      situacao: quase ? 'quase' : 'adiante',
      titulo: quase ? 'Quase lá' : 'Mais adiante',
      texto: `Faltam ${fmt(faltam)}, ${prazo(faltam, this.porSemana())}.`,
    };
  }

  /** Fixa (ou tira) a meta. Muda na hora e volta atrás se o servidor recusar. */
  async fixarMeta(id: string | null): Promise<void> {
    const antes = this.meta();
    this.mudar((v) => ({ ...v, meta: id }));
    try {
      await firstValueFrom(this.http.put(`${API}/meta`, { item: id }));
    } catch (e) {
      this.mudar((v) => ({ ...v, meta: antes }));
      this.erro.set(problemaDe(e).detail ?? 'Não deu para mudar a meta agora.');
    }
  }

  /** Liga ou desliga o "Avise-me" do item. */
  async avisar(id: string): Promise<void> {
    const ligado = !this.avisos().has(id);
    const trocar = (lista: string[], ligar: boolean) => (ligar ? [...lista, id] : lista.filter((x) => x !== id));
    this.mudar((v) => ({ ...v, avisos: trocar(v.avisos, ligado) }));
    try {
      await firstValueFrom(this.http.put(`${API}/avisos/${encodeURIComponent(id)}`, { ligado }));
    } catch (e) {
      this.mudar((v) => ({ ...v, avisos: trocar(v.avisos, !ligado) }));
      this.erro.set(problemaDe(e).detail ?? 'Não deu para guardar o aviso agora.');
    }
  }

  /** Faz o pedido do item. Feito ou não, a vitrine é lida de novo (o saldo, as vagas, a tiragem). */
  async trocar(item: ItemDaLoja, e: EscolhaDaTroca): Promise<ResultadoDaTroca> {
    try {
      const r = await firstValueFrom(
        this.http.post<{ pedido: PedidoDaApi; saldo: number }>(`${API}/trocas`, {
          item: item.id,
          opcao: e.opcao ? Number(e.opcao) : null,
          texto: e.texto ?? null,
          comDedicatoria: e.comDedicatoria ?? null,
          semNome: e.semNome ?? null,
          endereco: e.endereco ?? null,
          guardarEndereco: !!e.guardarEndereco,
        }),
      );
      const feito = pedido(r.pedido);
      this.mudar((v) => ({ ...v, saldo: r.saldo }));
      this.pedidos.update((l) => [feito, ...l.filter((p) => p.numero !== feito.numero)]);
      void this.carregar();
      this.extratoCarregado.set(false);
      return { tipo: 'feito', pedido: feito };
    } catch (erro) {
      const p = problemaDe(erro) as { detail?: string; codigo?: string; campos?: Record<string, string>; status: number };
      const campo = p.campos ? (Object.keys(p.campos)[0] ?? null) : null;
      void this.carregar();
      return {
        tipo: 'falha',
        codigo: p.codigo ?? (campo ? 'campo' : 'erro'),
        texto: p.detail ?? 'Não deu para fazer o pedido agora. Nenhum crédito foi usado.',
        campo,
      };
    }
  }

  /** Cancela o pedido; os créditos voltam na hora. Devolve o problema, se houver. */
  async cancelar(numero: string): Promise<string | null> {
    try {
      const r = await firstValueFrom(this.http.post<{ pedido: PedidoDaApi; saldo: number }>(`${API}/pedidos/${numero}/cancelar`, {}));
      const atualizado = pedido(r.pedido);
      this.pedidos.update((l) => l.map((p) => (p.numero === numero ? atualizado : p)));
      this.mudar((v) => ({ ...v, saldo: r.saldo }));
      void this.carregar();
      this.extratoCarregado.set(false);
      return null;
    } catch (e) {
      return problemaDe(e).detail ?? 'Não deu para cancelar agora.';
    }
  }

  /** Apaga o endereço guardado para os próximos pedidos. */
  async esquecerEndereco(): Promise<void> {
    await firstValueFrom(this.http.delete(`${API}/endereco`));
    this.mudar((v) => ({ ...v, endereco: null }));
  }

  /** Itens para a próxima meta: os primeiros acima do saldo que ainda dá para pedir (menos `exceto`). */
  sugestoes(exceto: string | null, quantos = 2): ItemDaLoja[] {
    return this.escada()
      .filter((i) => i.id !== exceto && i.preco > this.saldo() && !i.bloqueio)
      .slice(0, quantos);
  }

  private mudar(f: (v: Vitrine) => Vitrine): void {
    const v = this.vitrine();
    if (v) this.vitrine.set(f(v));
  }
}

/** O ícone de cada estado (o rótulo nunca depende só da cor). */
export const ICONE_DA_SITUACAO = {
  trocar: 'ok',
  quase: 'raio',
  adiante: 'relogio',
  esgotado: 'alerta',
  'em-breve': 'calendario',
  limite: 'cadeado',
  consulta: 'olho',
} as const satisfies Record<Situacao, string>;
