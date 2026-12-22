import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * O cofre do aparelho para o token de acesso: o Keychain no iOS e o Keystore no Android, só deste aparelho e só com
 * ele desbloqueado (não vai para backups nem para outro telefone). No navegador, que só serve para testar o app em
 * desenvolvimento, fica no localStorage.
 */
const OPCOES: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

const naWeb = Platform.OS === 'web';

export async function ler(chave: string): Promise<string | null> {
  if (naWeb) return globalThis.localStorage?.getItem(chave) ?? null;
  try {
    return await SecureStore.getItemAsync(chave, OPCOES);
  } catch {
    return null;
  }
}

export async function gravar(chave: string, valor: string): Promise<void> {
  if (naWeb) {
    globalThis.localStorage?.setItem(chave, valor);
    return;
  }
  await SecureStore.setItemAsync(chave, valor, OPCOES);
}

export async function apagar(chave: string): Promise<void> {
  if (naWeb) {
    globalThis.localStorage?.removeItem(chave);
    return;
  }
  await SecureStore.deleteItemAsync(chave, OPCOES);
}
