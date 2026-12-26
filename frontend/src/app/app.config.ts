import { ApplicationConfig, isDevMode, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling, withRouterConfig } from '@angular/router';
import { registerLocaleData } from '@angular/common';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import localePt from '@angular/common/locales/pt';

import { contasDeTesteInterceptor } from './admin/acesso/contas-de-teste';
import { sessaoExpiradaInterceptor } from './admin/acesso/sessao';
import { routes } from './app.routes';
import { contaEncerradaInterceptor } from './portal/conta/conta-portal';

registerLocaleData(localePt);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // XSRF fica ligado (padrão): o Angular copia o cookie XSRF-TOKEN no cabeçalho X-XSRF-TOKEN.
    provideHttpClient(withFetch(), withInterceptors([contasDeTesteInterceptor, sessaoExpiradaInterceptor, contaEncerradaInterceptor])),
    provideRouter(
      routes,
      withComponentInputBinding(),
      // As abas da empresa (/administrador/empresas/:id/...) recebem o :id da rota de cima.
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
      // A rolagem fica com cuidarDaRolagem (compartilhado/rolagem.ts): topo em tela nova, posição
      // de antes no voltar, e nada quando só os filtros da mesma tela mudam.
      withInMemoryScrolling({ scrollPositionRestoration: 'disabled' }),
    ),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    // A página inicial e a política saem prontas do build (app.routes.server.ts): o navegador aproveita esse HTML, e um clique dado
    // antes de o JavaScript chegar é repetido depois. No "ng serve" não há página pronta para aproveitar.
    isDevMode() ? [] : provideClientHydration(withEventReplay()),
  ],
};
