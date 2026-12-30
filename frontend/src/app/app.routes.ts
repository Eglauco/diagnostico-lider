import { Routes } from '@angular/router';

import { DIAGNOSTICO_INDIVIDUAL } from './compartilhado/nomes';

export const routes: Routes = [
  // A página inicial: a Liderança Adulta, o portal e o convite para criar a conta.
  {
    path: '',
    pathMatch: 'full',
    title: 'Liderança Adulta: exigir com respeito',
    loadComponent: () => import('./inicio/inicio-pagina').then((m) => m.InicioPagina),
  },
  // A política de privacidade, do site e do app. As lojas pedem um endereço público, sem login.
  {
    path: 'privacidade',
    title: 'Política de Privacidade · Liderança Adulta',
    loadComponent: () =>
      import('./privacidade/privacidade-pagina').then((m) => m.PrivacidadePagina),
  },
  // Os Termos de uso, aceitos no cadastro, e o suporte de quem não tem conta ou não consegue entrar: também abertos, para as lojas.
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
  // Link geral do diagnóstico (vários clientes, sem empresa). Até 24/12/2026 ele ficava em "/". Com o diagnóstico individual desligado
  // (compartilhado/nomes.ts), quem ainda tem esse link vai para o portal.
  {
    path: 'diagnostico',
    ...(DIAGNOSTICO_INDIVIDUAL
      ? {
          title: 'Diagnóstico de carreira do líder',
          loadComponent: () =>
            import('./diagnostico/diagnostico-pagina').then((m) => m.DiagnosticoPagina),
        }
      : { pathMatch: 'full' as const, redirectTo: 'portal-lider' }),
  },
  // Link de uma campanha específica, por exemplo vinculada a uma empresa: /c/demo
  {
    path: 'c/:codigo',
    title: 'Diagnóstico de carreira do líder',
    loadComponent: () =>
      import('./diagnostico/diagnostico-pagina').then((m) => m.DiagnosticoPagina),
  },
  // Convite nominal: link pessoal do líder, com os dados da planilha do RH para confirmar.
  {
    path: 'i/:token',
    title: 'Seu convite · Diagnóstico de carreira do líder',
    loadComponent: () =>
      import('./diagnostico/diagnostico-pagina').then((m) => m.DiagnosticoPagina),
  },
  {
    path: 'resultado/:id',
    title: 'Seu diagnóstico de carreira',
    loadComponent: () => import('./resultado/resultado-pagina').then((m) => m.ResultadoPagina),
  },
  // Modo Palco: a plateia da palestra responde pelo celular (QR Code do telão)…
  {
    path: 'p/:codigo',
    title: 'Palestra ao vivo',
    loadComponent: () => import('./palco/palco-pagina').then((m) => m.PalcoPagina),
  },
  // …e o telão mostra a curva da sala ao vivo, em qualquer computador, só com a chave.
  {
    path: 'telao/:chave',
    title: 'Telão · Palestra ao vivo',
    loadComponent: () => import('./palco/telao/telao-pagina').then((m) => m.TelaoPagina),
  },
  // A verificação pública de um certificado do Portal do Líder (o endereço do QR Code do PDF) e,
  // sem o código, a página para digitar o código impresso.
  {
    path: 'certificado',
    title: 'Confira um certificado · Portal do Líder',
    loadComponent: () =>
      import('./certificado/certificado-pagina').then((m) => m.CertificadoPagina),
  },
  {
    path: 'certificado/:codigo',
    title: 'Certificado · Portal do Líder',
    loadComponent: () =>
      import('./certificado/certificado-pagina').then((m) => m.CertificadoPagina),
  },
  // Excluir a conta sem o app (o Google Play pede um endereço na web; a LGPD também). A conta do app Liderança
  // Adulta é a mesma do Portal do Líder.
  {
    path: 'excluir-conta',
    title: 'Excluir a conta · Liderança Adulta',
    loadComponent: () =>
      import('./excluir-conta/excluir-conta-pagina').then((m) => m.ExcluirContaPagina),
  },
  // O Portal do Gestor (/portal-gestor e o antigo /acompanhar) saiu em 21/12/2026: o gestor só recebe os e-mails.
  // Os links antigos caem na página não encontrada, como qualquer endereço que não existe.
  // Portal do Líder: as trilhas e palestras do Alê Prates e mentores, para quem tem conta.
  {
    path: 'portal-lider',
    loadChildren: () => import('./portal/portal.routes').then((m) => m.ROTAS_PORTAL),
  },
  // Painel administrativo (com login: ver admin/acesso/sessao.ts).
  {
    path: 'administrador',
    loadChildren: () => import('./admin/admin.routes').then((m) => m.ROTAS_ADMIN),
  },
  {
    path: '**',
    title: 'Página não encontrada',
    loadComponent: () => import('./nao-encontrado').then((m) => m.EnderecoErrado),
  },
];
