import { inject } from '@angular/core';
import { Params, Router, Routes } from '@angular/router';

import { exigeLogin, soVisitante } from './acesso/sessao';
import { AdminLayout } from './admin-layout';
import { EmpresaLayout } from './empresa/empresa-layout';

/**
 * Os endereços antigos do Desenvolvimento (a aba de cada empresa e a do Diagnóstico Geral, até 20/12/2026) abrem a
 * tela única, mantendo a seção, o líder e o conteúdo abertos (sem empresa: o portal não tem mais empresa). Os líderes
 * sem empresa tinham o número do diagnóstico como id; na tela única, o id é o número negativo. O ?empresa= de antes
 * sai do endereço.
 */
function paraODesenvolvimento(queryParams: Params, liderNegativo = false) {
  const lider = Number(queryParams['lider']);
  const { empresa: _empresa, ...resto } = queryParams;
  return inject(Router).createUrlTree(['/administrador/desenvolvimento'], {
    queryParams: {
      ...resto,
      ...(liderNegativo && lider > 0 ? { lider: -lider } : {}),
    },
  });
}

export const ROTAS_ADMIN: Routes = [
  {
    path: 'entrar',
    title: 'Entrar · Administrador',
    canActivate: [soVisitante],
    loadComponent: () => import('./acesso/admin-entrar').then((m) => m.AdminEntrar),
  },
  {
    // As notas do apresentador, na outra janela (aberta pela apresentação): a página inteira, sem
    // o cabeçalho e as abas do painel.
    path: 'empresas/:id/notas',
    title: 'Notas do apresentador · Administrador',
    canActivate: [exigeLogin],
    loadComponent: () => import('./resultado/notas-pagina').then((m) => m.NotasPagina),
  },
  {
    path: '',
    component: AdminLayout,
    canActivate: [exigeLogin],
    children: [
      {
        // A casa do painel é a carteira de empresas. Um link antigo da lista com ?campanha= vai para
        // o Diagnóstico Geral, que manda o link de empresa para a aba Diagnóstico dela.
        path: '',
        pathMatch: 'full',
        redirectTo: ({ queryParams }) => (queryParams['campanha'] ? 'geral' : 'empresas'),
      },
      {
        path: 'geral',
        title: 'Diagnóstico Geral · Administrador',
        data: { modo: 'geral' },
        loadComponent: () => import('./admin-lista').then((m) => m.AdminLista),
      },
      {
        // O Portal do Líder de todos os líderes numa tela só (?empresa=, ?secao=, ?lider=, ?conteudo=).
        path: 'desenvolvimento',
        title: 'Desenvolvimento · Administrador',
        loadComponent: () =>
          import('./desenvolvimento/admin-desenvolvimento').then((m) => m.AdminDesenvolvimento),
      },
      // Endereços antigos: a aba dos líderes sem empresa e a de cada empresa.
      {
        path: 'geral/desenvolvimento',
        redirectTo: ({ queryParams }) => paraODesenvolvimento(queryParams, true),
      },
      {
        path: 'empresas/:id/desenvolvimento',
        redirectTo: ({ queryParams }) => paraODesenvolvimento(queryParams),
      },
      {
        path: 'diagnosticos/:id',
        title: 'Diagnóstico · Administrador',
        loadComponent: () => import('./admin-detalhe').then((m) => m.AdminDetalhe),
      },
      {
        path: 'empresas',
        title: 'Empresas · Administrador',
        loadComponent: () => import('./admin-empresas').then((m) => m.AdminEmpresas),
      },
      {
        path: 'empresas/nova',
        title: 'Cadastrar empresa · Administrador',
        loadComponent: () => import('./admin-nova-empresa').then((m) => m.AdminNovaEmpresa),
      },
      {
        // Tudo da empresa num lugar só: o cabeçalho fica, as abas trocam embaixo.
        path: 'empresas/:id',
        component: EmpresaLayout,
        children: [
          {
            path: '',
            title: 'Empresa · Administrador',
            loadComponent: () => import('./admin-empresa').then((m) => m.AdminEmpresa),
          },
          {
            path: 'diagnostico',
            title: 'Diagnóstico da empresa · Administrador',
            data: { modo: 'empresa' },
            loadComponent: () => import('./admin-lista').then((m) => m.AdminLista),
          },
          {
            path: 'lideres',
            title: 'Líderes · Administrador',
            loadComponent: () => import('./convites/admin-convites').then((m) => m.AdminConvites),
          },
          // Endereço antigo da página de líderes.
          { path: 'convites', redirectTo: 'lideres' },
          {
            // O resultado do grupo e a apresentação para a diretoria (?apresentar=3: aberta na tela 3).
            path: 'resultado',
            title: 'Resultado · Administrador',
            loadComponent: () =>
              import('./resultado/admin-resultado').then((m) => m.AdminResultado),
          },
          {
            // Modo Palco: as palestras na empresa, o telão ao vivo e o resumo anônimo da sala.
            path: 'palco',
            title: 'Palco · Administrador',
            loadComponent: () => import('./palco/admin-palco').then((m) => m.AdminPalco),
          },
          {
            path: 'editar',
            title: 'Marca e cargos · Administrador',
            loadComponent: () => import('./admin-editar-empresa').then((m) => m.AdminEditarEmpresa),
          },
        ],
      },
      {
        // A marca dona do diagnóstico: assina todas as apresentações para a diretoria.
        path: 'sua-marca',
        title: 'Sua marca · Administrador',
        loadComponent: () => import('./sua-marca/sua-marca-pagina').then((m) => m.SuaMarcaPagina),
      },
      {
        // Os conteúdos do Portal do Líder: a lista, o editor de cada conteúdo, os mentores e a home.
        path: 'conteudos',
        loadChildren: () => import('./conteudos/conteudos.routes').then((m) => m.ROTAS_CONTEUDOS),
      },
      {
        // A Loja do Portal do Líder: os pedidos, o catálogo, os créditos e o ranking dos líderes.
        path: 'loja',
        loadChildren: () => import('./loja/loja.routes').then((m) => m.ROTAS_DA_LOJA),
      },
      {
        // O plano gratuito e o pago: quem assina, os conteúdos exclusivos, os preços e as chaves (/api/admin/planos).
        path: 'planos',
        loadChildren: () => import('./planos/planos.routes').then((m) => m.ROTAS_DOS_PLANOS),
      },
      // Endereço antigo da Loja (/administrador/store…): o redirecionamento relativo troca só o primeiro
      // pedaço e mantém o resto do caminho e a query (store/itens/12 → loja/itens/12, ?pedido=, ?conta=).
      { path: 'store', redirectTo: 'loja' },
      {
        // A Comunidade (/api/admin/comunidade): a fila das perguntas ao mentor e as denúncias (?aba=denuncias).
        path: 'comunidade',
        title: 'Comunidade · Administrador',
        loadComponent: () =>
          import('./comunidade/comunidade-pagina').then((m) => m.ComunidadePagina),
      },
      {
        // O Suporte (/api/admin/suporte): a mesa em que a equipe atende os líderes ao vivo, o histórico, os números e os
        // ajustes (?aba=). O que está aberto fica no endereço (?atendimento=).
        path: 'suporte',
        title: 'Suporte · Administrador',
        loadComponent: () => import('./suporte/suporte-pagina').then((m) => m.SuportePagina),
      },
      {
        path: 'usuarios',
        title: 'Usuários · Administrador',
        loadComponent: () => import('./acesso/admin-usuarios').then((m) => m.AdminUsuarios),
      },
      {
        // A conta com que a Apple e o Google entram no app para conferir cada versão (/api/admin/revisores).
        path: 'usuarios/revisores',
        title: 'Conta dos revisores das lojas · Administrador',
        loadComponent: () => import('./acesso/conta-dos-revisores').then((m) => m.PaginaDosRevisores),
      },
    ],
  },
];
