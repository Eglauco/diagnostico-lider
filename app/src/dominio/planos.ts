/**
 * Os planos no app: o que muda para quem não tem o que abre todos os conteúdos. Quem tranca é o servidor (o conteúdo fechado chega sem
 * os vídeos); aqui só se conta isso bem. CÓPIA das regras de frontend/src/app/compartilhado/planos.ts e de
 * frontend/src/app/portal/planos/planos-do-portal.ts: mude juntos. A diferença: aqui, quem vende é a loja do celular (api/compras.ts), com
 * o preço dela. O do site não aparece em tela nenhuma. É o que as lojas pedem.
 */
import { Platform } from 'react-native';

import type { MeuPlano } from '@/api/tipos';

import type { Titulo } from './catalogo';

/**
 * O que o app faz com os planos. É decidido quando ele é gerado (EXPO_PUBLIC_PLANOS), nunca por uma chave do servidor: as lojas não aceitam
 * um app que muda depois de aprovado. São três, e os três precisam funcionar:
 * - "sim": fala deles e vende o pago, pela loja do celular. Nenhum texto cita outro lugar para assinar;
 * - "site": fala deles, não vende nada e diz, só em texto, que a assinatura é feita no site: sem link, sem botão e sem preço. É o que o
 *   Google aceita de um app que não vende nada dentro. A Apple não aceita: no iPhone, "site" é o mesmo que nada;
 * - nada: aqui não se lê "Premium", "plano" nem "grátis", e um conteúdo que não abre só diz que não abre.
 */
const MODO = process.env.EXPO_PUBLIC_PLANOS;
export const VENDE_NO_APP: boolean = MODO === 'sim';
export const PLANOS_NO_APP: boolean = VENDE_NO_APP || (MODO === 'site' && Platform.OS !== 'ios');

export type SituacaoDaVenda = 'DESLIGADO' | 'SEM_VENDA' | 'VENDENDO';
export type Periodo = 'MENSAL' | 'ANUAL';
export type EstadoDaAssinatura = 'PENDENTE' | 'ATIVA' | 'ATRASADA' | 'SUSPENSA' | 'CANCELADA' | 'ENCERRADA';
/** EM_ANALISE: a pessoa pagou, e quem recebe segura o pagamento para conferir antes de aprovar. */
export type EstadoDaCobranca = 'ABERTA' | 'EM_ANALISE' | 'PAGA' | 'FALHOU' | 'DEVOLVIDA' | 'CONTESTADA' | 'CANCELADA';
/** Por que a pessoa tem o que tem: da equipe, mentora, assinante, com cortesia ou no plano gratuito. */
export type MotivoDoPlano = 'EQUIPE' | 'MENTOR' | 'ASSINATURA' | 'CORTESIA' | 'GRATUITO';

/** O plano de quem está no app, como vem na sessão. O servidor também manda o preço do site: ele não entra aqui para nenhuma tela usar. */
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
}

/** O que a pessoa tocou e não abre. */
export type OQueFechou = 'conteudo' | 'aula' | 'avaliacao' | 'material';

/** O selo de um cartaz. */
export interface Sinal {
  palavra: string;
  /** A palavra aparece no cartaz (senão, só o cadeado). */
  escrita: boolean;
  /** O que o leitor de tela ouve. */
  falado: string;
  gratis: boolean;
}

const FUSO = 'America/Sao_Paulo';
// Três formatos, e não um com formatToParts: o motor do app no Android não tem esse.
const DIA = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: 'numeric' });
const MES = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, month: 'long' });
const ANO = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, year: 'numeric' });

/**
 * "27 de janeiro" e, em outro ano, "27 de janeiro de 2027", no dia de Brasília: é por ele que as cobranças contam. O primeiro
 * dia do mês é "1º". O número fica preso ao "de": a linha não quebra entre os dois.
 */
export function diaDoPlano(quando: string | null | undefined, agora = new Date()): string {
  if (!quando) return '';
  const data = new Date(quando);
  const dia = DIA.format(data);
  const ano = ANO.format(data);
  return `${dia === '1' ? '1º' : dia}\u00a0de ${MES.format(data)}${ano === ANO.format(agora) ? '' : ` de ${ano}`}`;
}

/** A palavra do selo: o nome do plano, quando ele já diz que é pago ("Premium"); com outro nome, "Assinantes". */
export function palavraDoSelo(plano: string): string {
  const nome = plano.trim();
  return /^premium$/i.test(nome) ? nome : 'Assinantes';
}

/**
 * O que diz todo botão que leva à tela do plano pago: "Seja Premium" (com um nome que não serve de adjetivo, "Assinar"). Ele fala do plano
 * inteiro, nunca de desbloquear um conteúdo só: foi o que confundiu quem usou.
 */
export const conviteDo = (plano: PlanoDaPessoa): string =>
  palavraDoSelo(plano.pago) === plano.pago ? `Seja ${plano.pago}` : 'Assinar';

/** Mais da metade do catálogo é do plano pago: quem ganha a palavra é o gratuito, e o cadeado fica sozinho nos outros. */
export const quaseTudoFechado = (titulos: Titulo[]): boolean =>
  titulos.filter((t) => t.bloqueado).length * 2 > titulos.length;

const GRATIS: Sinal = { palavra: 'Grátis', escrita: true, falado: 'Grátis', gratis: true };

/** O selo de um conteúdo para esta pessoa (nulo: nenhum). Marca-se o que é raro: com muitos fechados, a palavra vai nos gratuitos. */
export function sinalDe(t: Titulo, plano: PlanoDaPessoa | null, muitos: boolean): Sinal | null {
  if (!plano || plano.completo) return null;
  if (t.bloqueado) {
    const palavra = palavraDoSelo(plano.pago);
    const falado = palavra === 'Assinantes' ? 'para assinantes' : palavra;
    return { palavra, escrita: !muitos, falado, gratis: false };
  }
  return !t.exclusivo && muitos ? GRATIS : null;
}

/** Tem um plano que é dela, e não o da equipe ou o dos mentores: é quem vê "Meu plano" no menu. */
export const temMeuPlano = (p: PlanoDaPessoa | null): boolean => !!p && p.motivo !== 'EQUIPE' && p.motivo !== 'MENTOR';

/** A assinatura existe e parou no pagamento: o caminho é acertar, e não assinar de novo. */
export const estaEmPausa = (p: PlanoDaPessoa | null): boolean => p?.situacao === 'SUSPENSA';

/** O que a sessão diz é o que a tela do plano acabou de ler? Se não, ele mudou por outro lado (o site, um pagamento, a equipe). */
export function mesmoPlano(meu: MeuPlano, sessao: PlanoDaPessoa | null): boolean {
  if (!sessao) return meu.motivo === 'GRATUITO' || meu.motivo === 'ASSINATURA';
  return (
    sessao.completo === meu.completo &&
    sessao.motivo === meu.motivo &&
    sessao.ate === meu.ate &&
    sessao.situacao === (meu.assinatura?.estado ?? null)
  );
}

// ---------------------------------------------------------------- os textos

/** O que o leitor de tela ouve depois do nome do que não abre (plano nulo: o app não fala deles). */
export const oQueNaoAbre = (plano: PlanoDaPessoa | null): string =>
  plano ? `faz parte do ${plano.pago}` : 'não abre na sua conta';

/** E o que o toque faz. */
export const oQueOToqueMostra = (plano: PlanoDaPessoa | null): string =>
  plano ? `Mostra o que o ${plano.pago} abre` : 'Mostra o que você pode assistir';

const O_QUE: Record<OQueFechou, string> = {
  conteudo: 'Este conteúdo',
  aula: 'Esta aula',
  avaliacao: 'Esta avaliação',
  material: 'Este material',
};
/** "Esta aula não abre na sua conta": o título da folha do app que não fala de planos. */
export const oQueFechou = (oque: OQueFechou): string => `${O_QUE[oque]} não abre na sua conta`;

/** O nome da loja não se parte no fim da linha: "até você cancelar / no Google Play". */
export const comALojaInteira = (frase: string): string =>
  frase.replace(
    /(n[ao]) (App Store|Google Play)/g,
    (_, em: string, loja: string) => `${em}\u00a0${loja.replace(' ', '\u00a0')}`,
  );

/** "por mês", "por ano". */
export const porPeriodo = (periodo: Periodo): string => (periodo === 'ANUAL' ? 'por ano' : 'por mês');
