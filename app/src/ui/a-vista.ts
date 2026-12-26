import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** O app na frente e a tela à vista: os vídeos que tocam sozinhos só tocam assim. */
export function useAVista(): boolean {
  const focada = useIsFocused();
  const [ativo, setAtivo] = useState(true);
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (estado) => setAtivo(estado === 'active'));
    return () => assinatura.remove();
  }, []);
  return focada && ativo;
}
