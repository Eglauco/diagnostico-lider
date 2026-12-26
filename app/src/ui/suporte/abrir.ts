import { router } from 'expo-router';
import { Keyboard } from 'react-native';

import { atualDe, doNumero, useSuporte } from '@/api/suporte';
import { daParaEscrever } from '@/dominio/suporte';

/**
 * Abre um atendimento. O que está aberto é a própria tela do Suporte; um que já encerrou (a avaliação) ou um antigo tem o
 * endereço com o número. noLugar: ao lado da lista, no tablet deitado, um troca o outro, sem empilhar.
 */
export function abrirAtendimento(id: number, noLugar = false): void {
  const s = useSuporte.getState();
  if (s.naTela && doNumero(s, id)?.ref === s.naTela) return;
  Keyboard.dismiss();
  const atual = atualDe(s);
  if (atual?.id === id && daParaEscrever(atual)) {
    if (s.aqui) router.dismissTo('/suporte');
    else router.push('/suporte');
    return;
  }
  const rota = { pathname: '/suporte/[id]', params: { id: String(id) } } as const;
  if (noLugar) router.replace(rota);
  else router.push(rota);
}
