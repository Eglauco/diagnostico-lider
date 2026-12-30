import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import type { Titulo } from '@/dominio/catalogo';
import {
  mesmoPlano,
  PLANOS_NO_APP,
  sinalDe,
  temMeuPlano,
  VENDE_NO_APP,
  type PlanoDaPessoa,
  type Sinal,
} from '@/dominio/planos';

import { api, ErroDaApi } from './cliente';
import { aContaAbreTudo, ligarCompras } from './compras';
import { useQuaseTudoFechado } from './consultas';
import { lojaDoAparelho, type Oferta } from './loja-do-aparelho';
import { useSessao } from './sessao';
import type { FeitoNoPlano, MeuPlano, PaginaDosPlanos } from './tipos';

const API = '/api/portal/planos';
/** O que o servidor diz da venda é o desta loja: o site pode vender e ela não, e o contrário. No app que não vende, é o do site. */
const PAGINA = lojaDoAparelho ? `${API}?loja=${lojaDoAparelho.codigo}` : API;
const CHAVE = ['planos'];

/** O plano de quem está no app (nulo: o app não fala de planos, ou ainda não há conteúdos do plano pago). */
export function usePlano(): PlanoDaPessoa | null {
  const { pessoa } = useSessao();
  return PLANOS_NO_APP ? (pessoa?.plano ?? null) : null;
}

/** O selo de um conteúdo para esta pessoa (nulo: nenhum). */
export function useSinal(t: Titulo): Sinal | null {
  const plano = usePlano();
  const muitos = useQuaseTudoFechado();
  return sinalDe(t, plano, muitos);
}

/** Quantas mudanças de plano estão sendo lidas agora: enquanto há uma, ninguém mais relê a sessão nem o catálogo. */
let mudando = 0;
export const oPlanoEstaMudando = (): boolean => mudando > 0;

/**
 * O plano mudou: a tela, os cadeados do catálogo e o que a sessão diz mudam juntos. A página também é lida de novo: as outras respostas do
 * servidor contam a venda do site, e ela precisa da desta loja.
 */
function useMudou() {
  const cliente = useQueryClient();
  const { atualizar } = useSessao();
  return async (meu: MeuPlano) => {
    mudando++;
    try {
      cliente.setQueryData<PaginaDosPlanos>(CHAVE, (p) => p && { ...p, meu });
      await Promise.allSettled([
        cliente.invalidateQueries({ queryKey: ['catalogo'] }),
        cliente.invalidateQueries({ queryKey: CHAVE }),
        atualizar(),
      ]);
    } finally {
      mudando--;
    }
  };
}

/**
 * As compras da loja do celular, ligadas para a conta que está aberta. Quem é da equipe ou mentor já assiste a tudo e não compra. Fica na
 * raiz: uma compra aprovada mais tarde chega em qualquer tela.
 */
export function useComprasDaConta(): void {
  const { pessoa } = useSessao();
  const plano = usePlano();
  const mudou = useMudou();
  const conta = temMeuPlano(plano) ? pessoa?.email : null;
  const completo = !!plano?.completo;
  const avisar = useRef(mudou);
  useEffect(() => {
    avisar.current = mudou;
  });
  useEffect(() => {
    if (conta)
      return ligarCompras(completo, {
        mudou: (meu) => avisar.current(meu),
        reler: () =>
          void lerAPagina()
            .then((p) => avisar.current(p.meu))
            .catch(() => undefined),
      });
    // completo: só o de quando liga; as mudanças vão pelo efeito de baixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conta]);
  useEffect(() => aContaAbreTudo(completo), [completo]);
}

/** Dá para assinar por aqui? A venda desta loja, com o preço dela. */
export interface Venda {
  /**
   * lendo: ainda não se sabe; vendendo: há oferta; no-site: este app não vende, e a assinatura é feita no site; sem-venda: não abriu (dá
   * para pedir para ser avisado); sem-loja: ela não respondeu ou não trouxe o preço; tem: esta conta já abre tudo ou já tem uma assinatura.
   */
  estado: 'lendo' | 'vendendo' | 'no-site' | 'sem-venda' | 'sem-loja' | 'tem';
  /** A primeira é a mensal. */
  ofertas: Oferta[];
  querSaber: boolean;
  deNovo: () => void;
}

export function useVenda(): Venda {
  const pagina = useMeuPlano();
  const p = pagina.data;
  const precos = VENDE_NO_APP && p?.situacao === 'VENDENDO' && p.meu.podeAssinar ? p.precos : [];
  const loja = useQuery({
    queryKey: ['ofertas-da-loja', precos.map((x) => `${x.id}:${x.produto}`)],
    queryFn: () => lojaDoAparelho!.ofertas(precos),
    enabled: !!lojaDoAparelho && precos.length > 0,
    staleTime: 10 * 60_000,
    retry: 1,
  });
  const ofertas = loja.data ?? [];
  function estado(): Venda['estado'] {
    if (!p) return pagina.isError ? 'sem-loja' : 'lendo';
    if (p.situacao !== 'VENDENDO' || !p.meu.podeAssinar)
      return p.situacao === 'VENDENDO' || p.meu.completo ? 'tem' : 'sem-venda';
    if (!VENDE_NO_APP) return 'no-site';
    if (ofertas.length) return 'vendendo';
    return loja.isPending && precos.length && lojaDoAparelho ? 'lendo' : 'sem-loja';
  }
  return {
    estado: estado(),
    ofertas,
    querSaber: !!p?.querSaber,
    deNovo: () => void (p ? loja.refetch() : pagina.refetch()),
  };
}

/**
 * No app que não vende, a pessoa diz que já assinou no site: o plano é lido de novo e, se o pagamento ainda não chegou aqui, o servidor
 * pergunta por ele na hora. Devolve se está tudo aberto.
 */
export function useConferirNoSite(): () => Promise<boolean> {
  const mudou = useMudou();
  return async () => {
    let { meu } = await lerAPagina();
    const a = meu.assinatura;
    if (!meu.completo && a?.estado === 'PENDENTE')
      ({ meu } = await api<{ meu: MeuPlano }>(`${API}/assinaturas/${a.codigo}/conferir`, { metodo: 'POST' }));
    await mudou(meu);
    return meu.completo;
  };
}

/** Pede (ou deixa de pedir) o aviso de quando der para assinar. */
export function useQuerSaber() {
  const cliente = useQueryClient();
  return async (ligado: boolean, conteudo: string | null) => {
    await api(`${API}/interesse`, { metodo: 'PUT', corpo: { ligado, conteudo } });
    cliente.setQueryData<PaginaDosPlanos>(CHAVE, (p) => p && { ...p, querSaber: ligado });
  };
}

const lerAPagina = () => api<PaginaDosPlanos>(PAGINA);

/**
 * A página do plano: o que se vende nesta loja e a assinatura desta conta. aoAbrir: a tela que nasce agora lê de novo, por mais nova que seja
 * a leitura guardada. A pessoa pode ter acabado de assinar no site, e a tela lhe venderia o que ela já tem.
 */
export const useMeuPlano = ({ aoAbrir = false } = {}) =>
  useQuery({ queryKey: CHAVE, queryFn: lerAPagina, enabled: PLANOS_NO_APP, refetchOnMount: aoAbrir ? 'always' : true });

/**
 * A página do plano e a sessão contam a mesma história? Se não, ele mudou por outro lado (o site, um pagamento, a equipe): a sessão e os
 * cadeados são lidos de novo, uma vez para cada leitura. Fica na raiz, num lugar só: feita por cada peça que lê o plano, a mesma pergunta
 * se repetia sem parar.
 */
export function useConferirOPlano(): void {
  const cliente = useQueryClient();
  const { atualizar } = useSessao();
  const plano = usePlano();
  const meu = useQuery({ queryKey: CHAVE, queryFn: lerAPagina, enabled: false }).data?.meu;
  const conferido = useRef<MeuPlano | undefined>(undefined);
  useEffect(() => {
    if (!meu || conferido.current === meu) return;
    conferido.current = meu;
    if (oPlanoEstaMudando() || mesmoPlano(meu, plano)) return;
    void Promise.allSettled([cliente.invalidateQueries({ queryKey: ['catalogo'] }), atualizar()]);
  }, [meu, plano, cliente, atualizar]);
}

/** O que dá para fazer com a assinatura daqui: cancelar, desistir nos 7 dias e voltar a renovar. Assinar é em compras.ts. */
export function useAcoesDoPlano() {
  const mudou = useMudou();
  const pedir = async (acao: string, corpo?: unknown) => {
    const feito = await api<FeitoNoPlano>(`${API}/assinatura/${acao}`, { metodo: 'POST', corpo });
    await mudou(feito.meu);
    return feito.protocolo;
  };
  return {
    cancelar: (motivo: string | null) => pedir('cancelar', { motivo }),
    desistir: () => pedir('desistir'),
    voltar: async () => mudou(await api<MeuPlano>(`${API}/assinatura/voltar`, { metodo: 'POST' })),
  };
}

/** A equipe vê no painel o que dá mais vontade de assistir. */
export function procurado(conteudo: string): void {
  void api(`${API}/procurado`, { metodo: 'POST', corpo: { conteudo } }).catch(() => undefined);
}

/**
 * A permissão para tocar uma aula de um conteúdo do plano pago: vale por minutos, e a página do player a troca pelo vídeo
 * (frontend/src/player-do-app/pagina.ts).
 */
export async function pedirBilhete(conteudo: string, aula: string): Promise<string> {
  const { bilhete } = await api<{ bilhete: string }>('/api/portal/player', {
    metodo: 'POST',
    corpo: { conteudo, aula },
  });
  return bilhete;
}

/** O servidor recusou porque isto é só de quem tem o plano. */
export const foraDoPlano = (e: unknown): boolean => e instanceof ErroDaApi && e.codigo === 'fora-do-plano';
