/** Um pedaço do texto da mensagem: com link, leva para fora (ou para dentro do portal, sem abrir outra aba). */
export interface PedacoDoTexto {
  texto: string;
  link: string | null;
  interno: boolean;
}

/** http(s)://… ou www.…, até o espaço; a pontuação do fim da frase fica de fora. */
const LINK = /(?:https?:\/\/|www\.)[^\s<>"']+/giu;

/** O texto com os endereços da internet separados. Só http e https viram link. */
export function pedacosDoTexto(texto: string, origem: string): PedacoDoTexto[] {
  const pedacos: PedacoDoTexto[] = [];
  let fim = 0;
  for (const achado of texto.matchAll(LINK)) {
    const inicio = achado.index;
    let endereco = achado[0].replace(/[.,;:!?…]+$/u, '');
    // O parêntese do fim só entra se abriu dentro do endereço.
    while (endereco.endsWith(')') && !endereco.includes('(')) endereco = endereco.slice(0, -1);
    const url = enderecoSeguro(endereco);
    if (!url) continue;
    if (inicio > fim) pedacos.push({ texto: texto.slice(fim, inicio), link: null, interno: false });
    const interno = url.origin === origem && url.pathname.startsWith('/portal-lider');
    pedacos.push({
      texto: endereco,
      link: interno ? url.pathname + url.search + url.hash : url.href,
      interno,
    });
    fim = inicio + endereco.length;
  }
  if (fim < texto.length) pedacos.push({ texto: texto.slice(fim), link: null, interno: false });
  return pedacos;
}

function enderecoSeguro(texto: string): URL | null {
  try {
    const url = new URL(/^www\./i.test(texto) ? `https://${texto}` : texto);
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.')
      ? url
      : url.hostname === 'localhost'
        ? url
        : null;
  } catch {
    return null;
  }
}
