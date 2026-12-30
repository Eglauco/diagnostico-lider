import type { Aviso, Avisos, ContagemDeAvisos } from '@/api/tipos';

import { LOJA_NO_APP } from './loja';
import { PLANOS_NO_APP } from './planos';

/**
 * Os avisos que o app não mostra: o do conteúdo que ainda vai estrear (o app só tem o que já dá para assistir) e, sem a Loja
 * ou sem os planos no app, os deles. No site, eles continuam no sino.
 */
const FORA_DO_APP = new Set(['EM_BREVE', ...(LOJA_NO_APP ? [] : ['LOJA']), ...(PLANOS_NO_APP ? [] : ['PLANO'])]);

export const apareceNoApp = (a: Pick<Aviso, 'tipo'>): boolean => !FORA_DO_APP.has(a.tipo);

/**
 * Os números do sino sem os avisos que o app não mostra (o servidor conta todos): um número que não corresponde a nenhum
 * aviso da lista nunca zera. Recebe a primeira página dos não lidos.
 */
export function contagemNoApp({ contagem, avisos }: Avisos): ContagemDeAvisos {
  const fora = avisos.filter((a) => !a.lido && !apareceNoApp(a));
  return {
    naoLidos: Math.max(0, contagem.naoLidos - fora.length),
    novos: Math.max(0, contagem.novos - fora.filter((a) => a.novo && a.paraVoce).length),
  };
}
