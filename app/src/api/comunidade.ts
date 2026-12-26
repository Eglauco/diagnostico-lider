import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { create } from 'zustand';

import type { AlvoDaDenuncia, MotivoDaDenuncia } from '@/dominio/comunidade';

import { api } from './cliente';
import type {
  Bloqueado,
  BuscaNaComunidade,
  InicioDaComunidade,
  Mural,
  PaginaDoMentor,
  PerfilDoLider,
  Post,
  PostResumo,
  Resposta,
} from './tipos';

/*
 * As ações da Comunidade (POST/PUT/DELETE em /api/portal/comunidade). Cada uma muda o que já está em cache (o mural,
 * a conversa, o perfil e a busca), para a tela responder na hora; se o servidor recusar, volta ao que era.
 */

const COMUNIDADE = '/api/portal/comunidade';
const enc = encodeURIComponent;

type MudarPost = (p: PostResumo) => PostResumo;

/** Os perfis e as páginas dos mentores são lidos de novo (o que a pessoa escreveu ou mudou aparece lá). */
export function relerPerfis(consultas: QueryClient): void {
  void consultas.invalidateQueries({ queryKey: ['comunidade', 'lider'] });
  void consultas.invalidateQueries({ queryKey: ['comunidade', 'mentor'] });
}

/** Aplica a mudança no post onde ele aparecer: no mural, na conversa aberta, nos perfis e na busca. */
export function mudarPost(consultas: QueryClient, id: string, mudar: MudarPost): void {
  const noPost = <P extends PostResumo>(p: P): P => (p.id === id ? { ...p, ...mudar(p) } : p);
  consultas.setQueriesData<InfiniteData<Mural>>({ queryKey: ['comunidade', 'mural'] }, (d) =>
    d
      ? {
          ...d,
          pages: d.pages.map((pg) => ({ ...pg, posts: pg.posts.map(noPost), emAlta: pg.emAlta.map(noPost) })),
        }
      : d,
  );
  consultas.setQueryData<Post>(['comunidade', 'post', id], (p) => (p ? noPost(p) : p));
  const noPerfil = (perfil: PerfilDoLider): PerfilDoLider => ({
    ...perfil,
    conversas: perfil.conversas.map(noPost),
    respostas: perfil.respostas.map((r) => ({ ...r, post: noPost(r.post) })),
  });
  consultas.setQueriesData<PerfilDoLider>({ queryKey: ['comunidade', 'lider'] }, (perfil) =>
    perfil ? noPerfil(perfil) : perfil,
  );
  consultas.setQueriesData<PaginaDoMentor>({ queryKey: ['comunidade', 'mentor'] }, (d) =>
    d?.perfil ? { ...d, perfil: noPerfil(d.perfil) } : d,
  );
  consultas.setQueriesData<BuscaNaComunidade>({ queryKey: ['comunidade', 'busca'] }, (b) =>
    b ? { ...b, conversas: b.conversas.map((c) => ({ ...c, post: noPost(c.post) })) } : b,
  );
}

/** Aplica a mudança numa resposta da conversa aberta (nos dois níveis). */
export function mudarResposta(
  consultas: QueryClient,
  postId: string,
  respostaId: string,
  mudar: (r: Resposta) => Resposta,
): void {
  const naLista = (lista: Resposta[]): Resposta[] =>
    lista.map((r) => (r.id === respostaId ? mudar(r) : { ...r, respostas: naLista(r.respostas) }));
  consultas.setQueryData<Post>(['comunidade', 'post', postId], (p) => (p ? { ...p, lista: naLista(p.lista) } : p));
}

/** "Ajudou" (ou "Apoio" no ritual) num post: muda na hora e volta se o servidor recusar. */
export async function reagirAoPost(consultas: QueryClient, post: PostResumo, ligado: boolean): Promise<void> {
  const campo = post.tipo === 'ritual' ? 'apoio' : 'ajudou';
  const conta = (p: PostResumo, l: boolean) => ({ ...p, reagiu: l, [campo]: Math.max(0, p[campo] + (l ? 1 : -1)) });
  mudarPost(consultas, post.id, (p) => (p.reagiu === ligado ? p : conta(p, ligado)));
  try {
    const r = await api<{ total: number; reagiu: boolean }>(`${COMUNIDADE}/reacoes`, {
      metodo: 'PUT',
      corpo: { alvo: 'post', id: post.id, ligado },
    });
    mudarPost(consultas, post.id, (p) => ({ ...p, reagiu: r.reagiu, [campo]: r.total }));
  } catch (e) {
    mudarPost(consultas, post.id, (p) => (p.reagiu === ligado ? conta(p, !ligado) : p));
    throw e;
  }
}

export async function reagirAResposta(
  consultas: QueryClient,
  postId: string,
  resposta: Resposta,
  ligado: boolean,
): Promise<void> {
  const conta = (r: Resposta, l: boolean) => ({ ...r, reagiu: l, ajudou: Math.max(0, r.ajudou + (l ? 1 : -1)) });
  mudarResposta(consultas, postId, resposta.id, (r) => (r.reagiu === ligado ? r : conta(r, ligado)));
  try {
    const r = await api<{ total: number; reagiu: boolean }>(`${COMUNIDADE}/reacoes`, {
      metodo: 'PUT',
      corpo: { alvo: 'resposta', id: resposta.id, ligado },
    });
    mudarResposta(consultas, postId, resposta.id, (x) => ({ ...x, reagiu: r.reagiu, ajudou: r.total }));
  } catch (e) {
    mudarResposta(consultas, postId, resposta.id, (x) => (x.reagiu === ligado ? conta(x, !ligado) : x));
    throw e;
  }
}

export async function seguirPost(consultas: QueryClient, id: string, seguindo: boolean): Promise<void> {
  mudarPost(consultas, id, (p) => ({ ...p, seguindo }));
  try {
    const r = await api<{ seguindo: boolean }>(`${COMUNIDADE}/posts/${enc(id)}/seguir`, {
      metodo: 'PUT',
      corpo: { seguindo },
    });
    mudarPost(consultas, id, (p) => ({ ...p, seguindo: r.seguindo }));
  } catch (e) {
    mudarPost(consultas, id, (p) => ({ ...p, seguindo: !seguindo }));
    throw e;
  }
}

/** Seguir um conteúdo: as conversas dele entram em "Conteúdos que sigo". */
export async function seguirConteudo(consultas: QueryClient, slug: string, seguindo: boolean): Promise<void> {
  const r = await api<{ conteudosQueSigo: string[] }>(`${COMUNIDADE}/conteudos/${enc(slug)}/seguir`, {
    metodo: 'PUT',
    corpo: { seguindo },
  });
  consultas.setQueryData<InicioDaComunidade>(['comunidade', 'inicio'], (i) =>
    i ? { ...i, conteudosQueSigo: r.conteudosQueSigo } : i,
  );
  void consultas.invalidateQueries({ queryKey: ['comunidade', 'mural', 'conteudos-que-sigo'] });
}

/** Aceitar as regras da comunidade (antes disso, dá para ler, mas não para escrever nem reagir). */
export async function aceitarRegras(consultas: QueryClient): Promise<void> {
  const inicio = await api<InicioDaComunidade>(`${COMUNIDADE}/regras`, { metodo: 'POST', corpo: {} });
  consultas.setQueryData(['comunidade', 'inicio'], inicio);
  // Quem já escolheu as mensagens antes das regras passa a poder escrever.
  void consultas.invalidateQueries({ queryKey: ['mensagens'] });
}

export async function publicar(consultas: QueryClient, texto: string, conteudo: string | null): Promise<PostResumo> {
  const post = await api<PostResumo>(`${COMUNIDADE}/posts`, { metodo: 'POST', corpo: { texto, conteudo } });
  void consultas.invalidateQueries({ queryKey: ['comunidade', 'mural'] });
  relerPerfis(consultas);
  return post;
}

/** Responder o post ou uma resposta (naResposta: o servidor põe a sua no fio da resposta de cima). */
export async function responder(
  consultas: QueryClient,
  postId: string,
  texto: string,
  naResposta: string | null,
): Promise<Resposta> {
  const resposta = await api<Resposta>(`${COMUNIDADE}/posts/${enc(postId)}/respostas`, {
    metodo: 'POST',
    corpo: { texto, naResposta },
  });
  await consultas.invalidateQueries({ queryKey: ['comunidade', 'post', postId] });
  mudarPost(consultas, postId, (p) => ({ ...p, seguindo: true }));
  void consultas.invalidateQueries({ queryKey: ['comunidade', 'mural'] });
  return resposta;
}

export async function apagarPost(consultas: QueryClient, id: string): Promise<void> {
  await api(`${COMUNIDADE}/posts/${enc(id)}`, { metodo: 'DELETE' });
  consultas.removeQueries({ queryKey: ['comunidade', 'post', id] });
  void consultas.invalidateQueries({ queryKey: ['comunidade', 'mural'] });
  relerPerfis(consultas);
}

export async function apagarResposta(consultas: QueryClient, postId: string, id: string): Promise<void> {
  await api(`${COMUNIDADE}/respostas/${enc(id)}`, { metodo: 'DELETE' });
  await consultas.invalidateQueries({ queryKey: ['comunidade', 'post', postId] });
  void consultas.invalidateQueries({ queryKey: ['comunidade', 'mural'] });
}

/**
 * Bloquear (ou desbloquear) um líder: nenhum dos dois vê mais as conversas, as respostas e o perfil do outro, nem manda
 * mensagem. O servidor já filtra; aqui a comunidade e as mensagens em cache são lidas de novo para mudar na hora.
 */
export async function bloquear(consultas: QueryClient, codigo: string, bloqueado: boolean): Promise<Bloqueado[]> {
  const lista = await api<Bloqueado[]>(`${COMUNIDADE}/lideres/${enc(codigo)}/bloqueio`, {
    metodo: 'PUT',
    corpo: { bloqueado },
  });
  consultas.setQueryData(['comunidade', 'bloqueios'], lista);
  void consultas.invalidateQueries({ queryKey: ['comunidade'], predicate: (q) => q.queryKey[1] !== 'bloqueios' });
  void consultas.invalidateQueries({ queryKey: ['mensagens'] });
  void consultas.invalidateQueries({ queryKey: ['avisos'] });
  // Nas aulas, somem as perguntas em que a pessoa mostra o nome.
  void consultas.invalidateQueries({ queryKey: ['perguntas', 'aula'] });
  return lista;
}

export async function denunciar(
  alvo: AlvoDaDenuncia,
  id: string,
  motivo: MotivoDaDenuncia,
  nota: string | null,
): Promise<void> {
  await api(`${COMUNIDADE}/denuncias`, { metodo: 'POST', corpo: { alvo, id, motivo, nota } });
  useDenunciados.setState((s) => ({ itens: { ...s.itens, [`${alvo}:${id}`]: motivo } }));
}

type Denunciados = Record<string, MotivoDaDenuncia>;

/**
 * O que você denunciou nesta sessão, com o motivo: o lugar dele vira o recado "Recebemos a sua denúncia" na hora (o
 * servidor também o esconde de você nas próximas leituras, até alguém rever).
 */
export const useDenunciados = create<{ itens: Denunciados }>(() => ({ itens: {} }));

/** O motivo com que você denunciou isto (nulo: não denunciou). */
export const denunciaDe = (itens: Denunciados, alvo: AlvoDaDenuncia, id: string | null | undefined) =>
  itens[`${alvo}:${id}`] ?? null;

/** Outra conta entrou no aparelho: o que uma pessoa denunciou não aparece para a próxima. */
export const esquecerDenuncias = () => useDenunciados.setState({ itens: {} });
