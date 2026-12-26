import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { Platform } from 'react-native';

/** O caminho da internet de agora ("WIFI", "CELLULAR") ou nulo, sem ela. */
const caminhoDe = ({ type, isConnected, isInternetReachable }: NetworkState) =>
  (isInternetReachable ?? isConnected) ? (type ?? 'UNKNOWN') : null;

/**
 * Avisa quando a internet volta ou troca de caminho (do Wi-Fi para o 4G): a linha aberta morreu com o caminho de antes, e
 * o que esperava já pode sair. No navegador, quem avisa é ele. Devolve como parar de ouvir.
 */
export function quandoARedeVoltar(fazer: () => void): () => void {
  if (Platform.OS === 'web') {
    globalThis.addEventListener('online', fazer);
    return () => globalThis.removeEventListener('online', fazer);
  }
  // Indefinido até saber como a rede estava: o primeiro aviso pode ser só o de agora, sem ter mudado nada.
  let caminho: string | null | undefined;
  const assinatura = addNetworkStateListener((rede) => {
    const antes = caminho;
    caminho = caminhoDe(rede);
    if (caminho && antes !== undefined && caminho !== antes) fazer();
  });
  getNetworkStateAsync().then(
    (rede) => {
      if (caminho === undefined) caminho = caminhoDe(rede);
    },
    () => undefined,
  );
  return () => assinatura.remove();
}
