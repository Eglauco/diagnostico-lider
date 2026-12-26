import { RenderMode, ServerRoute } from '@angular/ssr';

/** No site, todas as páginas saem prontas do build: a hospedagem só entrega arquivos. A última rota é a "/404" (app.routes.site.ts). */
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'privacidade', renderMode: RenderMode.Prerender },
  { path: 'termos', renderMode: RenderMode.Prerender },
  { path: 'suporte', renderMode: RenderMode.Prerender },
  { path: '404', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Client },
];
