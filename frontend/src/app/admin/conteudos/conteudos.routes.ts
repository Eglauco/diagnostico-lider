import { Routes } from '@angular/router';

/** Os conteúdos do Portal do Líder no painel (/administrador/conteudos). */
export const ROTAS_CONTEUDOS: Routes = [
  {
    path: '',
    title: 'Conteúdos · Administrador',
    loadComponent: () => import('./conteudos-pagina').then((m) => m.ConteudosPagina),
  },
  {
    path: 'categorias',
    title: 'Categorias · Administrador',
    loadComponent: () => import('./categorias-pagina').then((m) => m.CategoriasPagina),
  },
  {
    path: 'mentores',
    title: 'Mentores · Administrador',
    loadComponent: () => import('./mentores-pagina').then((m) => m.MentoresPagina),
  },
  {
    path: 'temas',
    title: 'Temas · Administrador',
    loadComponent: () => import('./temas-pagina').then((m) => m.TemasPagina),
  },
  {
    path: 'home',
    title: 'Home do portal · Administrador',
    loadComponent: () => import('./vitrine-pagina').then((m) => m.VitrinePagina),
  },
  {
    path: ':id',
    title: 'Conteúdo · Administrador',
    loadComponent: () => import('./conteudo-editor').then((m) => m.ConteudoEditor),
  },
];
