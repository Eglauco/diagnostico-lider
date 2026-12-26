import { isPlatformBrowser, ViewportScroller } from '@angular/common';
import { DOCUMENT, inject, PLATFORM_ID } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, Scroll } from '@angular/router';

/**
 * Para navegar sem mexer na rolagem: filtros e busca que vivem na URL (?status=, ?busca=) trocam
 * só o conteúdo da mesma tela, e a pessoa continua onde estava.
 * Uso: router.navigate([], { queryParams, state: MANTER_ROLAGEM }).
 */
export const MANTER_ROLAGEM = { manterRolagem: true } as const;

/** Numa fileira que rola para o lado (abas, períodos), deixa o item escolhido inteiro na tela. */
export function mostrarNaFileira(fileira: HTMLElement, item: HTMLElement | null): void {
  if (item) fileira.scrollLeft = item.offsetLeft - (fileira.clientWidth - item.offsetWidth) / 2;
}

/** A página abriu por um endereço: nem recarregada, nem pelo voltar do navegador. */
function abriuPorLink(): boolean {
  const [abertura] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return abertura?.type === 'navigate';
}

/**
 * A rolagem entre navegações (no lugar do scrollPositionRestoration do roteador, que não tem
 * exceção): tela nova abre no topo, inclusive cada pergunta do questionário; voltar e avançar
 * devolvem a posição de antes; navegação com MANTER_ROLAGEM não rola; com âncora (#id), desce até
 * ela. Recarregar devolve a pessoa ao mesmo lugar nas páginas que saem prontas do build: quem faz
 * isso é o navegador. Chame uma vez, no App.
 */
export function cuidarDaRolagem() {
  const router = inject(Router);
  const rolagem = inject(ViewportScroller);
  const documento = inject(DOCUMENT);
  // Só esta função decide: sem isso o navegador também restaura a posição no voltar, por conta própria.
  // Com a página fora da tela, quem decide é ele: o celular descarta a aba parada e a abre de novo depois.
  const quemDecide = () =>
    rolagem.setHistoryScrollRestoration(documento.hidden ? 'auto' : 'manual');
  if (isPlatformBrowser(inject(PLATFORM_ID))) {
    documento.addEventListener('visibilitychange', quemDecide);
    window.addEventListener('pagehide', () => rolagem.setHistoryScrollRestoration('auto'));
  }
  let abertura: number | undefined;
  router.events.pipe(takeUntilDestroyed()).subscribe((e) => {
    // A abertura é marcada aqui, e não pelo primeiro Scroll: numa página que sai pronta do build, o roteador não manda o dela.
    if (e instanceof NavigationEnd) abertura ??= e.id;
    if (!(e instanceof Scroll && e.routerEvent instanceof NavigationEnd)) return;
    quemDecide();
    if (e.routerEvent.id === abertura) {
      // A página já chegou no meio: a pessoa recarregou, ou rolou antes de o JavaScript ficar pronto. Quem abriu um link com
      // âncora desce até ela de novo: a página pode ter mudado de altura desde que o navegador desceu.
      const jaDesceu = rolagem.getScrollPosition()[1] > 0;
      if (jaDesceu && !(e.anchor && abriuPorLink())) return;
    }
    const posicao = e.position;
    if (posicao) {
      // Voltar: a tela ainda está carregando os dados, então a posição é reaplicada quando ela cresce.
      rolagem.scrollToPosition(posicao);
      for (const espera of [150, 500]) setTimeout(() => rolagem.scrollToPosition(posicao), espera);
      return;
    }
    const estado = history.state as { manterRolagem?: boolean } | null;
    if (estado?.manterRolagem) return;
    // Com âncora (ex.: #minha-lista), desce até ela (respeitando o scroll-margin-top, que o
    // ViewportScroller ignora); a tela que ainda carrega dados desce de novo quando eles chegam.
    const alvo = e.anchor ? documento.getElementById(e.anchor) : null;
    if (alvo) alvo.scrollIntoView({ block: 'start' });
    else rolagem.scrollToPosition([0, 0]);
  });
}
