import { keepPreviousData, queryOptions, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { contagemNoApp } from '@/dominio/avisos';
import { disponivel, emAlta, temTop10, type Titulo } from '@/dominio/catalogo';
import type { FiltroDoMural } from '@/dominio/comunidade';
import { jornadaDoApp } from '@/dominio/diagnostico';
import { useEstado } from '@/dominio/estado';
import { registrarImagens } from '@/dominio/imagens';
import { LOJA_NO_APP } from '@/dominio/loja';
import { quaseTudoFechado } from '@/dominio/planos';

import { api } from './cliente';
import type {
  Avisos,
  Bloqueado,
  BuscaNaComunidade,
  InicioDaComunidade,
  PerfilDoLider,
  Post,
  CatalogoDaApi,
  Certificados,
  JornadaDoServidor,
  Loja,
  Mural,
  PaginaDoMentor,
  ExtratoDaLoja,
  PedidoDaLoja,
  Perfil,
  Ranking,
} from './tipos';

/**
 * O app só mostra o que já dá para assistir: os conteúdos "em breve", que o site anuncia, saem aqui, na leitura, junto com a
 * categoria e o mentor que só têm deles. Assim nenhuma fileira, busca ou página precisa conferir.
 */
function soOQueDaParaAssistir(c: CatalogoDaApi): CatalogoDaApi {
  const titulos = c.titulos.filter(disponivel);
  const categorias = new Set(titulos.map((t) => t.categoria));
  const mentores = new Set(titulos.flatMap((t) => t.mentores));
  return {
    ...c,
    titulos,
    categorias: c.categorias?.filter((x) => categorias.has(x.id)),
    mentores: c.mentores.filter((m) => mentores.has(m.nome)),
  };
}

/**
 * As leituras da API, com cache em memória (TanStack Query): o catálogo vale 5 minutos e é lido de novo por trás
 * quando a pessoa volta ao app (o que acabou de ser publicado aparece sem recarregar).
 */
const CATALOGO = queryOptions({
  queryKey: ['catalogo'],
  queryFn: async () => {
    const lido = await api<CatalogoDaApi>('/api/portal/catalogo');
    registrarImagens(lido.imagens);
    return soOQueDaParaAssistir(lido);
  },
  staleTime: 5 * 60_000,
});

export function useCatalogo() {
  const consulta = useQuery(CATALOGO);
  const dados = consulta.data;
  const derivado = useMemo(() => {
    const titulos = dados?.titulos ?? [];
    const porId = new Map(titulos.map((t) => [t.id, t]));
    return {
      titulos,
      top10: new Set(temTop10(titulos) ? emAlta(titulos).map((t) => t.id) : []),
      categoriasDoMenu: (dados?.categorias ?? []).filter((c) => c.noMenu),
      titulo: (id: string | null | undefined): Titulo | null => (id ? (porId.get(id) ?? null) : null),
      titulosDe: (ids: string[]) => ids.map((id) => porId.get(id)).filter((t): t is Titulo => !!t),
    };
  }, [dados]);
  return { ...consulta, catalogo: dados, ...derivado };
}

const idsDosMentores = (c: CatalogoDaApi) => new Set(c.mentores.map((m) => m.id));

/** Os mentores que têm página no app, os do catálogo. O nome de outro (quem saiu, o de demonstração) aparece sem o link. */
export const useMentoresComPagina = () => useQuery({ ...CATALOGO, select: idsDosMentores }).data;

const muitosFechados = (c: CatalogoDaApi) => quaseTudoFechado(c.titulos);

/** Mais da metade do catálogo é do plano pago, e esta pessoa não o tem: os cartazes marcam o que é raro, o gratuito. */
export const useQuaseTudoFechado = () => useQuery({ ...CATALOGO, select: muitosFechados }).data ?? false;

/** O número do sino. Vem com os não lidos, e não só o número, para descontar os que o app não mostra. */
export const useContagemDeAvisos = () =>
  useQuery({
    queryKey: ['avisos', 'contagem'],
    queryFn: async () => contagemNoApp(await api<Avisos>('/api/portal/avisos?pagina=0&naoLidos=true')),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });

export const useAvisos = () =>
  useQuery({ queryKey: ['avisos', 'lista'], queryFn: () => api<Avisos>('/api/portal/avisos') });

/** A Loja, só com os itens que já abriram: o app não mostra o que ainda não dá para usar. */
export const useLoja = (ligada = true) =>
  useQuery({
    queryKey: ['loja'],
    queryFn: async () => {
      const lida = await api<Loja>('/api/portal/loja');
      return { ...lida, itens: lida.itens.filter((i) => i.bloqueio?.situacao !== 'em-breve') };
    },
    enabled: LOJA_NO_APP && ligada,
  });
export const usePedidos = () =>
  useQuery({ queryKey: ['loja', 'pedidos'], queryFn: () => api<PedidoDaLoja[]>('/api/portal/loja/pedidos') });
export const useExtrato = () =>
  useQuery({ queryKey: ['loja', 'extrato'], queryFn: () => api<ExtratoDaLoja>('/api/portal/loja/extrato') });

/** ligada: quem é só mentor não tem posição, e o servidor recusa o pedido. */
export const useRanking = (ligada = true) =>
  useQuery({ queryKey: ['ranking'], queryFn: () => api<Ranking>('/api/portal/ranking'), enabled: ligada });

const COMUNIDADE = '/api/portal/comunidade';

/** A entrada da comunidade: as regras, se você já aceitou, o seu perfil e o que você segue. */
export const useInicioDaComunidade = () =>
  useQuery({ queryKey: ['comunidade', 'inicio'], queryFn: () => api<InicioDaComunidade>(COMUNIDADE) });

/** O mural em páginas de 8 (o cursor da página volta como "antes"), com o filtro do alto. */
export const useMural = (filtro: FiltroDoMural, ligado = true) =>
  useInfiniteQuery({
    queryKey: ['comunidade', 'mural', filtro ?? 'tudo'],
    queryFn: ({ pageParam }) => api<Mural>(`${COMUNIDADE}/mural`, { busca: { filtro, antes: pageParam, limite: 8 } }),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.cursor,
    enabled: ligado,
  });

export const usePost = (id: string | undefined) =>
  useQuery({
    queryKey: ['comunidade', 'post', id],
    queryFn: () => api<Post>(`${COMUNIDADE}/posts/${encodeURIComponent(id!)}`),
    enabled: !!id,
  });

export const usePerfilDoLider = (codigo: string | undefined) =>
  useQuery({
    queryKey: ['comunidade', 'lider', codigo],
    queryFn: () => api<PerfilDoLider>(`${COMUNIDADE}/lideres/${encodeURIComponent(codigo!)}`),
    enabled: !!codigo,
  });

/** As dúvidas que o mentor respondeu e o que ele faz na comunidade (a capa, os conteúdos e a bio vêm do catálogo). */
export const usePaginaDoMentor = (id: string | null | undefined) =>
  useQuery({
    queryKey: ['comunidade', 'mentor', id],
    queryFn: () => api<PaginaDoMentor>(`${COMUNIDADE}/mentores/${encodeURIComponent(id!)}`),
    enabled: !!id,
  });

/** Quem você bloqueou na comunidade (Pessoas bloqueadas). */
export const useBloqueados = () =>
  useQuery({ queryKey: ['comunidade', 'bloqueios'], queryFn: () => api<Bloqueado[]>(`${COMUNIDADE}/bloqueios`) });

/** A busca da comunidade (líderes e conversas), a partir de 2 letras. */
export const useBuscaNaComunidade = (termo: string) =>
  useQuery({
    queryKey: ['comunidade', 'busca', termo],
    queryFn: () => api<BuscaNaComunidade>(`${COMUNIDADE}/busca`, { busca: { q: termo, limite: 10 } }),
    enabled: termo.trim().length >= 2,
    placeholderData: keepPreviousData,
  });

/** Os certificados. Antes de ler, manda o que o app ainda não salvou: quem acabou de concluir já vê o certificado. */
export const useCertificados = () =>
  useQuery({
    queryKey: ['certificados'],
    queryFn: async () => {
      await useEstado.getState().salvarAgora();
      return api<Certificados>('/api/portal/certificados');
    },
    staleTime: 15_000,
  });

export const usePerfil = () => useQuery({ queryKey: ['perfil'], queryFn: () => api<Perfil>('/api/portal/perfil') });

/** A Minha jornada (lê de novo ao voltar à aba: o que a pessoa assistiu entra na conta). */
export const useJornada = () =>
  useQuery({
    queryKey: ['jornada'],
    queryFn: async () => jornadaDoApp(await api<JornadaDoServidor>('/api/portal/jornada')),
    staleTime: 15_000,
  });
