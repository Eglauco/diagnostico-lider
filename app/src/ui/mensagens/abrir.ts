import { router } from 'expo-router';
import { Dimensions, Keyboard } from 'react-native';

import { DUAS_COLUNAS } from './larga';

/** O que uma conversa pode receber ao abrir: o "Como foi?" de um combinado, uma mensagem, o tema ou o post do pedido. */
export interface DaConversa {
  combinado?: string;
  mensagem?: string;
  tema?: string;
  post?: string;
}

let caminho = '/';

/** O ouvinte das mensagens (na raiz) conta em que tela a pessoa está: uma notificação chega de fora das telas. */
export function anotarCaminho(novo: string): void {
  caminho = novo;
}

const larga = () => Dimensions.get('window').width >= DUAS_COLUNAS;

/** As conversas já estão à vista: a lista na tela ou, no tablet deitado, ao lado de tudo das mensagens. */
export const listaNaTela = () => caminho === '/mensagens' || (larga() && caminho.startsWith('/mensagens/'));

/**
 * Abre a conversa com alguém. No tablet deitado ela troca a que está ao lado da lista, sem empilhar; já aberta, só recebe
 * o que veio pedir (o "Como foi?", uma mensagem). comALista: quem chega por uma notificação volta para a lista das
 * conversas (deitado, ela já está ao lado); quem veio de um perfil volta para o perfil.
 */
export function abrirConversa(codigo: string, parametros: DaConversa = {}, comALista = false): void {
  if (caminho === `/mensagens/${codigo}`) {
    router.setParams({ ...parametros });
    return;
  }
  // O teclado da busca não fica por cima da conversa (deitado, ele continuaria aberto e cobriria as últimas mensagens).
  Keyboard.dismiss();
  const rota = { pathname: '/mensagens/[codigo]', params: { codigo, ...parametros } } as const;
  if (larga() && caminho.startsWith('/mensagens/')) router.replace(rota);
  else router.push(rota, { withAnchor: comALista && !larga() && !caminho.startsWith('/mensagens') });
}
