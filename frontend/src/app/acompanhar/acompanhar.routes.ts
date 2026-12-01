import { Routes } from '@angular/router';

export const ROTAS_ACOMPANHAR: Routes = [
  {
    path: '',
    title: 'Portal do Gestor',
    loadComponent: () => import('./acompanhar-pagina').then((m) => m.AcompanharPagina),
  },
  // O botão do e-mail: /portal-gestor/entrar#token.
  {
    path: 'entrar',
    title: 'Entrando · Portal do Gestor',
    loadComponent: () => import('./entrar-pelo-link').then((m) => m.EntrarPeloLink),
  },
  {
    path: ':empresa',
    title: 'Portal do Gestor',
    loadComponent: () => import('./painel-rh').then((m) => m.PainelRhPagina),
  },
];
