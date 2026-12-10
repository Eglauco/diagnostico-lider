import { IMAGE_LOADER } from '@angular/common';
import { inject } from '@angular/core';
import { ResolveFn, Routes } from '@angular/router';

import { CatalogoDoPortal } from './catalogo-do-portal';
import { comCatalogo, exigeConta, semConta } from './conta/guardas';
import { carregarImagem } from './imagens';

const acesso = () => import('./conta/acesso-pagina').then((m) => m.AcessoPagina);

/** A aba do navegador com o nome do mentor (o catálogo já foi lido pela guarda comCatalogo). */
const tituloDoMentor: ResolveFn<string> = (rota) => {
  const m = inject(CatalogoDoPortal).mentorDaRota(rota.paramMap.get('mentor'));
  return m ? `${m.nome} · Mentores · Portal do Líder` : 'Mentores · Portal do Líder';
};

/** A aba do navegador com o nome da categoria (Trilhas, Palestras… do cadastro do painel). */
const tituloDaCategoria: ResolveFn<string> = (rota) => {
  const c = inject(CatalogoDoPortal).categoria(rota.paramMap.get('categoria'));
  return c ? `${c.plural} · Portal do Líder` : 'Página não encontrada · Portal do Líder';
};

/**
 * Portal do Líder: /portal-lider, só para quem tem conta (quem concluiu o diagnóstico, os gestores
 * que acompanham a avaliação e a equipe do painel). Entrar, criar o acesso e trocar a senha ficam de
 * fora do layout; o player (tela cheia) e a avaliação dos módulos também, sem o cabeçalho, e o link
 * de parar o resumo semanal (sem conta). As
 * outras páginas dividem o cabeçalho, o rodapé e a janela de detalhes (?t=). Todas com conta leem o
 * catálogo publicado antes de abrir (comCatalogo).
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
      // O link do fim do resumo semanal: abre com ou sem conta (o token do e-mail basta) e só muda algo
      // com um toque (os filtros de segurança das empresas abrem os links sozinhos).
      {
        path: 'descadastro',
        title: 'Resumo semanal · Portal do Líder',
        loadComponent: () => import('./avisos/descadastro-pagina').then((m) => m.DescadastroPagina),
      },
      {
        path: 'assistir/:id',
        title: 'Assistir · Portal do Líder',
        canActivate: [exigeConta, comCatalogo],
        loadComponent: () => import('./player/player-pagina').then((m) => m.PlayerPagina),
      },
      {
        path: 'avaliacao/:id/:modulo',
        title: 'Avaliação · Portal do Líder',
        canActivate: [exigeConta, comCatalogo],
        loadComponent: () => import('./prova/prova-pagina').then((m) => m.ProvaPagina),
      },
      {
        path: '',
        canActivate: [exigeConta, comCatalogo],
        loadComponent: () => import('./portal-layout').then((m) => m.PortalLayout),
        children: [
          {
            path: '',
            pathMatch: 'full',
            title: 'Início · Portal do Líder',
            loadComponent: () => import('./paginas/inicio-pagina').then((m) => m.InicioPagina),
          },
          {
            path: 'em-alta',
            title: 'Em alta · Portal do Líder',
            loadComponent: () => import('./paginas/em-alta-pagina').then((m) => m.EmAltaPagina),
          },
          {
            path: 'minha-jornada',
            title: 'Minha jornada · Portal do Líder',
            loadComponent: () =>
              import('./paginas/minha-jornada-pagina').then((m) => m.MinhaJornadaPagina),
          },
          // As páginas de cada parte da jornada (o "Ver…" dos cartões).
          {
            path: 'minha-jornada/ritmo',
            title: 'Seu ritmo · Minha jornada · Portal do Líder',
            loadComponent: () => import('./jornada/ritmo-pagina').then((m) => m.RitmoPagina),
          },
          {
            path: 'minha-jornada/avaliacoes',
            title: 'Suas avaliações · Minha jornada · Portal do Líder',
            loadComponent: () =>
              import('./jornada/avaliacoes-pagina').then((m) => m.AvaliacoesPagina),
          },
          {
            path: 'minha-jornada/curva',
            title: 'Sua curva · Minha jornada · Portal do Líder',
            loadComponent: () => import('./jornada/curva-pagina').then((m) => m.CurvaPagina),
          },
          {
            path: 'minha-jornada/certificados',
            title: 'Seus certificados · Minha jornada · Portal do Líder',
            loadComponent: () =>
              import('./jornada/certificados-pagina').then((m) => m.CertificadosPagina),
          },
          {
            path: 'temas',
            title: 'Navegar por tema · Portal do Líder',
            loadComponent: () => import('./paginas/temas-pagina').then((m) => m.TemasPagina),
          },
          {
            path: 'mentores',
            title: 'Mentores · Portal do Líder',
            loadComponent: () => import('./paginas/mentores-pagina').then((m) => m.MentoresPagina),
          },
          {
            path: 'mentores/:mentor',
            title: tituloDoMentor,
            loadComponent: () => import('./paginas/mentor-pagina').then((m) => m.MentorPagina),
          },
          {
            path: 'avisos',
            title: 'Avisos · Portal do Líder',
            loadComponent: () => import('./avisos/avisos-pagina').then((m) => m.AvisosPagina),
          },
          {
            path: 'avisos/preferencias',
            title: 'Avisos e e-mails · Portal do Líder',
            loadComponent: () => import('./avisos/preferencias-pagina').then((m) => m.PreferenciasPagina),
          },
          {
            path: 'busca',
            title: 'Busca · Portal do Líder',
            loadComponent: () => import('./paginas/busca-pagina').then((m) => m.BuscaPagina),
          },
          // A página de cada categoria (/portal-lider/trilhas…). Fica por último: os endereços acima
          // valem antes (o painel não deixa uma categoria usar um deles).
          {
            path: ':categoria',
            title: tituloDaCategoria,
            loadComponent: () => import('./paginas/vitrine-pagina').then((m) => m.VitrinePagina),
          },
        ],
      },
    ],
  },
];
