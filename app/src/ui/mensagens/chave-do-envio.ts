import { useRef } from 'react';

import { chaveNova } from '@/api/cliente';

/**
 * A chave de um envio que a pessoa pode repetir. O mesmo conteúdo vai com a mesma chave: se a primeira tentativa chegou e só
 * a resposta se perdeu, o servidor devolve a que já gravou, sem repetir. Mudou alguma coisa, é outro envio: com a chave de
 * antes, o servidor devolveria o que a pessoa já tinha corrigido.
 */
export function useChaveDoEnvio() {
  // Uma por conteúdo: ao mandar para várias pessoas, cada uma tem a sua, e tentar de novo reaproveita a de cada uma.
  const chaves = useRef<Record<string, string>>({});
  return {
    chave(conteudo: unknown): string {
      return (chaves.current[JSON.stringify(conteudo)] ??= chaveNova());
    },
    /** Deu certo: o próximo é outro, mesmo com o mesmo conteúdo. */
    saiu(): void {
      chaves.current = {};
    },
  };
}
