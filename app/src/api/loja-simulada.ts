import { createPurchaseFlow } from 'expo-iap';
import { Linking, Platform } from 'react-native';
import { create } from 'zustand';

import type { Periodo } from '@/dominio/planos';

import { gravar, ler } from './armazenamento';
import type { Compra, LojaDoAparelho, Oferta } from './loja-do-aparelho';

/** O que a pessoa escolheu na janela de mentira. */
export type RespostaDaSimulada = 'assinar' | 'cancelar' | 'pendente' | 'recusar';

/** A janela aberta (ui/planos/janela-da-loja-simulada.tsx). */
export const useLojaSimulada = create<{
  pedido: { oferta: Oferta; responder: (r: RespostaDaSimulada) => void } | null;
}>(() => ({ pedido: null }));

const GUARDADAS = 'compras.simuladas';
type Guardada = Compra & { periodo: Periodo };

const lerGuardadas = async (): Promise<Guardada[]> => {
  try {
    return JSON.parse((await ler(GUARDADAS)) ?? '[]') as Guardada[];
  } catch {
    return [];
  }
};

/** Um erro como o da biblioteca: com o código. */
const erro = (code: string) => Object.assign(new Error(code), { code });

/**
 * A loja de mentira do desenvolvimento, onde não há App Store nem Google Play (o Expo Go e o navegador). O caminho é o mesmo da de
 * verdade, da janela à confirmação do servidor; o comprovante só vale num servidor com PAGAMENTOS_PROVEDOR=simulado. Não entra no app
 * das lojas (__DEV__). No navegador, localStorage['loja.simulada'] = 'apple' mostra a da Apple.
 */
export function criarLojaSimulada(): LojaDoAparelho {
  const APPLE =
    Platform.OS === 'ios' || (Platform.OS === 'web' && globalThis.localStorage?.getItem('loja.simulada') === 'apple');
  const codigoDaLoja = APPLE ? 'apple' : 'google';
  const ouvintes = new Set<(c: Compra) => void>();
  const entregar = (c: Compra) => ouvintes.forEach((o) => o(c));

  return {
    codigo: codigoDaLoja,
    nome: APPLE ? 'App Store' : 'Google Play',
    onde: APPLE ? 'na App Store' : 'no Google Play',
    simulada: true,
    ligar: async () => undefined,
    desligar: () => undefined,

    ofertas: async (precos) =>
      precos.map((preco) => ({
        preco,
        produto: preco.produto ?? 'premium_mensal',
        valor: preco.texto.replace(/ por (mês|ano)$/, ''),
        chave: null,
      })),

    async comprar(oferta, codigo) {
      const resposta = await new Promise<RespostaDaSimulada>((responder) =>
        useLojaSimulada.setState({ pedido: { oferta, responder } }),
      );
      useLojaSimulada.setState({ pedido: null });
      if (resposta === 'cancelar') throw erro('user-cancelled');
      if (resposta === 'recusar') throw erro('purchase-error');
      const { periodo, centavos } = oferta.preco;
      const compra: Guardada = {
        id: `simulada-${codigo}`,
        productId: oferta.produto,
        purchaseState: resposta === 'pendente' ? 'pending' : 'purchased',
        purchaseToken: `simulada:${codigo}:${periodo}:${centavos}`,
        store: codigoDaLoja,
        transactionDate: Date.now(),
        isAcknowledgedAndroid: false,
        periodo,
      };
      await gravar(GUARDADAS, JSON.stringify([...(await lerGuardadas()), compra].slice(-3)));
      entregar(compra);
    },

    aoFalhar: () => () => undefined,

    fluxo: ({ confirmar, foiPedida }) =>
      createPurchaseFlow<Compra>({
        confirmWithBackend: confirmar,
        wasRequested: foiPedida,
        isConsumable: () => false,
        async finishTransaction({ purchase }) {
          const todas = await lerGuardadas();
          await gravar(
            GUARDADAS,
            JSON.stringify(todas.map((c) => (c.id === purchase.id ? { ...c, isAcknowledgedAndroid: true } : c))),
          );
        },
        getAvailablePurchases: lerGuardadas,
        getPendingTransactionsIOS: APPLE
          ? async () => (await lerGuardadas()).filter((c) => !c.isAcknowledgedAndroid)
          : undefined,
        listenForPurchases(aoComprar) {
          ouvintes.add(aoComprar);
          return { remove: () => void ouvintes.delete(aoComprar) };
        },
      }),

    comprovante: (compra) => compra.purchaseToken ?? '',
    sincronizar: async () => undefined,
    gerenciar: async (_, endereco) => void (await Linking.openURL(endereco)),
    pedirDeVolta: async () => false,
  };
}
