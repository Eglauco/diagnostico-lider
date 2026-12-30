/**
 * Os planos como a pessoa lê: as datas e a palavra do selo. As mesmas regras no servidor (FrasesDosPlanos.java) e no app
 * (app/src/dominio/planos.ts). O preço já vem escrito do servidor ("R$ 49,90 por mês").
 */
export type SituacaoDaVenda = 'DESLIGADO' | 'SEM_VENDA' | 'VENDENDO';
export type Periodo = 'MENSAL' | 'ANUAL';
export type EstadoDaAssinatura =
  'PENDENTE' | 'ATIVA' | 'ATRASADA' | 'SUSPENSA' | 'CANCELADA' | 'ENCERRADA';
/** EM_ANALISE: a pessoa pagou, e o provedor segura o pagamento para conferir antes de aprovar. */
export type EstadoDaCobranca =
  'ABERTA' | 'EM_ANALISE' | 'PAGA' | 'FALHOU' | 'DEVOLVIDA' | 'CONTESTADA' | 'CANCELADA';
/** Por que a pessoa tem o que tem: da equipe, mentora, assinante, com cortesia ou no plano gratuito. */
export type MotivoDoPlano = 'EQUIPE' | 'MENTOR' | 'ASSINATURA' | 'CORTESIA' | 'GRATUITO';

/** O plano de quem está conectado, como vem na sessão. */
export interface PlanoDaPessoa {
  /** O dela: "Gratuito" ou "Premium". */
  nome: string;
  /** O que abre todos os conteúdos. */
  pago: string;
  completo: boolean;
  motivo: MotivoDoPlano;
  /** A da assinatura (nula: não assina). */
  situacao: EstadoDaAssinatura | null;
  /** Até quando o acesso vale, quando tem fim marcado. */
  ate: string | null;
  /** "R$ 49,90 por mês" (nulo: já tem o plano, ou ainda não dá para assinar). */
  preco: string | null;
}

const PARTES = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function partes(data: Date): { dia: string; mes: string; ano: string } {
  const p = Object.fromEntries(PARTES.formatToParts(data).map((x) => [x.type, x.value]));
  return { dia: p['day'], mes: p['month'], ano: p['year'] };
}

/**
 * "27 de janeiro" e, em outro ano, "27 de janeiro de 2027", no dia de Brasília: é por ele que as cobranças contam. O primeiro dia do mês é
 * "1º". O número fica preso ao "de": a linha não quebra entre os dois.
 */
export function diaDoPlano(
  quando: string | Date | null | undefined,
  agora: Date = new Date(),
): string {
  if (!quando) return '';
  const p = partes(new Date(quando));
  const ano = p.ano === partes(agora).ano ? '' : ` de ${p.ano}`;
  return `${p.dia === '1' ? '1º' : p.dia}\u00a0de ${p.mes}${ano}`;
}

/**
 * O plano pago já é público? Com false, os Termos, a política, o suporte, a página de excluir a conta e a página inicial não falam dele, nem
 * no HTML que sai pronto do build. No dia do lançamento, muda para true na mesma entrega da versão nova dos Termos
 * (compartilhado/termos.ts, TermosDeUso.java e app/src/dominio/termos.ts) e antes do app que vende (EXPO_PUBLIC_PLANOS, em app/eas.json): o
 * TextosIguaisTest cobra os três juntos.
 */
export const PLANOS_NO_AR: boolean = false;

/**
 * Dá para assinar também pelos aplicativos? A venda começa pelo site e, com false, nenhuma página pública cita a App Store nem o Google Play
 * na hora de pagar, de cancelar ou de pedir o dinheiro de volta. Muda para true no dia em que o app que vende chegar às lojas
 * (EXPO_PUBLIC_PLANOS igual a "sim" na produção), com uma versão nova no alto da lista dos Termos e da política: o TextosIguaisTest cobra.
 */
export const PLANO_NOS_APPS: boolean = false;

/** Quando vem a próxima cobrança de quem assina agora: o mesmo dia do mês (ou do ano) que vem ou, se ele não existe, o último do mês. */
export function proximaCobranca(periodo: Periodo, de: Date = new Date()): Date {
  // en-CA escreve 2027-01-31: o dia de Brasília, qualquer que seja o relógio do aparelho.
  const [ano, mes, dia] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })
    .format(de)
    .split('-')
    .map(Number);
  const mesDela = mes - 1 + (periodo === 'ANUAL' ? 12 : 1);
  const ultimo = new Date(Date.UTC(ano, mesDela + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mesDela, Math.min(dia, ultimo), 15));
}

/** A palavra do selo nos cartões: o nome do plano, quando ele já diz que é pago ("Premium"); com outro nome, "Assinantes". */
export function palavraDoSelo(plano: string): string {
  const nome = plano.trim();
  return /^premium$/i.test(nome) ? nome : 'Assinantes';
}

/** Quanto o ano sai mais barato que doze meses, em centavos (zero: não sai). */
export function economiaDoAno(mensal: number | undefined, anual: number | undefined): number {
  return mensal && anual ? Math.max(0, mensal * 12 - anual) : 0;
}

/** 4990 vira "R$ 49,90", com o valor preso ao "R$". */
export function reais(centavos: number): string {
  const valor = (centavos / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `R$\u00a0${valor}`;
}
