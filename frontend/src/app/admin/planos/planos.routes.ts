import { Routes } from '@angular/router';

/** Os planos no painel (/administrador/planos): a visão geral, quem assina, os conteúdos exclusivos e os ajustes. */
export const ROTAS_DOS_PLANOS: Routes = [
  {
    path: '',
    title: 'Planos · Administrador',
    loadComponent: () => import('./planos-pagina').then((m) => m.PlanosPagina),
  },
  {
    path: 'assinantes',
    title: 'Assinantes · Planos · Administrador',
    loadComponent: () => import('./assinantes-pagina').then((m) => m.AssinantesPagina),
  },
  {
    path: 'conteudos',
    title: 'Conteúdos exclusivos · Planos · Administrador',
    loadComponent: () => import('./exclusivos-pagina').then((m) => m.ExclusivosPagina),
  },
  {
    path: 'ajustes',
    title: 'Ajustes · Planos · Administrador',
    loadComponent: () => import('./ajustes-pagina').then((m) => m.AjustesDosPlanosPagina),
  },
];
