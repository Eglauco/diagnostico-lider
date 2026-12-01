import { IMAGE_LOADER } from '@angular/common';
import { Routes } from '@angular/router';

import { exigeConta, semConta } from './conta/guardas';
import { carregarImagem } from './imagens';

const acesso = () => import('./conta/acesso-pagina').then((m) => m.AcessoPagina);

/**
 * Portal do Líder: /portal-lider, só para quem tem conta (quem concluiu o diagnóstico, os gestores
 * que acompanham a avaliação e a equipe do painel). Entrar, criar o acesso e trocar a senha ficam de
 * fora do layout; o player também (tela cheia, sem cabeçalho). As outras páginas dividem o
 * cabeçalho, o rodapé e a janela de detalhes (?t=).
 */
export const ROTAS_PORTAL: Routes = [
  {
    path: '',
    providers: [{ provide: IMAGE_LOADER, useValue: carregarImagem }],
    children: [
      {
        path: 'entrar',
        title: 'Entrar · Portal do Líder',
        data: { modo: 'entrar' },
        canActivate: [semConta],
        loadComponent: acesso,
      },
      {
        path: 'criar-acesso',
        title: 'Criar acesso · Portal do Líder',
        data: { modo: 'criar' },
        canActivate: [semConta],
        loadComponent: acesso,
      },
      {
        path: 'esqueci-a-senha',
        title: 'Trocar a senha · Portal do Líder',
        data: { modo: 'senha' },
        loadComponent: acesso,
      },
      {
        path: 'assistir/:id',
        title: 'Assistir · Portal do Líder',
        canActivate: [exigeConta],
        loadComponent: () => import('./player/player-pagina').then((m) => m.PlayerPagina),
      },
      {
        path: '',
        canActivate: [exigeConta],
        loadComponent: () => import('./portal-layout').then((m) => m.PortalLayout),
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'Início · Portal do Líder',
            loadComponent: () => import('./paginas/inicio-pagina').then((m) => m.InicioPagina),
          },
          {
            path: 'trilhas',
            title: 'Trilhas · Portal do Líder',
            data: { tipo: 'trilha' },
            loadComponent: () => import('./paginas/vitrine-pagina').then((m) => m.VitrinePagina),
          },
          {
            path: 'palestras',
            title: 'Palestras · Portal do Líder',
            data: { tipo: 'palestra' },
            loadComponent: () => import('./paginas/vitrine-pagina').then((m) => m.VitrinePagina),
          },
          {
            path: 'em-alta',
            title: 'Em alta · Portal do Líder',
            loadComponent: () => import('./paginas/em-alta-pagina').then((m) => m.EmAltaPagina),
          },
          {
            path: 'minha-jornada',
            title: 'Minha jornada · Portal do Líder',
            loadComponent: () => import('./paginas/minha-jornada-pagina').then((m) => m.MinhaJornadaPagina),
          },
          {
            path: 'temas',
            title: 'Navegar por tema · Portal do Líder',
            loadComponent: () => import('./paginas/temas-pagina').then((m) => m.TemasPagina),
          },
          {
            path: 'busca',
            title: 'Busca · Portal do Líder',
            loadComponent: () => import('./paginas/busca-pagina').then((m) => m.BuscaPagina),
          },
        ],
      },
    ],
  },
];
