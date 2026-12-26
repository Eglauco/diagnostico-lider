import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** A pessoa está vendo esta tela: ela está na frente e o app (ou a aba do navegador), aberto. */
export function useNaFrente(): boolean {
  const naFrente = useIsFocused();
  const [aberto, setAberto] = useState(() => AppState.currentState !== 'background');
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (estado) => setAberto(estado === 'active'));
    return () => assinatura.remove();
  }, []);
  return naFrente && aberto;
}

/** Logo depois de abrir a conversa ou de voltar a ela, o que chegou antes ainda está vindo. */
const AINDA_VINDO = 10_000;

/**
 * O que chega agora, a pessoa não vê chegar: ela está em outra tela ou em outro app, ou acabou de voltar e as mensagens de
 * antes ainda estão no caminho. É a hora de marcar na conversa onde começa o que é novo.
 *
 * saidas: quantas vezes ela já saiu daqui. Enquanto não muda, o que ainda chega entra na mesma marca, que não sai do lugar.
 */
export function useSemVer(naFrente: boolean): { semVer: boolean; saidas: number } {
  const [estava, setEstava] = useState(naFrente);
  const [voltando, setVoltando] = useState(true);
  const [saidas, setSaidas] = useState(0);
  if (estava !== naFrente) {
    setEstava(naFrente);
    setVoltando(true);
    if (!naFrente) setSaidas(saidas + 1);
  }
  useEffect(() => {
    if (!naFrente || !voltando) return;
    const relogio = setTimeout(() => setVoltando(false), AINDA_VINDO);
    return () => clearTimeout(relogio);
  }, [naFrente, voltando]);
  return { semVer: !naFrente || voltando, saidas };
}

/** Sai de uma tela das mensagens: para a de antes ou, aberta por um aviso, para a lista. */
export function voltarParaAsMensagens(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/mensagens');
}
