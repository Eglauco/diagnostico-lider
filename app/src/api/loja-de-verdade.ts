import {
  beginRefundRequestIOS,
  createPurchaseFlow,
  endConnection,
  fetchProducts,
  initConnection,
  purchaseErrorListener,
  requestPurchase,
  showManageSubscriptionsIOS,
  syncIOS,
  type ProductSubscription,
  type SubscriptionOffer,
} from 'expo-iap';
import { Linking, Platform } from 'react-native';

import type { Compra, FluxoDaCompra, LojaDoAparelho, Oferta } from './loja-do-aparelho';

const APPLE = Platform.OS === 'ios';

const fasesDe = (o: SubscriptionOffer) => o.pricingPhasesAndroid?.pricingPhaseList ?? [];

/** No Google Play, a assinatura tem planos e ofertas: vale a do plano comum, sem desconto de entrada, que é o que a tela promete. */
const planoComum = (p: ProductSubscription): SubscriptionOffer | null => {
  const ofertas = p.subscriptionOffers ?? [];
  return ofertas.find((o) => fasesDe(o).length === 1) ?? ofertas[0] ?? null;
};

/**
 * A App Store e o Google Play de verdade, pela biblioteca expo-iap. Ela só conversa com a loja do aparelho: quem confere a compra é o
 * nosso servidor, perguntando direto à Apple ou ao Google.
 */
export function criarLojaDeVerdade(): LojaDoAparelho {
  let ligada: Promise<unknown> | null = null;
  const ligar = async () => {
    ligada ??= initConnection().catch((e: unknown) => {
      // Sem conta na loja ou sem rede: a próxima tentativa começa de novo.
      ligada = null;
      throw e;
    });
    await ligada;
  };

  return {
    codigo: APPLE ? 'apple' : 'google',
    nome: APPLE ? 'App Store' : 'Google Play',
    onde: APPLE ? 'na App Store' : 'no Google Play',
    simulada: false,
    ligar,
    desligar() {
      if (ligada) void ligada.then(() => endConnection()).catch(() => undefined);
      ligada = null;
    },

    async ofertas(precos) {
      await ligar();
      const produtos = precos.flatMap((p) => (p.produto ? [p.produto] : []));
      const lista = ((await fetchProducts({ skus: produtos, type: 'subs' })) ?? []) as ProductSubscription[];
      return precos.flatMap((preco): Oferta[] => {
        const produto = lista.find((x) => x.id === preco.produto);
        if (!produto) return [];
        const plano = APPLE ? null : planoComum(produto);
        const fases = plano ? fasesDe(plano) : [];
        const valor = fases[fases.length - 1]?.formattedPrice ?? plano?.displayPrice ?? produto.displayPrice;
        const chave = plano?.offerTokenAndroid ?? null;
        // O Google devolve também o que ele não conhece, ou não vende a esta conta: sem preço e sem oferta. Isso não vai para a tela.
        if (!valor?.trim() || (!APPLE && !chave)) return [];
        return [{ preco, produto: produto.id, valor, chave }];
      });
    },

    async comprar(oferta, codigo) {
      await ligar();
      await requestPurchase({
        type: 'subs',
        request: {
          apple: { sku: oferta.produto, appAccountToken: codigo },
          google: {
            skus: [oferta.produto],
            subscriptionOffers: oferta.chave ? [{ sku: oferta.produto, offerToken: oferta.chave }] : [],
            obfuscatedAccountId: codigo,
          },
        },
      });
    },

    aoFalhar(ouvinte) {
      const ouvindo = purchaseErrorListener(ouvinte);
      return () => ouvindo.remove();
    },

    fluxo: ({ confirmar, foiPedida }) =>
      createPurchaseFlow({
        confirmWithBackend: confirmar,
        wasRequested: foiPedida,
        isConsumable: () => false,
      }) as unknown as FluxoDaCompra,

    // Na App Store, a compra vai pelo número dela; no Google Play, pelo comprovante que ele deu.
    comprovante: (compra: Compra) => (APPLE ? compra.id : (compra.purchaseToken ?? '')),

    async sincronizar() {
      if (APPLE) await syncIOS();
    },

    async gerenciar(produto, endereco) {
      if (APPLE)
        try {
          await showManageSubscriptionsIOS();
          return;
        } catch {
          // Sem a folha da Apple, a página dela.
        }
      await Linking.openURL(endereco);
    },

    async pedirDeVolta(produto) {
      if (!APPLE) return false;
      try {
        await beginRefundRequestIOS(produto);
        return true;
      } catch {
        return false;
      }
    },
  };
}
