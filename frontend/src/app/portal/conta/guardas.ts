import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { ContaPortal } from './conta-portal';

/** O portal só abre para quem está conectado; quem não está vai para Entrar e volta depois. */
export const exigeConta: CanActivateFn = async (_rota, estado) => {
  const conta = inject(ContaPortal);
  const router = inject(Router);
  if (await conta.carregar()) return true;
  return router.createUrlTree(['/portal-lider/entrar'], { queryParams: { volta: estado.url } });
};

/** Quem já está conectado não vê Entrar nem Criar acesso: vai direto para o portal. */
export const semConta: CanActivateFn = async (rota) => {
  const conta = inject(ContaPortal);
  const router = inject(Router);
  if (!(await conta.carregar())) return true;
  return router.parseUrl(destinoSeguro(rota.queryParamMap.get('volta')));
};

/** Só volta para dentro do site (nunca para um endereço de fora que alguém pôs no link). */
export function destinoSeguro(volta: string | null | undefined): string {
  return volta && volta.startsWith('/') && !volta.startsWith('//') ? volta : '/portal-lider';
}
