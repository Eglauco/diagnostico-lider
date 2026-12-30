import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { API_ADMIN } from '../admin-modelos';

/** Os planos no painel (/api/admin/planos): os tipos e as chamadas. Os exclusivos se marcam em /api/admin/conteudos/acesso. */
const API = `${API_ADMIN}/planos`;

/**
 * Em que pé está a venda. DESLIGADO: todos assistem a tudo. SEM_VENDA: os exclusivos estão fechados e ainda não dá para assinar.
 */
export type SituacaoDaVenda = 'DESLIGADO' | 'SEM_VENDA' | 'VENDENDO';
export type Periodo = 'MENSAL' | 'ANUAL';
export type EstadoDaAssinatura =
  'PENDENTE' | 'ATIVA' | 'ATRASADA' | 'SUSPENSA' | 'CANCELADA' | 'ENCERRADA';
export type EstadoDaCobranca =
  'ABERTA' | 'EM_ANALISE' | 'PAGA' | 'FALHOU' | 'DEVOLVIDA' | 'CONTESTADA' | 'CANCELADA';
/** Por que a pessoa tem o plano que tem. */
export type Motivo = 'EQUIPE' | 'MENTOR' | 'ASSINATURA' | 'CORTESIA' | 'GRATUITO';
export type Quem = 'LIDER' | 'EQUIPE' | 'PROVEDOR' | 'SISTEMA';

export interface PainelDosPlanos {
  situacao: SituacaoDaVenda;
  configuracao: ConfiguracaoDosPlanos;
  /** Quem recebe os pagamentos (nulo: nenhum ligado neste servidor). */
  provedor: string | null;
  /** É o provedor de teste: nenhum dinheiro de verdade passa por ele. */
  deMentira: boolean;
  /** As lojas de aplicativos, que vendem dentro do app. */
  lojas: LojaNoPainel[];
  planos: PlanoNoPainel[];
  numeros: NumerosDosPlanos;
  pendencias: PendenciasDosPlanos;
  /** Os exclusivos que mais gente sem o plano tentou abrir. */
  procurados: Procurado[];
  /** Os conteúdos de onde as pessoas saíram para assinar. */
  levaram: Procurado[];
}

export interface LojaNoPainel {
  codigo: 'apple' | 'google';
  nome: string;
  /** As chaves dela estão neste servidor. */
  ligada: boolean;
  /** O código da assinatura mensal, que precisa existir na loja (nulo: desligada). */
  produto: string | null;
}

/** "no site, na App Store e no Google Play": onde dá para assinar (vazio: nada recebe os pagamentos ainda). */
export function ondeSeAssina(p: PainelDosPlanos): string {
  const lojas = p.lojas.filter((l) => l.ligada);
  return new Intl.ListFormat('pt-BR').format([
    ...(p.provedor ? ['no site'] : []),
    ...lojas.map((l) => (l.codigo === 'google' ? 'no ' : 'na ') + l.nome),
  ]);
}

export interface ConfiguracaoDosPlanos {
  exclusivosValem: boolean;
  vendasAbertas: boolean;
  diasDeTolerancia: number;
  alteradaEm: string | null;
  alteradaPor: string | null;
}

export interface PlanoNoPainel {
  codigo: string;
  nome: string;
  frase: string;
  beneficios: string[];
  /** O que abre os exclusivos. */
  pago: boolean;
  atualizadoEm: string | null;
  atualizadoPor: string | null;
  precos: PrecoNoPainel[];
}

export interface PrecoNoPainel {
  periodo: Periodo;
  centavos: number;
  /** "R$ 49,90 por mês". */
  texto: string;
  criadoEm: string;
  criadoPor: string | null;
}

/** Do lado que o painel está vendo: os líderes ou as contas de teste. */
export interface NumerosDosPlanos {
  assinando: number;
  emAtraso: number;
  cancelando: number;
  encerradas: number;
  naoPagaram: number;
  cortesias: number;
  interessados: number;
  /** Quanto as assinaturas de hoje pagam por mês, antes das tarifas (o anual dividido por 12). */
  receitaPorMes: string;
  comecaramNoMes: number;
  cancelaramNoMes: number;
  /** Os conteúdos publicados: os que todos assistem e os só de quem assina. */
  abertos: number;
  exclusivos: number;
}

export interface PendenciasDosPlanos {
  contestadas: Contestada[];
  devolucoes: Pendencia[];
  semResposta: Pendencia[];
  avisos: AvisoComErro[];
}

/** Uma cobrança contestada no banco que a empresa ainda pode responder, no painel do provedor. */
export interface Contestada {
  assinatura: number;
  /** Nula: a pessoa excluiu a conta. */
  conta: number | null;
  nome: string | null;
  teste: boolean;
  valor: string;
  /** "7 de janeiro, às 17h". */
  ate: string;
  provedor: string;
  /** O código da cobrança lá. */
  referencia: string;
}

/** Uma assinatura com algo por fazer no provedor. */
export interface Pendencia {
  assinatura: number;
  /** Nula: a pessoa excluiu a conta. */
  conta: number | null;
  nome: string | null;
  teste: boolean;
  valor: string;
  desde: string | null;
  provedor: string;
  referencia: string | null;
  /** O provedor não devolve por aqui: a equipe devolve no painel dele. */
  naMao: boolean;
  tentativas: number;
  erro: string | null;
}

export interface AvisoComErro {
  id: number;
  provedor: string;
  tipo: string;
  recebidoEm: string;
  tentativas: number;
  erro: string | null;
}

export interface Procurado {
  conteudo: string;
  pessoas: number;
}

export type FiltroDePessoas =
  | 'assinando'
  | 'em-atraso'
  | 'cancelando'
  | 'encerradas'
  | 'nao-pagaram'
  | 'cortesias'
  | 'interessados';

export interface PessoaNaLista {
  conta: number | null;
  nome: string | null;
  email: string | null;
  /** O da assinatura (nulo nas cortesias e em quem pediu para saber). */
  estado: EstadoDaAssinatura | null;
  preco: string | null;
  /** O motivo da cortesia ou do cancelamento, ou o conteúdo que ela queria ver. */
  detalhe: string | null;
  desde: string;
  ate: string | null;
}

export interface Pessoas {
  pessoas: PessoaNaLista[];
  /** Quantas há no filtro. */
  total: number;
}

export interface ContaAchada {
  conta: number;
  nome: string;
  email: string;
}

/** O plano de uma pessoa, com tudo o que já aconteceu. */
export interface FichaDoPlano {
  conta: number;
  nome: string;
  email: string;
  teste: boolean;
  desde: string;
  /** Nulo: a chave dos exclusivos está desligada, e todos assistem a tudo. */
  plano: string | null;
  completo: boolean;
  motivo: Motivo | null;
  ate: string | null;
  cortesia: CortesiaNoPainel | null;
  assinaturas: AssinaturaNoPainel[];
}

export interface CortesiaNoPainel {
  id: number;
  motivo: string;
  desde: string;
  ate: string | null;
  dadaPor: string | null;
}

export interface AssinaturaNoPainel {
  id: number;
  codigo: string;
  estado: EstadoDaAssinatura;
  preco: string;
  /** "Visa final 4242" ou "Pix". */
  pagamento: string | null;
  provedor: string;
  referencia: string | null;
  /** O conteúdo de onde ela saiu para assinar. */
  veioDe: string | null;
  criadaEm: string;
  comecouEm: string | null;
  valeAte: string | null;
  canceladaEm: string | null;
  canceladaPor: Quem | null;
  motivo: string | null;
  encerradaEm: string | null;
  /** O dinheiro ainda não voltou para ela. */
  aDevolverDesde: string | null;
  /** A pessoa pagou, e o provedor segura o pagamento para conferir. */
  emAnalise: boolean;
  /** Essa análise recusou o primeiro pagamento, e ela ainda não pagou de outro jeito. */
  naoAprovada: boolean;
  conferidaEm: string | null;
  /** A frase que ela marcou antes de pagar, e com que versão dos Termos de uso. */
  aceite: string;
  termos: string;
  podeCancelar: boolean;
  /** Quanto a pessoa recebe se a equipe devolver agora, "R$ 49,90" (nulo: não há o que devolver). */
  devolucao: string | null;
  /** A loja de aplicativos em que só a própria pessoa cancela e pede o dinheiro de volta (nula: dá para fazer daqui). */
  soNaLoja: string | null;
  cobrancas: CobrancaNoPainel[];
  historico: PassagemNoPainel[];
}

export interface CobrancaNoPainel {
  em: string;
  /** O dia em que ela venceria, quando foi paga antes dele, como na troca do cartão (nulo: paga no dia). */
  venceria: string | null;
  valor: string;
  estado: EstadoDaCobranca;
  pagamento: string | null;
  recibo: string | null;
  referencia: string | null;
}

export interface PassagemNoPainel {
  em: string;
  passo: string;
  quem: Quem;
  /** Quem da equipe fez (nulo: não foi a equipe). */
  nome: string | null;
  texto: string | null;
}

export interface DadosDoPlano {
  nome: string;
  frase: string;
  beneficios: string[];
}

/** Os limites (os mesmos do PlanosDoPainel). */
export const LIMITES_DOS_PLANOS = {
  nome: 40,
  frase: 200,
  beneficios: 8,
  beneficio: 90,
  motivoDaCortesia: 200,
  motivo: 300,
  tolerancia: 30,
  porPagina: 50,
} as const;

const NEUTRO = 'bg-nevoa-2 text-abeto-2 ring-1 ring-linha';
const BOM = 'bg-ascensao-suave text-[#17714A]';
const ATENCAO = 'bg-plato-suave text-[#7A4D00]';
const RUIM = 'bg-travada-suave text-[#A52B40]';

export interface Rotulo {
  texto: string;
  classe: string;
}

export const SITUACOES: Record<SituacaoDaVenda, Rotulo> = {
  DESLIGADO: { texto: 'Desligado', classe: NEUTRO },
  SEM_VENDA: { texto: 'Sem venda', classe: ATENCAO },
  VENDENDO: { texto: 'À venda', classe: BOM },
};

export const ESTADOS_DA_ASSINATURA: Record<EstadoDaAssinatura, Rotulo> = {
  PENDENTE: { texto: 'Não pagou', classe: NEUTRO },
  ATIVA: { texto: 'Assinando', classe: BOM },
  ATRASADA: { texto: 'Em atraso', classe: ATENCAO },
  SUSPENSA: { texto: 'Em atraso, sem acesso', classe: RUIM },
  CANCELADA: { texto: 'Não renova mais', classe: ATENCAO },
  ENCERRADA: { texto: 'Encerrada', classe: NEUTRO },
};

export const ESTADOS_DA_COBRANCA: Record<EstadoDaCobranca, Rotulo> = {
  ABERTA: { texto: 'A pagar', classe: NEUTRO },
  EM_ANALISE: { texto: 'Em análise', classe: ATENCAO },
  PAGA: { texto: 'Paga', classe: BOM },
  FALHOU: { texto: 'Recusada', classe: RUIM },
  DEVOLVIDA: { texto: 'Devolvida', classe: ATENCAO },
  CONTESTADA: { texto: 'Contestada no banco', classe: RUIM },
  CANCELADA: { texto: 'Cancelada', classe: NEUTRO },
};

/** O que aconteceu com a assinatura, no histórico. */
export const PASSOS: Record<string, string> = {
  PEDIU: 'Foi para o pagamento',
  COMECOU: 'Pagou, e a assinatura começou',
  RENOVOU: 'Renovou',
  FALHOU: 'O pagamento da renovação não passou',
  NAO_APROVOU: 'O pagamento não foi aprovado na análise do provedor',
  SUSPENDEU: 'O acesso fechou por falta de pagamento',
  VOLTOU: 'Pagou, e o acesso voltou',
  CANCELOU: 'Cancelou a renovação',
  DESFEZ_CANCELAMENTO: 'Desfez o cancelamento',
  ENCERROU: 'A assinatura terminou',
  DESISTIU: 'Desistiu, com o dinheiro de volta',
  DEVOLVEU: 'O dinheiro foi devolvido',
  CONTESTOU: 'A pessoa contestou a cobrança no banco',
  EM_DOBRO: 'Pagou duas vezes: a segunda volta para ela',
  PAGOU_DEPOIS: 'Um pagamento caiu depois do fim: ele volta para a pessoa',
  TROCOU_PAGAMENTO: 'Trocou a forma de pagamento',
};

export const QUEM_FEZ: Record<Quem, string> = {
  LIDER: 'pela pessoa',
  EQUIPE: 'pela equipe',
  PROVEDOR: 'pelo provedor',
  SISTEMA: 'sozinho',
};

const DIA = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});
const DIA_E_HORA = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

/** "27 de dez. de 2026", no dia de Brasília: é por ele que as cobranças contam. */
export function dia(iso: string | null): string {
  return iso ? DIA.format(new Date(iso)) : '';
}

/** "27 de dez. de 2026, 14:05". */
export function diaEHora(iso: string | null): string {
  return iso ? DIA_E_HORA.format(new Date(iso)) : '';
}

/** "49,90" vira 4990; "1.200" e "R$ 1.200,00" também valem. Nulo: não é um valor. */
export function lerReais(texto: string): number | null {
  const limpo = texto.replace(/R\$|\s/g, '');
  const partes = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(limpo);
  if (!partes) return null;
  return Number(partes[1].replaceAll('.', '')) * 100 + Number((partes[2] ?? '').padEnd(2, '0'));
}

/** 4990 vira "49,90", para o campo. */
export function escreverReais(centavos: number): string {
  return (centavos / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

@Service()
export class PlanosApi {
  private readonly http = inject(HttpClient);

  painel(): Promise<PainelDosPlanos> {
    return firstValueFrom(this.http.get<PainelDosPlanos>(API));
  }

  /** Só o que vai no pedido muda. */
  configurar(
    mudanca: Partial<
      Pick<ConfiguracaoDosPlanos, 'exclusivosValem' | 'vendasAbertas' | 'diasDeTolerancia'>
    >,
  ): Promise<PainelDosPlanos> {
    return firstValueFrom(this.http.put<PainelDosPlanos>(`${API}/configuracao`, mudanca));
  }

  salvarPlano(codigo: string, dados: DadosDoPlano): Promise<PainelDosPlanos> {
    return firstValueFrom(this.http.put<PainelDosPlanos>(`${API}/plano/${codigo}`, dados));
  }

  mudarPreco(codigo: string, periodo: Periodo, centavos: number): Promise<PainelDosPlanos> {
    return firstValueFrom(
      this.http.put<PainelDosPlanos>(`${API}/plano/${codigo}/precos/${periodo}`, { centavos }),
    );
  }

  tirarPreco(codigo: string, periodo: Periodo): Promise<PainelDosPlanos> {
    return firstValueFrom(
      this.http.delete<PainelDosPlanos>(`${API}/plano/${codigo}/precos/${periodo}`),
    );
  }

  pessoas(filtro: FiltroDePessoas, busca: string, pagina: number): Promise<Pessoas> {
    let params = new HttpParams().set('filtro', filtro);
    if (busca.trim()) params = params.set('busca', busca.trim());
    if (pagina) params = params.set('pagina', pagina);
    return firstValueFrom(this.http.get<Pessoas>(`${API}/pessoas`, { params }));
  }

  ficha(conta: number): Promise<FichaDoPlano> {
    return firstValueFrom(this.http.get<FichaDoPlano>(`${API}/pessoas/${conta}`));
  }

  contas(busca: string): Promise<ContaAchada[]> {
    return firstValueFrom(
      this.http.get<ContaAchada[]>(`${API}/contas`, { params: { busca: busca.trim() } }),
    );
  }

  /** ate: o último dia que vale, "2027-03-31" (nulo: sem prazo). */
  darCortesia(conta: number, motivo: string, ate: string | null): Promise<FichaDoPlano> {
    return firstValueFrom(this.http.post<FichaDoPlano>(`${API}/cortesias`, { conta, motivo, ate }));
  }

  encerrarCortesia(id: number): Promise<FichaDoPlano> {
    return firstValueFrom(this.http.delete<FichaDoPlano>(`${API}/cortesias/${id}`));
  }

  /** Pergunta ao provedor como a assinatura está agora. */
  conferir(assinatura: number): Promise<FichaDoPlano | null> {
    return firstValueFrom(
      this.http.post<FichaDoPlano | null>(`${API}/assinaturas/${assinatura}/conferir`, {}),
    );
  }

  cancelar(assinatura: number, motivo: string): Promise<FichaDoPlano | null> {
    return firstValueFrom(
      this.http.post<FichaDoPlano | null>(`${API}/assinaturas/${assinatura}/cancelar`, { motivo }),
    );
  }

  devolver(assinatura: number, motivo: string): Promise<FichaDoPlano | null> {
    return firstValueFrom(
      this.http.post<FichaDoPlano | null>(`${API}/assinaturas/${assinatura}/devolver`, { motivo }),
    );
  }

  /** Pede de novo ao provedor, agora, tudo o que ele ainda não fez. */
  pedirDeNovo(): Promise<PainelDosPlanos> {
    return firstValueFrom(this.http.post<PainelDosPlanos>(`${API}/pedidos/de-novo`, {}));
  }

  repetirAviso(id: number): Promise<PainelDosPlanos> {
    return firstValueFrom(this.http.post<PainelDosPlanos>(`${API}/avisos/${id}/repetir`, {}));
  }
}
