import { useEffect, useState } from 'react';

import { useSessao } from '@/api/sessao';

/** O que ficou sem enviar em cada formulário, enquanto o app está aberto. Com a conta na chave: outra não o encontra. */
const guardados = new Map<string, unknown>();

/**
 * O que a pessoa já preencheu num formulário das mensagens: fechar sem querer, ou sair para rever a aula, não perde nada.
 * Devolve o que está escrito, como mudar uma parte e como esquecer tudo depois de enviar. comeco: o que outra tela trouxe
 * para este formulário, que vale no lugar do que tinha ficado.
 */
export function usePorTerminar<T extends object>(formulario: string, vazio: T, comeco?: T | null) {
  const chave = `${useSessao().pessoa?.email ?? ''}:${formulario}`;
  const [valor, setValor] = useState<T>(() => comeco ?? (guardados.get(chave) as T | undefined) ?? vazio);
  useEffect(() => {
    guardados.set(chave, valor);
  }, [chave, valor]);
  return {
    valor,
    mudar: (parte: Partial<T>) => setValor((v) => ({ ...v, ...parte })),
    esquecer: () => void guardados.delete(chave),
  };
}
