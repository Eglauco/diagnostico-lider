import type { PurchaseConfirmation, PurchaseFlowOutcome } from 'expo-iap';
import { useState } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { porPeriodo } from '@/dominio/planos';

import { api, ErroDaApi, passageiro } from './cliente';
import { lojaDoAparelho, type Compra, type FluxoDaCompra, type Oferta } from './loja-do-aparelho';
import type { Comprovado, MeuPlano } from './tipos';

/**
 * Assinar pela loja do celular. O pedido nasce no nosso servidor, que o prende à conta; a pessoa paga na janela da loja; e o app leva o
 * comprovante ao servidor, que pergunta à própria loja se é verdade. Só então o plano abre e a compra é dada por encerrada. Uma compra que
 * ficou no meio do caminho (sem rede, app fechado) continua guardada na loja e é conferida de novo quando o app abre ou volta para a frente.
 */
export type Passo = 'parado' | 'abrindo' | 'na-loja' | 'confirmando' | 'restaurando';

/** Como a compra terminou. */
export type Desfecho =
  /** Pago e aberto. conteudo: o que a pessoa queria assistir quando decidiu assinar. */
  { tipo: 'aberto'; conteudo: string | null } | { tipo: 'recado'; texto: string } | { tipo: 'falha'; texto: string };

export const useCompras = create<{ passo: Passo; desfecho: Desfecho | null }>(() => ({
  passo: 'parado',
  desfecho: null,
}));
export const esquecerODesfecho = () => useCompras.setState({ desfecho: null });

/**
 * O valor de antes da compra, enquanto ela anda e até a tela de "Tudo aberto" entrar no lugar desta: sem isto, com o plano já aberto, a
 * tela que vende mudaria inteira por um instante. Só para a tela que sai de cena depois de assinar.
 */
export function useAntesDaCompra<T>(agora: T): { valor: T; andando: boolean } {
  const andando = useCompras((e) => e.passo !== 'parado');
  const abriu = useCompras((e) => e.desfecho?.tipo === 'aberto');
  const [comprou, setComprou] = useState(false);
  if (abriu && !comprou) setComprou(true);
  const parada = andando || abriu || comprou;
  // Guardado no instante em que a compra começa. Se ela não termina, a tela volta a mostrar o de agora.
  const [guardado, setGuardado] = useState<{ valor: T } | null>(null);
  if (parada && !guardado) setGuardado({ valor: agora });
  if (!parada && guardado) setGuardado(null);
  return { valor: guardado ? guardado.valor : agora, andando: parada };
}

const API = '/api/portal/planos/lojas';
/** De quanto em quanto se confere de novo uma compra que a loja ainda não confirmou. */
const DE_NOVO_EM = [4_000, 8_000, 15_000, 30_000, 60_000];
/** O relógio do celular pode estar adiantado: uma compra com hora de até dez minutos antes do pedido ainda é a dele. */
const FOLGA_DO_RELOGIO = 600_000;

interface OPlano {
  /** A tela, os cadeados e a sessão com o plano novo. */
  mudou: (meu: MeuPlano) => Promise<void>;
  /** Pergunta ao servidor como o plano está. */
  reler: () => void;
}

interface Ligada extends OPlano {
  fluxo: FluxoDaCompra;
  /** A conta já abre tudo (uma renovação não é uma novidade). */
  completo: boolean;
  /** Procura na loja uma compra que ficou no meio do caminho. */
  recuperar: () => void;
}
let ligada: Ligada | null = null;
let pedida: { produto: string; em: number } | null = null;
/** O que o servidor disse de cada compra, e se foi ela que abriu tudo. */
const respostas = new Map<string, Comprovado & { abriu: boolean }>();
const tentativas = new Map<string, number>();
/** Comprovantes que o servidor está conferindo agora. */
let conferindo = 0;

/** O plano que se abrir agora é o desta compra, e quem conta isso é ela. */
export const compraACaminho = (): boolean => conferindo > 0 || useCompras.getState().passo !== 'parado';

const foiPedida = (c: Compra) =>
  !!pedida && c.productId === pedida.produto && (c.transactionDate ?? Date.now()) >= pedida.em - FOLGA_DO_RELOGIO;

function terminar(desfecho: Desfecho | null) {
  pedida = null;
  useCompras.setState({ passo: 'parado', desfecho });
}

// ---------------------------------------------------------------- o que se diz

const nome = lojaDoAparelho?.nome ?? 'loja';
const doNome = nome === 'App Store' ? 'da App Store' : 'do Google Play';
const oNome = nome === 'App Store' ? 'a App Store' : 'o Google Play';
const FALTA_APROVAR = `Falta aprovar a compra. Quando ${oNome} liberar, tudo se abre sozinho.`;
const DEMORANDO = `A sua compra foi feita, e falta a confirmação ${doNome}. Os conteúdos se abrem assim que ela chegar: não precisa comprar de novo.`;
const DE_OUTRA_CONTA = `Esta assinatura ${doNome} já está em outra conta do app. Entre com ela para assistir a tudo.`;
const JA_TERMINOU = 'A assinatura que encontramos já terminou. Você pode assinar de novo quando quiser.';
const NENHUMA = `Não encontramos uma assinatura nesta conta ${doNome}.`;
const NAO_FOI = 'A compra não foi feita, e nada foi cobrado. Tente de novo.';
/** A loja falhou sem dizer se cobrou: o app não promete o que não sabe, e procura a compra de novo. */
const INCERTA = `A compra não chegou ao fim. Se ${oNome} cobrou, os conteúdos se abrem sozinhos em instantes. Se não, tente de novo.`;
const SEM_PROCURAR = 'Não deu para procurar a sua assinatura agora. Tente de novo em instantes.';

/** O que a pessoa lê quando a loja diz não (nulo: ela mesma desistiu, e não há o que dizer). */
function falhaDaLoja(e: unknown): Desfecho | null {
  switch ((e as { code?: string } | null)?.code) {
    case 'user-cancelled':
    case 'purchase-in-progress':
      return null;
    case 'deferred-payment':
    case 'pending':
      return { tipo: 'recado', texto: FALTA_APROVAR };
    case 'network-error':
    case 'service-disconnected':
    case 'service-timeout':
      return { tipo: 'falha', texto: `Não deu para falar com ${oNome}. Confira a internet e tente de novo.` };
    case 'billing-unavailable':
    case 'iap-not-available':
    case 'init-connection':
    case 'not-prepared':
      return {
        tipo: 'falha',
        texto: `Este aparelho não está pronto para comprar. Confira se você entrou na sua conta ${doNome} e tente de novo.`,
      };
    // A janela da loja nem chegou a abrir.
    case 'activity-unavailable':
    case 'developer-error':
    case 'empty-sku-list':
    case 'feature-not-supported':
    case 'item-unavailable':
    case 'query-product':
    case 'sku-not-found':
    case 'sku-offer-mismatch':
      return { tipo: 'falha', texto: NAO_FOI };
    default:
      return { tipo: 'falha', texto: INCERTA };
  }
}

// ------------------------------------------------------------- a compra e o servidor

async function confirmar(compra: Compra): Promise<PurchaseConfirmation> {
  const loja = lojaDoAparelho;
  const minha = ligada;
  if (!loja || !minha) return { status: 'verification_delayed', retryAfterMs: DE_NOVO_EM[0] };
  if (foiPedida(compra)) useCompras.setState({ passo: 'confirmando' });
  // O aviso de que o plano mudou pode chegar antes desta resposta: vale o que ela abria antes de perguntar.
  const jaAbria = minha.completo;
  let resposta: Comprovado;
  conferindo++;
  try {
    resposta = await api<Comprovado>(`${API}/${loja.codigo}/comprovante`, {
      metodo: 'POST',
      corpo: { comprovante: loja.comprovante(compra) },
    });
    minha.completo = resposta.meu.completo;
    respostas.set(compra.id, { ...resposta, abriu: !jaAbria && resposta.meu.completo });
    // A tela só comemora com os cadeados já abertos.
    await minha.mudou(resposta.meu);
  } catch (e) {
    if (passageiro(e)) return { status: 'verification_delayed', retryAfterMs: DE_NOVO_EM[0] };
    throw e;
  } finally {
    conferindo--;
  }
  const abriu = !!respostas.get(compra.id)?.abriu;
  switch (resposta.situacao) {
    case 'VALENDO':
      return { status: 'entitled', alreadyGranted: !abriu };
    case 'ESPERANDO':
      return { status: 'store_pending' };
    case 'DE_OUTRA_CONTA':
      return { status: 'ownership_conflict', alreadyGranted: true };
    case 'ACABOU':
      return { status: 'invalid' };
    default:
      // A loja ainda não conhece uma compra que acabou de sair dela.
      return { status: 'verification_delayed', retryAfterMs: DE_NOVO_EM[0] };
  }
}

/** Uma compra chegou ao fim (ou parou no caminho). As que a pessoa não pediu agora só falam quando abriram tudo. */
function chegou({ purchase, status }: PurchaseFlowOutcome<Compra>) {
  if (useCompras.getState().passo === 'restaurando') return;
  const pediu = foiPedida(purchase);
  const resposta = respostas.get(purchase.id);
  switch (status.status) {
    case 'entitled':
      if (pediu || resposta?.abriu) terminar({ tipo: 'aberto', conteudo: resposta?.conteudo ?? null });
      return;
    case 'store_pending':
      if (pediu) terminar({ tipo: 'recado', texto: FALTA_APROVAR });
      return;
    case 'ownership_conflict':
      if (pediu) terminar({ tipo: 'recado', texto: DE_OUTRA_CONTA });
      return;
    case 'invalid':
      if (pediu) terminar({ tipo: 'falha', texto: NAO_FOI });
      return;
    default:
      conferirDeNovo(purchase, pediu);
  }
}

/** A loja cobrou e nós ainda não sabemos: tenta outras vezes, e a pessoa fica sabendo que não perdeu nada. */
function conferirDeNovo(compra: Compra, pediu: boolean) {
  const vez = tentativas.get(compra.id) ?? 0;
  tentativas.set(compra.id, vez + 1);
  // Na primeira, ainda se espera na tela: quase sempre basta uma.
  if (pediu && vez === 1) terminar({ tipo: 'recado', texto: DEMORANDO });
  const espera = DE_NOVO_EM[vez];
  const minha = ligada;
  if (!espera) return;
  setTimeout(() => {
    if (ligada === minha && minha) void minha.fluxo.processPurchase(compra);
  }, espera);
}

/** Liga as compras desta conta. Ao trocar de conta, desliga e liga de novo: a compra de uma pessoa nunca é confirmada na conta de outra. */
export function ligarCompras(completo: boolean, plano: OPlano): () => void {
  const loja = lojaDoAparelho;
  if (!loja) return () => undefined;
  const fluxo = loja.fluxo({ confirmar, foiPedida });
  // O que ficou no meio do caminho. Sem loja no aparelho, não há o que recuperar.
  const recuperar = () =>
    void loja
      .ligar()
      .then(() => (ligada === minha ? fluxo.recoverPurchases() : []))
      .catch(() => undefined);
  const minha: Ligada = { ...plano, fluxo, completo, recuperar };
  ligada = minha;
  const paraDeOuvir = fluxo.subscribe(chegou);
  const paraDeFalhar = loja.aoFalhar((e) => {
    if (useCompras.getState().passo === 'na-loja') falhou(e);
  });
  recuperar();
  const voltou = AppState.addEventListener('change', (estado) => {
    if (estado === 'active' && useCompras.getState().passo === 'parado') recuperar();
  });
  return () => {
    voltou.remove();
    paraDeOuvir();
    paraDeFalhar();
    fluxo.dispose();
    loja.desligar();
    if (ligada === minha) ligada = null;
    respostas.clear();
    tentativas.clear();
    terminar(null);
  };
}

/** O plano mudou por outro lado (o site, a equipe): a próxima compra compara com ele. */
export const aContaAbreTudo = (completo: boolean) => {
  if (ligada) ligada.completo = completo;
};

function falhou(e: unknown) {
  // A compra já existe nesta conta da loja: não se cobra de novo, traz a que há.
  if ((e as { code?: string } | null)?.code === 'already-owned') {
    pedida = null;
    void restaurar();
    return;
  }
  const fim = falhaDaLoja(e);
  terminar(fim);
  const minha = ligada;
  if (fim?.tipo === 'falha')
    setTimeout(() => {
      if (minha && ligada === minha && useCompras.getState().passo === 'parado') minha.recuperar();
    }, DE_NOVO_EM[0]);
}

/** O texto que fica ao lado do botão, e que o servidor guarda como o aceite da cobrança: "R$ 49,90 por mês. Renova todo mês, até…". */
export const aceiteDa = (o: Oferta) => `${o.valor} ${porPeriodo(o.preco.periodo)}. ${o.preco.autorizacao}`;

/** Abre a janela da loja. conteudo: o que a pessoa queria assistir, para voltar a ele depois. */
export async function assinar(oferta: Oferta, conteudo: string | null): Promise<void> {
  const loja = lojaDoAparelho;
  if (!loja || useCompras.getState().passo !== 'parado') return;
  useCompras.setState({ passo: 'abrindo', desfecho: null });
  let codigo: string;
  try {
    const aberta = await api<{ codigo: string }>(`${API}/${loja.codigo}/compra`, {
      metodo: 'POST',
      corpo: { preco: oferta.preco.id, aceite: aceiteDa(oferta), conteudo },
    });
    codigo = aberta.codigo;
  } catch (e) {
    const texto =
      e instanceof ErroDaApi && !passageiro(e)
        ? e.message
        : 'Não deu para abrir a compra. Confira a internet e tente de novo.';
    terminar({ tipo: 'falha', texto });
    // O preço mudou, ou a pessoa já assinou em outro aparelho: a tela mostra o que vale agora.
    if (e instanceof ErroDaApi && e.status === 409) ligada?.reler();
    return;
  }
  pedida = { produto: oferta.produto, em: Date.now() };
  useCompras.setState({ passo: 'na-loja' });
  try {
    await loja.comprar(oferta, codigo);
  } catch (e) {
    if (useCompras.getState().passo === 'na-loja') falhou(e);
  }
}

/** "Restaurar compras": traz para esta conta a assinatura feita com a mesma conta da loja (outro celular, o app instalado de novo). */
export async function restaurar(): Promise<void> {
  const loja = lojaDoAparelho;
  const minha = ligada;
  if (!loja || !minha || !['parado', 'na-loja'].includes(useCompras.getState().passo)) return;
  useCompras.setState({ passo: 'restaurando', desfecho: null });
  let procurou = false;
  try {
    await loja.ligar();
    let achadas = await minha.fluxo.recoverPurchases({ includeFinished: true });
    procurou = true;
    if (!achadas.length) {
      await loja.sincronizar();
      achadas = await minha.fluxo.recoverPurchases({ includeFinished: true });
    }
    const de = (situacao: string) => achadas.find((x) => x.status.status === situacao);
    const valendo = de('entitled');
    if (valendo) terminar({ tipo: 'aberto', conteudo: respostas.get(valendo.purchase.id)?.conteudo ?? null });
    else if (de('ownership_conflict')) terminar({ tipo: 'recado', texto: DE_OUTRA_CONTA });
    else if (de('store_pending')) terminar({ tipo: 'recado', texto: FALTA_APROVAR });
    else if (de('verification_delayed') || de('failed')) terminar({ tipo: 'recado', texto: DEMORANDO });
    else terminar({ tipo: 'recado', texto: achadas.length ? JA_TERMINOU : NENHUMA });
  } catch (e) {
    const falha = falhaDaLoja(e);
    // As frases de quem comprava não servem aqui. Se a primeira busca já tinha voltado vazia, não há mesmo o que trazer.
    const daCompra = falha?.tipo === 'falha' && (falha.texto === NAO_FOI || falha.texto === INCERTA);
    terminar(daCompra ? { tipo: 'recado', texto: procurou ? NENHUMA : SEM_PROCURAR } : falha);
  }
}
