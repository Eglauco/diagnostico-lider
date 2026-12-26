import { Routes } from '@angular/router';

/**
 * As páginas do site, o pacote que vai para a hospedagem (compartilhado/enderecos.ts). As quatro primeiras são as mesmas do app.routes.ts:
 * mudou o título ou o arquivo de uma, mude aqui também. O que é do sistema (o portal, o diagnóstico, o painel) não entra: o .htaccess
 * leva cada endereço dele para o lugar certo (scripts/site/montar.mjs).
 */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Liderança Adulta: exigir com respeito',
    loadComponent: () => import('./inicio/inicio-pagina').then((m) => m.InicioPagina),
  },
  {
    path: 'privacidade',
    title: 'Política de Privacidade · Liderança Adulta',
    loadComponent: () =>
      import('./privacidade/privacidade-pagina').then((m) => m.PrivacidadePagina),
  },
  {
    path: 'termos',
    title: 'Termos de uso · Liderança Adulta',
    loadComponent: () => import('./termos/termos-pagina').then((m) => m.TermosPagina),
  },
  {
    path: 'suporte',
    title: 'Suporte · Liderança Adulta',
    loadComponent: () => import('./suporte/pagina-de-suporte').then((m) => m.PaginaDeSuporte),
  },
  // A hospedagem mostra o HTML de "/404" em todo endereço que não existe (ErrorDocument). No navegador, o endereço continua o que a
  // pessoa digitou, e quem casa é a última rota: a página precisa ser a mesma nas duas.
  {
    path: '404',
    title: 'Página não encontrada · Liderança Adulta',
    loadComponent: () => import('./nao-encontrado').then((m) => m.EnderecoErrado),
  },
  {
    path: '**',
    title: 'Página não encontrada · Liderança Adulta',
    loadComponent: () => import('./nao-encontrado').then((m) => m.EnderecoErrado),
  },
];
