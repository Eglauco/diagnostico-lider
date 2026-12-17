import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { CatalogoDoPortal } from '../catalogo-do-portal';
import { ContaPortal } from './conta-portal';

/** O portal só abre para quem está conectado; quem não está vai para Entrar e volta depois. */
export const exigeConta: CanActivateFn = async (_rota, estado) => {
  const conta = inject(ContaPortal);
  const router = inject(Router);
  if (await conta.carregar()) return true;
  return router.createUrlTree(['/portal-lider/entrar'], { queryParams: { volta: estado.url } });
};

/**
 * As páginas do portal abrem com o catálogo do painel em mãos (só para quem está conectado: quem
 * não está, exigeConta já manda para Entrar). Se não der para ler, abre do mesmo jeito e o portal
 * mostra o aviso com "Tentar de novo".
 */
export const comCatalogo: CanActivateFn = async () => {
  const conta = inject(ContaPortal);
  const catalogo = inject(CatalogoDoPortal);
  if (await conta.carregar()) await catalogo.garantir();
  return true;
};

/**
 * A equipe do painel escolhe a empresa que quer ver antes de o portal abrir (a Comunidade, o Ranking e a Store mostram
 * o que os líderes dela veem); depois da escolha, volta para onde ia.
 */
export const comVisao: CanActivateFn = async (_rota, estado) => {
  const conta = inject(ContaPortal);
  const router = inject(Router);
  await conta.carregar();
  if (!conta.precisaEscolher()) return true;
  return router.createUrlTree(['/portal-lider/ver-como'], { queryParams: { volta: estado.url } });
};

/** A escolha da empresa é só da equipe do painel: os outros vão para o portal. */
export const soEquipe: CanActivateFn = async () => {
  const conta = inject(ContaPortal);
  if ((await conta.carregar()) && conta.equipe()) return true;
  return inject(Router).parseUrl('/portal-lider');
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
