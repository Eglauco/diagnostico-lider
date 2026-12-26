import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * O que sai pronto do build, em HTML: só as páginas públicas que o Google lê e que precisam abrir na hora no celular. Todas
 * as outras (o diagnóstico, o portal, o painel) continuam montadas no navegador, a partir do index.csr.html.
 */
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'privacidade', renderMode: RenderMode.Prerender },
  { path: 'termos', renderMode: RenderMode.Prerender },
  { path: 'suporte', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Client },
];
