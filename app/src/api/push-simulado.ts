import type * as Notificacoes from 'expo-notifications';

/**
 * A biblioteca de notificações de mentira do navegador, só em desenvolvimento: a permissão começa por pedir e é sempre
 * dada, e o endereço do aparelho é inventado. Serve para ver e testar as telas dos avisos no preview; nada toca. No
 * localStorage, push.simulado=bloqueado mostra a permissão negada nos ajustes.
 */
const CHAVE = 'push.simulado';

const lida = () => globalThis.localStorage?.getItem(CHAVE);

function permissao() {
  const sim = lida() === 'permitido';
  return Promise.resolve({
    granted: sim,
    canAskAgain: lida() !== 'bloqueado',
    status: sim ? 'granted' : 'undetermined',
    expires: 'never',
  });
}

const semAssinatura = () => ({ remove() {} });
const nada = () => Promise.resolve(null);

export const simulado = {
  AndroidImportance: { LOW: 4, DEFAULT: 5, HIGH: 6 },
  AndroidNotificationVisibility: { PRIVATE: 2 },
  IosAuthorizationStatus: { AUTHORIZED: 2, PROVISIONAL: 3, EPHEMERAL: 4 },
  getPermissionsAsync: permissao,
  requestPermissionsAsync() {
    if (lida() !== 'bloqueado') globalThis.localStorage?.setItem(CHAVE, 'permitido');
    return permissao();
  },
  getExpoPushTokenAsync: () =>
    Promise.resolve({ type: 'expo', data: 'ExponentPushToken[navegador-de-desenvolvimento]' }),
  unregisterForNotificationsAsync: nada,
  setNotificationChannelAsync: nada,
  setNotificationHandler: () => undefined,
  addPushTokenListener: semAssinatura,
  addNotificationReceivedListener: semAssinatura,
  addNotificationResponseReceivedListener: semAssinatura,
  getLastNotificationResponse: () => null,
  clearLastNotificationResponse: () => undefined,
  getPresentedNotificationsAsync: () => Promise.resolve([]),
  dismissNotificationAsync: nada,
  dismissAllNotificationsAsync: nada,
  setBadgeCountAsync: () => Promise.resolve(true),
} as unknown as typeof Notificacoes;
