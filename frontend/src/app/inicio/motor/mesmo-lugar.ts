/** O que estava no meio da tela e em que ponto dele a pessoa estava. */
interface Lugar {
  el: Element;
  /** Bem mais alto que a tela, como as cenas: o ponto é quanto dele já rolou. Senão, é a altura dele que está no meio da tela. */
  comprido: boolean;
  ponto: number;
}

/** Depois de a rolagem parar (ms). */
const PAROU = 150;

/**
 * As cenas têm a altura da tela várias vezes. Ao girar o celular (ou mudar a largura da janela), a mesma rolagem cairia noutra
 * parte da página: aqui a pessoa continua na mesma cena, no mesmo ponto dela. Devolve a função que desliga.
 */
export function ficarNoMesmoLugar(pagina: HTMLElement): () => void {
  let lugar: Lugar | undefined;
  let largura = innerWidth;
  let espera: ReturnType<typeof setTimeout> | undefined;

  const anotar = () => {
    // Já girou, e o aviso ainda não chegou: o que vale é o lugar de antes.
    if (innerWidth !== largura) return;
    const noMeio = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    // A roda das crianças (.palco) também ocupa a tela inteira.
    const el = noMeio?.closest('.cena, .palco') ?? noMeio;
    if (!el || !pagina.contains(el)) return;
    const { top, height } = el.getBoundingClientRect();
    const comprido = height > innerHeight * 1.5;
    const ponto = comprido ? -top / (height - innerHeight) : (innerHeight / 2 - top) / height;
    lugar = { el, comprido, ponto };
  };
  const aoRolar = () => {
    clearTimeout(espera);
    espera = setTimeout(anotar, PAROU);
  };
  const aoMudarATela = () => {
    // A barra de endereço do celular muda só a altura, e as cenas não se mexem com ela.
    if (innerWidth === largura) return;
    largura = innerWidth;
    if (!lugar) return;
    const { el, comprido, ponto } = lugar;
    const { top, height } = el.getBoundingClientRect();
    const antes = comprido ? -ponto * (height - innerHeight) : innerHeight / 2 - ponto * height;
    scrollBy({ top: top - antes, behavior: 'instant' });
  };

  window.addEventListener('scroll', aoRolar, { passive: true });
  window.addEventListener('resize', aoMudarATela);
  return () => {
    clearTimeout(espera);
    window.removeEventListener('scroll', aoRolar);
    window.removeEventListener('resize', aoMudarATela);
  };
}
