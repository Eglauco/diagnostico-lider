import type { Href } from 'expo-router';

/**
 * Para onde vai, no app, um link do site (o dos avisos, das notificações e do e-mail "Sua semana"):
 * /portal-lider?t=<conteúdo> abre o conteúdo, /portal-lider/assistir/<conteúdo>?aula=… o player,
 * /portal-lider/comunidade?post=<id> o post, e assim por diante. Devolve null para o que o app não tem (aí o link
 * abre no navegador). Sem link e com conteúdo, a página do conteúdo.
 */
export function rotaDoLink(link: string | null | undefined, conteudo?: string | null): Href | null {
  if (!link) return conteudo ? { pathname: '/conteudo/[id]', params: { id: conteudo } } : null;
  // Sem URL(): o do React Native não lê os parâmetros (searchParams) em todas as versões.
  const semOrigem = link.replace(/^https?:\/\/[^/]+/i, '');
  if (semOrigem === link && /^[a-z]+:/i.test(link)) return null;
  if (semOrigem !== link && !semOrigem.startsWith('/portal-lider')) return null;
  const [caminho, busca = ''] = semOrigem.split('#')[0].split('?');
  const parametros = new Map(
    busca
      .split('&')
      .filter(Boolean)
      .map((par) => {
        const [k, v = ''] = par.split('=');
        return [decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, ' '))] as const;
      }),
  );
  const q = { get: (k: string) => parametros.get(k) ?? null };
  const partes = caminho
    .replace(/^\/portal-lider\/?/, '')
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent);
  const [secao, id, mais] = partes;
  switch (secao) {
    case undefined:
      return q.get('t') ? { pathname: '/conteudo/[id]', params: { id: q.get('t')! } } : '/';
    case 'assistir':
      if (!id) return '/';
      return { pathname: '/assistir/[id]', params: q.get('aula') ? { id, aula: q.get('aula')! } : { id } };
    case 'avaliacao':
      return id && mais ? { pathname: '/avaliacao/[id]/[modulo]', params: { id, modulo: mais } } : '/avaliacoes';
    case 'comunidade':
      // A decisão da moderação, com o pedido de revisão, é uma página do site.
      if (id === 'moderacao') return null;
      return q.get('post') ? { pathname: '/post/[id]', params: { id: q.get('post')! } } : '/comunidade';
    case 'loja':
      if (id === 'pedidos') return '/loja/pedidos';
      return id ? { pathname: '/loja/[id]', params: { id } } : '/loja';
    case 'minha-jornada':
    case 'jornada':
      if (id === 'certificados') return '/certificados';
      if (id === 'avaliacoes') return '/avaliacoes';
      return '/jornada';
    case 'certificados':
      return '/certificados';
    case 'avaliacoes':
      return '/avaliacoes';
    case 'ranking':
      return '/ranking';
    case 'avisos':
      return '/avisos';
    case 'meu-perfil':
      return '/meu-perfil';
    case 'minha-lista':
      return '/minha-lista';
    default:
      return null;
  }
}
