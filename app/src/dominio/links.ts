import type { Href } from 'expo-router';

import { idDaRotaDoMentor } from './catalogo';
import { LOJA_NO_APP } from './loja';
import { rotaDaPaginaDoMentor, type ParteDoMentor } from './mentores';
import { PLANOS_NO_APP } from './planos';

/** As partes da página do mentor que um link pode pedir (#comunidade), as mesmas do site. */
const PARTES = new Set<string>(['conteudos', 'duvidas', 'comunidade', 'sobre']);

/** Um endereço malfeito ("100%", numa mensagem) não pode derrubar o app: fica como veio. */
function decifrar(parte: string): string {
  try {
    return decodeURIComponent(parte);
  } catch {
    return parte;
  }
}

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
  const [semAncora, ancora = ''] = semOrigem.split('#');
  const [caminho, busca = ''] = semAncora.split('?');
  const parametros = new Map(
    busca
      .split('&')
      .filter(Boolean)
      .map((par) => {
        const [k, v = ''] = par.split('=');
        return [decifrar(k), decifrar(v.replace(/\+/g, ' '))] as const;
      }),
  );
  const q = { get: (k: string) => parametros.get(k) ?? null };
  const partes = caminho
    .replace(/^\/portal-lider\/?/, '')
    .split('/')
    .filter(Boolean)
    .map(decifrar);
  const [secao, id, mais] = partes;
  switch (secao) {
    case undefined:
      return q.get('t') ? { pathname: '/conteudo/[id]', params: { id: q.get('t')! } } : '/';
    case 'assistir':
      if (!id) return '/';
      // A resposta de uma pergunta: a tela das perguntas da aula, já nela (o player deitado não é lugar de ler).
      if (q.get('perguntas') && q.get('aula'))
        return {
          pathname: '/perguntas/[id]',
          params: { id, aula: q.get('aula')!, ...(q.get('pergunta') ? { pergunta: q.get('pergunta')! } : {}) },
        };
      return {
        pathname: '/assistir/[id]',
        params: {
          id,
          ...(q.get('aula') ? { aula: q.get('aula')! } : {}),
          ...(q.get('em') ? { em: q.get('em')! } : {}),
        },
      };
    case 'minhas-perguntas':
      return q.get('pergunta')
        ? { pathname: '/minhas-perguntas', params: { pergunta: q.get('pergunta')! } }
        : '/minhas-perguntas';
    case 'mentor': {
      const params: Record<string, string> = {};
      for (const k of ['pergunta', 'resposta', 'conteudo', 'avisos']) if (q.get(k)) params[k] = q.get(k)!;
      return { pathname: '/mentor', params };
    }
    case 'mensagens': {
      if (!id) return '/mensagens';
      if (id === 'pedidos') return '/mensagens/pedidos';
      if (id === 'ajustes') return '/mensagens/ajustes';
      if (id === 'nova') return { pathname: '/mensagens/nova', params: q.get('tema') ? { tema: q.get('tema')! } : {} };
      const params: { codigo: string } & Record<string, string> = { codigo: id };
      for (const k of ['combinado', 'mensagem', 'tema', 'post']) if (q.get(k)) params[k] = q.get(k)!;
      return { pathname: '/mensagens/[codigo]', params };
    }
    case 'suporte': {
      if (id === 'atendimentos') return '/suporte/atendimentos';
      if (id && /^\d+$/.test(id)) return { pathname: '/suporte/[id]', params: { id } };
      const params: Record<string, string> = {};
      for (const k of ['sobre', 'conteudo', 'aula', 'em']) if (q.get(k)) params[k] = q.get(k)!;
      return { pathname: '/suporte', params };
    }
    case 'avaliacao':
      return id && mais ? { pathname: '/avaliacao/[id]/[modulo]', params: { id, modulo: mais } } : '/avaliacoes';
    case 'comunidade':
      // A decisão da moderação, com o pedido de revisão, é uma página do site.
      if (id === 'moderacao') return null;
      if (id === 'lider' && mais) return { pathname: '/lider/[codigo]', params: { codigo: mais } };
      if (id === 'conversa' && mais)
        return {
          pathname: '/post/[id]',
          params: { id: mais, ...(/^resposta-\d+$/.test(ancora) ? { resposta: ancora.slice(9) } : {}) },
        };
      return q.get('post') ? { pathname: '/post/[id]', params: { id: q.get('post')! } } : '/comunidade';
    case 'mentores': {
      // A lista dos mentores é do site; a página de cada um, dos dois.
      const mentor = idDaRotaDoMentor(id);
      if (!mentor) return null;
      return rotaDaPaginaDoMentor(mentor, PARTES.has(ancora) ? (ancora as ParteDoMentor) : undefined);
    }
    case 'loja':
      if (!LOJA_NO_APP) return '/';
      if (id === 'pedidos') {
        // O sino e os e-mails apontam o pedido: "#pedido-123".
        const pedido = /^pedido-(\w+)$/.exec(ancora)?.[1];
        return pedido ? { pathname: '/loja/pedidos', params: { pedido } } : '/loja/pedidos';
      }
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
      return id === 'preferencias' ? '/avisos-no-celular' : '/avisos';
    case 'meu-perfil':
      return '/meu-perfil';
    case 'minha-lista':
      return '/minha-lista';
    case 'planos':
      if (!PLANOS_NO_APP) return '/';
      return q.get('conteudo') ? { pathname: '/planos', params: { conteudo: q.get('conteudo')! } } : '/planos';
    case 'meu-plano':
      return PLANOS_NO_APP ? '/meu-plano' : '/';
    default:
      return null;
  }
}
