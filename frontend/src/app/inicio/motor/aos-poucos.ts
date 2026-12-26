/** O navegador avisa quando está folgado. O Safari não avisa: aí, um respiro curto. */
const naFolga = (fazer: () => void): void => {
  if ('requestIdleCallback' in window) requestIdleCallback(fazer, { timeout: 2000 });
  else setTimeout(fazer, 120);
};

/**
 * As partes de baixo da página nascem com a altura estimada e sem conta nenhuma (a classe "depois", com content-visibility):
 * assim a abertura aparece logo. Com ela na tela, as outras entram uma por vez, nas folgas do navegador, e as letras de cada
 * cena já ficam prontas: quando a pessoa chega, nada engasga. Devolve a função que para no meio.
 */
export function calcularAosPoucos(partes: Iterable<HTMLElement>): () => void {
  // Quem não segura a página sozinho quando algo de cima muda de altura (Safari) leva um empurrão igual à diferença.
  const segura = CSS.supports('overflow-anchor', 'auto');
  const fila: (() => void)[] = [];
  for (const parte of partes) {
    fila.push(() => {
      const antes = parte.offsetHeight;
      const acima = parte.getBoundingClientRect().bottom < 0;
      parte.classList.remove('depois');
      const mudou = parte.offsetHeight - antes;
      if (acima && !segura) scrollBy({ top: mudou, behavior: 'instant' });
    });
    parte.querySelectorAll('.cena.anda').forEach((cena) =>
      fila.push(() => {
        cena.classList.add('calculada');
        cena.firstElementChild?.getBoundingClientRect();
      }),
    );
  }
  let parou = false;
  const proxima = () => {
    if (parou) return;
    fila.shift()?.();
    if (fila.length) naFolga(proxima);
  };
  naFolga(proxima);
  return () => (parou = true);
}
