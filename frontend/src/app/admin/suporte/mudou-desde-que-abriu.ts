import { computed, linkedSignal, type Signal } from '@angular/core';

/** Se o que está escrito numa janela já não é o que estava quando ela abriu: fechar pergunta antes. */
export function mudouDesdeQueAbriu(escrito: () => unknown): Signal<boolean> {
  const agora = computed(() => JSON.stringify(escrito()));
  const aoAbrir = linkedSignal<string, string>({
    source: agora,
    computation: (como, antes) => antes?.value ?? como,
  });
  return computed(() => agora() !== aoAbrir());
}
