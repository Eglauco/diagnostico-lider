import { router } from 'expo-router';
import { Keyboard } from 'react-native';
import { create } from 'zustand';

import type { Titulo } from '@/dominio/catalogo';
import { PLANOS_NO_APP, type OQueFechou } from '@/dominio/planos';

interface FolhaDoPlano {
  aberta: boolean;
  /** Fechou para a pessoa seguir para outro lugar: o player não volta a tocar por baixo. */
  saiu: boolean;
  titulo: Titulo | null;
  oque: OQueFechou;
  /** Aberta por cima de uma aula: o plano acabou enquanto a pessoa assistia. */
  noPlayer: boolean;
}

/** A folha do que não abre (só no app que não fala de planos) é uma só, na raiz (FolhaDoPlano): qualquer tela abre a mesma. */
export const useFolhaDoPlano = create<FolhaDoPlano>(() => ({
  aberta: false,
  saiu: false,
  titulo: null,
  oque: 'conteudo',
  noPlayer: false,
}));

/**
 * Tocou no que o plano dela não abre. O destino é um só: a tela com todas as vantagens do plano pago (app/planos.tsx), que fala dele
 * inteiro, e não do conteúdo que ela tocou. No app que não fala de planos (PLANOS_NO_APP), uma folha diz que aquilo não abre e mostra o que
 * dá para assistir.
 */
export function mostrarPlano(titulo: Titulo, oque: OQueFechou = 'conteudo', { noPlayer = false } = {}): void {
  // Na busca, o teclado cobriria o que abre.
  Keyboard.dismiss();
  if (PLANOS_NO_APP)
    router.push({ pathname: '/planos', params: { conteudo: titulo.id, ...(noPlayer ? { noPlayer: '1' } : {}) } });
  else useFolhaDoPlano.setState({ aberta: true, saiu: false, titulo, oque, noPlayer });
}

export const fecharPlano = (saiu = false): void =>
  useFolhaDoPlano.setState((e) => (e.aberta ? { aberta: false, saiu } : e));
