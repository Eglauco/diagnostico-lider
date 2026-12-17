import { Routes } from '@angular/router';

/** A Store do Portal do Líder no painel (/administrador/store): os pedidos, os itens, os créditos e o ranking. */
export const ROTAS_DA_LOJA: Routes = [
  {
    path: '',
    title: 'Pedidos da Store · Administrador',
    loadComponent: () => import('./pedidos-pagina').then((m) => m.PedidosDaStorePagina),
  },
  {
    path: 'itens',
    title: 'Itens da Store · Administrador',
    loadComponent: () => import('./itens-pagina').then((m) => m.ItensPagina),
  },
  {
    path: 'itens/:id',
    title: 'Item da Store · Administrador',
    loadComponent: () => import('./item-editor').then((m) => m.ItemEditor),
  },
  {
    path: 'creditos',
    title: 'Créditos · Store · Administrador',
    loadComponent: () => import('./creditos-pagina').then((m) => m.CreditosPagina),
  },
  {
    path: 'ranking',
    title: 'Ranking · Administrador',
    loadComponent: () => import('./ranking-painel-pagina').then((m) => m.RankingPainelPagina),
  },
];
