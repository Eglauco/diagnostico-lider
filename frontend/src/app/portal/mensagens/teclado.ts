/**
 * O teclado do iPhone cobre a tela sem diminuir a janela (o Android já diminui, pelo interactive-widget do index.html).
 * Conta o que sobrou à vista a cada mudança (nulo: sem teclado) e devolve como parar.
 */
export function acompanharOTeclado(
  janela: Window,
  mudou: (aVista: VisualViewport | null) => void,
): () => void {
  const vista = janela.visualViewport;
  if (!vista) return () => undefined;
  const medir = () =>
    mudou(vista.scale === 1 && janela.innerHeight - vista.height > 120 ? vista : null);
  vista.addEventListener('resize', medir);
  vista.addEventListener('scroll', medir);
  medir();
  return () => {
    vista.removeEventListener('resize', medir);
    vista.removeEventListener('scroll', medir);
  };
}

/** Com o teclado do iPhone, a altura que sobra vai para --pl-altura, e o campo de escrever fica logo acima dele. */
export function cuidarDoTeclado(documento: Document): () => void {
  const janela = documento.defaultView!;
  const raiz = documento.documentElement;
  const parar = acompanharOTeclado(janela, (vista) => {
    if (vista) {
      raiz.style.setProperty('--pl-altura', `${Math.round(vista.height)}px`);
      if (vista.offsetTop > 0) janela.scrollTo(0, 0);
    } else raiz.style.removeProperty('--pl-altura');
  });
  return () => {
    parar();
    raiz.style.removeProperty('--pl-altura');
  };
}
