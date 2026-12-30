import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import { usePlano } from '@/api/planos';

import { tocar } from '../base';
import { avisarNoApp } from '../recado-do-app';

/**
 * No app que não vende (dominio/planos.ts), a pessoa assina no site e volta. O plano se abriu: a tela dele dá lugar à que comemora, e em
 * qualquer outra basta um recado, que não tira ninguém do que estava fazendo. Fica na raiz, sem desenhar nada, no lugar de ComprasDaConta.
 */
export function AssinouNoSite(): null {
  const plano = usePlano();
  const caminho = usePathname();
  const { conteudo, noPlayer } = useGlobalSearchParams<{ conteudo?: string; noPlayer?: string }>();
  const completo = plano?.completo;
  const assina = plano?.motivo === 'ASSINATURA';
  const pago = plano?.pago;
  const era = useRef(completo);
  useEffect(() => {
    const abriu = era.current === false && completo === true && assina;
    era.current = completo;
    if (!abriu) return;
    tocar(true);
    if (caminho === '/planos')
      router.replace({
        pathname: '/tudo-aberto',
        params: { ...(conteudo ? { conteudo } : {}), ...(noPlayer ? { noPlayer } : {}) },
      });
    else if (caminho === '/meu-plano') router.push('/tudo-aberto');
    else avisarNoApp({ texto: `O ${pago} abriu tudo para você.` });
  }, [completo, assina, pago, caminho, conteudo, noPlayer]);
  return null;
}
