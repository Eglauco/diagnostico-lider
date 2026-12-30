import { afterNextRender, DOCUMENT, inject, Signal, signal } from '@angular/core';

/**
 * Um link para o sistema numa página que o aplicativo também abre (?no-app, em index.html): de lá, ele vai com o mesmo aviso, e a
 * página seguinte também aparece sem os caminhos para o portal. Só se sabe disso no navegador, porque a página sai pronta do build.
 */
export function linkParaOSistema(endereco: string): Signal<string> {
  const link = signal(endereco);
  const raiz = inject(DOCUMENT).documentElement;
  afterNextRender(() => {
    if (raiz.classList.contains('no-app')) link.set(endereco + '?no-app');
  });
  return link.asReadonly();
}
