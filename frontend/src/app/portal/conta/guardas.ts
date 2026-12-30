import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { CatalogoDoPortal } from '../catalogo-do-portal';
import { PlanosDoPortal } from '../planos/planos-do-portal';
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
 * As páginas de fora do layout (a aula e a avaliação) também esperam o aceite dos Termos: quem ainda não aceitou vai para o portal,
 * que mostra a tela do aceite, e depois dela segue para onde ia.
 */
export const exigeTermos: CanActivateFn = async (_rota, estado) => {
  const conta = inject(ContaPortal);
  const router = inject(Router);
  await conta.carregar();
  if (!conta.faltaAceitar()) return true;
  conta.depoisDoAceite = estado.url;
  return router.parseUrl('/portal-lider');
};

/**
 * O endereço de uma aula ou da avaliação de um conteúdo do plano pago, aberto por quem não o tem: no lugar dela, a tela do plano, com
 * tudo o que ele abre. Todo link passa por aqui: o da lista, o de uma conversa, o de um aviso, o favorito do navegador. Quem tranca o vídeo
 * é o servidor, que não o manda. As guardas de uma rota rodam ao mesmo tempo: esta também espera o catálogo (a leitura é uma só).
 */
export const soConteudoAberto: CanActivateFn = async (rota) => {
  const conta = inject(ContaPortal);
  const catalogo = inject(CatalogoDoPortal);
  const planos = inject(PlanosDoPortal);
  const router = inject(Router);
  if (await conta.carregar()) await catalogo.garantir();
  const t = catalogo.titulo(rota.paramMap.get('id'));
  if (!t?.bloqueado) return true;
  return router.createUrlTree([planos.tela()], { queryParams: { conteudo: t.id } });
};

/** Quem já está conectado não vê Entrar nem Criar a conta: vai direto para o portal. */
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
