import { Routes } from '@angular/router';

/** A Loja do Portal do Líder no painel (/administrador/loja): os pedidos, os encontros, os itens, os créditos e o ranking. */
export const ROTAS_DA_LOJA: Routes = [
  {
    path: '',
    title: 'Pedidos da Loja · Administrador',
    loadComponent: () => import('./pedidos-pagina').then((m) => m.PedidosDaStorePagina),
  },
  {
    path: 'encontros',
    title: 'Encontros da Loja · Administrador',
    loadComponent: () => import('./encontros-pagina').then((m) => m.EncontrosPagina),
  },
  {
    path: 'itens',
    title: 'Itens da Loja · Administrador',
    loadComponent: () => import('./itens-pagina').then((m) => m.ItensPagina),
  },
  {
    path: 'itens/:id',
    title: 'Item da Loja · Administrador',
    loadComponent: () => import('./item-editor').then((m) => m.ItemEditor),
  },
  {
    path: 'creditos',
    title: 'Créditos · Loja · Administrador',
    loadComponent: () => import('./creditos-pagina').then((m) => m.CreditosPagina),
  },
  {
    path: 'ranking',
    title: 'Ranking · Administrador',
    loadComponent: () => import('./ranking-painel-pagina').then((m) => m.RankingPainelPagina),
  },
];
