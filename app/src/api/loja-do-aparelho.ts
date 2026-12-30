import { requireOptionalNativeModule } from 'expo';
import type { PurchaseConfirmation, PurchaseFlow, PurchaseFlowPurchase } from 'expo-iap';
import { Platform } from 'react-native';

import { VENDE_NO_APP } from '@/dominio/planos';

import { criarLojaDeVerdade } from './loja-de-verdade';
import { criarLojaSimulada } from './loja-simulada';
import type { PrecoDoPlano } from './tipos';

/** O que a loja do celular vende, com o preço dela: é este que a tela mostra, e é por ele que ela cobra. */
export interface Oferta {
  /** O mesmo jeito de pagar no nosso servidor. */
  preco: PrecoDoPlano;
  produto: string;
  /** "R$ 49,90". */
  valor: string;
  /** A chave da oferta no Google Play. */
  chave: string | null;
}

export type Compra = PurchaseFlowPurchase;
export type FluxoDaCompra = PurchaseFlow<Compra>;

/** A loja em que este celular compra: a App Store ou o Google Play. */
export interface LojaDoAparelho {
  codigo: 'apple' | 'google';
  nome: string;
  /** "na App Store", "no Google Play". */
  onde: string;
  /** Em desenvolvimento, onde não há loja (o Expo Go e o navegador): a compra é de mentira, e só um servidor de teste a aceita. */
  simulada: boolean;
  ligar(): Promise<void>;
  desligar(): void;
  ofertas(precos: PrecoDoPlano[]): Promise<Oferta[]>;
  /** Abre a janela da loja. codigo: a compra que o nosso servidor abriu, que a prende à conta. O resultado chega pelo fluxo. */
  comprar(oferta: Oferta, codigo: string): Promise<void>;
  aoFalhar(ouvinte: (erro: unknown) => void): () => void;
  /** Quem leva cada compra até o servidor confirmar, e só então a dá por encerrada na loja. */
  fluxo(opcoes: {
    confirmar: (compra: Compra) => Promise<PurchaseConfirmation>;
    foiPedida: (compra: Compra) => boolean;
  }): FluxoDaCompra;
  /** O que o servidor leva à loja para perguntar da compra. */
  comprovante(compra: Compra): string;
  /** Pede à loja a lista atualizada. Na App Store, ela pode pedir a senha: só quando a pessoa tocou em restaurar e nada apareceu. */
  sincronizar(): Promise<void>;
  /** A tela da loja em que a pessoa cancela, troca o pagamento e volta a renovar. */
  gerenciar(produto: string, endereco: string): Promise<void>;
  /** A folha da Apple para pedir o dinheiro de volta (falso: não abriu; use o endereço). */
  pedirDeVolta(produto: string): Promise<boolean>;
}

const temLoja = () => Platform.OS !== 'web' && !!requireOptionalNativeModule('ExpoIap');

/** Nula: este app não vende, ou este aparelho não tem como comprar. */
export const lojaDoAparelho: LojaDoAparelho | null = !VENDE_NO_APP
  ? null
  : temLoja()
    ? criarLojaDeVerdade()
    : __DEV__
      ? criarLojaSimulada()
      : null;
