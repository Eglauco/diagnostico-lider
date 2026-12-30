import { Linking } from 'react-native';

import { lojaDoAparelho } from '@/api/loja-do-aparelho';
import type { AssinaturaNaLoja } from '@/api/tipos';

/** A loja em que a pessoa assinou é a deste aparelho? A folha dela se abre aqui dentro; a da outra é uma página. */
const deste = (loja: AssinaturaNaLoja) =>
  lojaDoAparelho?.codigo === loja.codigo && !lojaDoAparelho.simulada ? lojaDoAparelho : null;

/** Onde a pessoa cancela, troca a forma de pagamento e volta a renovar. */
export const abrirNaLoja = (loja: AssinaturaNaLoja): void =>
  void (deste(loja)?.gerenciar(loja.produto, loja.gerenciar) ?? Linking.openURL(loja.gerenciar)).catch(() => undefined);

/** Quem assinou no iPhone pede o dinheiro de volta à Apple: por nós, não há como devolver. */
export async function pedirDeVolta(loja: AssinaturaNaLoja): Promise<void> {
  if (await deste(loja)?.pedirDeVolta(loja.produto)) return;
  if (loja.pedirDeVolta) await Linking.openURL(loja.pedirDeVolta).catch(() => undefined);
}
