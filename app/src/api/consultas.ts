import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { disponivel, emAlta, type Titulo } from '@/dominio/catalogo';
import type { FiltroDoMural } from '@/dominio/comunidade';
import { useEstado } from '@/dominio/estado';
import { registrarImagens } from '@/dominio/imagens';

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
  ContagemDeAvisos,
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
 * As leituras da API, com cache em memória (TanStack Query): o catálogo vale 5 minutos e é lido de novo por trás
 * quando a pessoa volta ao app (o que acabou de ser publicado aparece sem recarregar).
 */
export function useCatalogo() {
  const consulta = useQuery({
    queryKey: ['catalogo'],
    queryFn: async () => {
      const lido = await api<CatalogoDaApi>('/api/portal/catalogo');
      registrarImagens(lido.imagens);
      return lido;
    },
    staleTime: 5 * 60_000,
  });
  const dados = consulta.data;
  const derivado = useMemo(() => {
    const titulos = dados?.titulos ?? [];
    const porId = new Map(titulos.map((t) => [t.id, t]));
    const usadas = new Set(titulos.map((t) => t.categoria));
    const categorias = dados?.categorias ?? [];
    return {
      titulos,
      disponiveis: titulos.filter(disponivel),
      emBreve: titulos.filter((t) => !disponivel(t)),
      top10: new Set(emAlta(titulos).map((t) => t.id)),
      categoriasDoMenu: categorias.filter((c) => c.noMenu && usadas.has(c.id)),
      titulo: (id: string | null | undefined): Titulo | null => (id ? (porId.get(id) ?? null) : null),
      titulosDe: (ids: string[]) => ids.map((id) => porId.get(id)).filter((t): t is Titulo => !!t),
    };
  }, [dados]);
  return { ...consulta, catalogo: dados, ...derivado };
}

export const useContagemDeAvisos = () =>
  useQuery({
    queryKey: ['avisos', 'contagem'],
    queryFn: () => api<ContagemDeAvisos>('/api/portal/avisos/contagem'),
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });

export const useAvisos = () =>
  useQuery({ queryKey: ['avisos', 'lista'], queryFn: () => api<Avisos>('/api/portal/avisos') });

export const useLoja = () => useQuery({ queryKey: ['loja'], queryFn: () => api<Loja>('/api/portal/loja') });
export const usePedidos = () =>
  useQuery({ queryKey: ['loja', 'pedidos'], queryFn: () => api<PedidoDaLoja[]>('/api/portal/loja/pedidos') });
export const useExtrato = () =>
  useQuery({ queryKey: ['loja', 'extrato'], queryFn: () => api<ExtratoDaLoja>('/api/portal/loja/extrato') });

export const useRanking = () => useQuery({ queryKey: ['ranking'], queryFn: () => api<Ranking>('/api/portal/ranking') });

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
  useQuery({ queryKey: ['jornada'], queryFn: () => api<JornadaDoServidor>('/api/portal/jornada'), staleTime: 15_000 });
