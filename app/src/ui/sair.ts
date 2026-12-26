import { Alert, Platform } from 'react-native';

import { useSessao } from '@/api/sessao';

/** O "Sair" pergunta antes, com as mesmas palavras em todo lugar: devolve o que o botão chama. */
export function useSairDoApp(): () => void {
  const { sair } = useSessao();
  const fazer = () => void sair();
  return () => {
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.('Sair do app neste aparelho?')) fazer();
      return;
    }
    Alert.alert('Sair do app?', 'Para voltar, você entra com o seu e-mail e a senha.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: fazer },
    ]);
  };
}
