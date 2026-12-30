import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { useEffect } from 'react';

import { esquecerODesfecho, useCompras } from '@/api/compras';
import { lojaDoAparelho } from '@/api/loja-do-aparelho';
import { useComprasDaConta } from '@/api/planos';

import { tocar } from '../base';
import { depoisDeFechar } from '../folha';
import { avisarNoApp } from '../recado-do-app';
import { JanelaDaLojaSimulada } from './janela-da-loja-simulada';

/** Onde o desfecho de uma compra já aparece escrito, ao lado do botão. */
const TELAS_QUE_VENDEM = ['/planos', '/meu-plano'];

/**
 * As compras desta conta, na raiz: quando o plano se abre, leva a pessoa à tela que comemora, esteja ela onde estiver. O recado de uma
 * compra que terminou de outro jeito aparece na tela que vende; fora dela, no recado do app.
 */
export function ComprasDaConta() {
  useComprasDaConta();
  const desfecho = useCompras((e) => e.desfecho);
  const caminho = usePathname();
  // A tela do plano entrou por cima de uma aula: depois de comemorar, a pessoa volta para ela.
  const { noPlayer } = useGlobalSearchParams<{ noPlayer?: string }>();
  useEffect(() => {
    if (!desfecho) return;
    const naTelaDoPlano = caminho === '/planos';
    if (desfecho.tipo === 'aberto') {
      const params = {
        ...(desfecho.conteudo ? { conteudo: desfecho.conteudo } : {}),
        ...(noPlayer && naTelaDoPlano ? { noPlayer: '1' } : {}),
      };
      esquecerODesfecho();
      tocar(true);
      const rota = { pathname: '/tudo-aberto', params } as const;
      depoisDeFechar(() => (naTelaDoPlano ? router.replace(rota) : router.push(rota)));
    } else if (!TELAS_QUE_VENDEM.includes(caminho)) {
      avisarNoApp({ texto: desfecho.texto });
      esquecerODesfecho();
    }
  }, [desfecho, caminho, noPlayer]);
  return lojaDoAparelho?.simulada ? <JanelaDaLojaSimulada /> : null;
}
