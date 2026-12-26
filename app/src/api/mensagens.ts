import { keepPreviousData, useQuery, type QueryClient } from '@tanstack/react-query';

import type { MotivoDaDenuncia } from '@/dominio/comunidade';
import {
  apagouAulaForaDaTela,
  comAntigas,
  comItem,
  comMensagens,
  comMudancas,
  costurar,
  encurtar,
  naoLida,
  pedeOCartaoDeHoje,
  type AjustesDasMensagens,
  type BuscaNasMensagens,
  type Combinado,
  type CombinadoDeHoje,
  type ComoFoiO,
  type ContadorDeMensagens,
  type Conversa,
  type Escrever,
  type Gravada,
  type InicioDasMensagens,
  type ItemDaLista,
  type Mensagem,
  type MudancasDaConversa,
  type PaginaDaConversa,
  type ParaQuem,
  type SituacaoComAlguem,
  type SituacaoDaConversa,
} from '@/dominio/mensagens';

import { useAoVivo } from './ao-vivo';
import { api as chamar, ErroDaApi, passageiro, type Opcoes } from './cliente';

/*
 * As mensagens entre líderes (/api/portal/mensagens). O que está em cache é a tela: a lista (Inicio), o número do ícone e
 * cada conversa aberta. Tudo o que grava devolve a mensagem e a linha da lista já prontas; o que chega pela linha aberta
 * (tempo-real.ts) entra pelos mesmos caminhos. Cada conversa tem uma versão: quem percebe um salto pede só a diferença.
 */

const MENSAGENS = '/api/portal/mensagens';
const enc = encodeURIComponent;

const CHAVE = {
  inicio: ['mensagens', 'inicio'],
  contador: ['mensagens', 'contador'],
  ajustes: ['mensagens', 'ajustes'],
  conversa: (codigo: string) => ['mensagens', 'conversa', codigo],
  situacao: (codigo: string) => ['mensagens', 'situacao', codigo],
} as const;

/** O servidor não abre as mensagens para esta conta, ou para ninguém agora: tentar de novo não muda nada. */
export const semMensagens = (e: unknown) => e instanceof ErroDaApi && e.status === 403;

let doNumero: QueryClient | null = null;

/** Quem tem o número do ícone: é ele que diz se as mensagens estão no ar. */
export const vigiarSeSaemDoAr = (consultas: QueryClient | null) => {
  doNumero = consultas;
};

/** Toda chamada das mensagens passa por aqui: se elas saem do ar no meio do uso, o ícone e as entradas somem já. */
async function api<T>(...pedido: Parameters<typeof chamar>): Promise<T> {
  try {
    return await chamar<T>(...pedido);
  } catch (e) {
    if (semMensagens(e)) void doNumero?.invalidateQueries({ queryKey: CHAVE.contador });
    throw e;
  }
}

/** Falhou em silêncio: a próxima leitura traz o que faltou. */
const depois = () => undefined;

/** Quantas vezes um aviso (ou a resposta de algo que eu gravei) já mexeu na lista ou no número do ícone. */
let avisos = 0;

/**
 * Uma leitura que saiu antes de um aviso e chegou depois dele traria de volta o que ele já tinha mudado: lê de novo (no
 * máximo três vezes, para não ficar presa numa conversa animada).
 */
async function lerSemAtraso<T>(ler: () => Promise<T>): Promise<T> {
  for (let volta = 1; ; volta++) {
    const antes = avisos;
    const lido = await ler();
    if (avisos === antes || volta === 3) return lido;
  }
}

// ------------------------------------------------------------------ as leituras

export const useInicioDasMensagens = (naTela = true) => {
  const aoVivo = useAoVivo((e) => e.ligado);
  return useQuery({
    queryKey: CHAVE.inicio,
    queryFn: async ({ client }) => {
      const inicio = await lerSemAtraso(() => api<InicioDasMensagens>(MENSAGENS));
      const antes = client.getQueryData<AjustesDasMensagens>(CHAVE.ajustes);
      client.setQueryData(CHAVE.contador, inicio.contador);
      client.setQueryData(CHAVE.ajustes, inicio.ajustes);
      if (antes && mudouOQuePosso(antes, inicio.ajustes)) relerSituacao(client);
      return inicio;
    },
    staleTime: 30_000,
    refetchInterval: naTela && !aoVivo ? 30_000 : false,
  });
};

/** O número do ícone. ligada: falso para quem não usa as mensagens (a equipe do painel). */
export const useContadorDeMensagens = (ligada: boolean) => {
  const aoVivo = useAoVivo((e) => e.ligado);
  return useQuery({
    queryKey: CHAVE.contador,
    queryFn: () => lerSemAtraso(() => api<ContadorDeMensagens>(`${MENSAGENS}/contador`)),
    enabled: ligada,
    staleTime: 60_000,
    refetchInterval: aoVivo ? 5 * 60_000 : 60_000,
  });
};

export const useAjustesDasMensagens = (ligada = true) =>
  useQuery({
    queryKey: CHAVE.ajustes,
    queryFn: () => api<AjustesDasMensagens>(`${MENSAGENS}/ajustes`),
    enabled: ligada,
    staleTime: 60_000,
  });

export const useConversa = (codigo: string) =>
  useQuery({
    queryKey: CHAVE.conversa(codigo),
    queryFn: async ({ client }) => {
      const nova = await api<Conversa>(`${MENSAGENS}/${enc(codigo)}`);
      const antes = recomecar.delete(codigo) ? undefined : lerConversa(client, codigo);
      const c = costurar(antes, nova);
      // O passado que ficou é de uma versão de antes, ou chegou uma novidade enquanto esta leitura vinha: a diferença sai
      // logo depois.
      const sabemos = Math.max(vistas.get(codigo) ?? 0, antes?.versao ?? 0, nova.versao);
      setTimeout(() => {
        apagarAsDesistidas(client, codigo);
        if (sabemos > c.versao) pedirMudancas(client, codigo);
      }, 0);
      return c;
    },
    staleTime: 2 * 60_000,
    gcTime: 30 * 60_000,
  });

/** Como estou com esta pessoa (o botão do perfil dela). */
export const useSituacaoCom = (codigo: string | null | undefined, ligada = true) =>
  useQuery({
    queryKey: CHAVE.situacao(codigo ?? ''),
    queryFn: () => api<SituacaoComAlguem>(`${MENSAGENS}/${enc(codigo ?? '')}/situacao`),
    enabled: ligada && !!codigo,
    staleTime: 30_000,
  });

export const useParaQuem = (tema: string | null, busca: string, ligada = true) =>
  useQuery({
    queryKey: ['mensagens', 'pessoas', tema ?? '', busca],
    queryFn: ({ signal }) => api<ParaQuem>(`${MENSAGENS}/pessoas`, { busca: { tema, busca }, sinal: signal }),
    enabled: ligada,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

export const useBuscaNasMensagens = (q: string, codigo?: string) =>
  useQuery({
    queryKey: ['mensagens', 'busca', codigo ?? '', q],
    queryFn: ({ signal }) => api<BuscaNasMensagens>(`${MENSAGENS}/busca`, { busca: { q, codigo }, sinal: signal }),
    enabled: q.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });

/** A "pergunta para começar" que o mentor escreveu para o conteúdo: uma sugestão para os dois olhares. */
export const usePerguntaParaComecar = (conteudo: string | null | undefined) =>
  useQuery({
    queryKey: ['mensagens', 'pergunta', conteudo ?? ''],
    queryFn: () => api<{ pergunta: string | null }>(`${MENSAGENS}/pergunta`, { busca: { conteudo } }),
    enabled: !!conteudo,
    staleTime: 10 * 60_000,
  });

// ------------------------------------------------------------------ mexer no que está em cache

export const lerConversa = (consultas: QueryClient, codigo: string) =>
  consultas.getQueryData<Conversa>(CHAVE.conversa(codigo));

/** A linha desta conversa na lista, se a lista já foi lida. */
export const lerItem = (consultas: QueryClient, codigo: string) =>
  consultas.getQueryData<InicioDasMensagens>(CHAVE.inicio)?.conversas.find((i) => i.codigo === codigo);

/** A conversa guardada no aparelho está atrás do que a lista já sabe dela? */
export function estaAtras(consultas: QueryClient, codigo: string): boolean {
  const c = lerConversa(consultas, codigo);
  return !!c && Math.max(lerItem(consultas, codigo)?.versao ?? 0, vistas.get(codigo) ?? 0) > c.versao;
}

const mudarConversa = (consultas: QueryClient, codigo: string, mudar: (c: Conversa) => Conversa) =>
  consultas.setQueryData<Conversa>(CHAVE.conversa(codigo), (c) => (c ? mudar(c) : c));

const mudarInicio = (consultas: QueryClient, mudar: (i: InicioDasMensagens) => InicioDasMensagens) =>
  consultas.setQueryData<InicioDasMensagens>(CHAVE.inicio, (i) => (i ? mudar(i) : i));

const mudarItem = (consultas: QueryClient, codigo: string, parte: Partial<ItemDaLista>) =>
  mudarInicio(consultas, (i) => ({
    ...i,
    conversas: i.conversas.map((x) => (x.codigo === codigo ? { ...x, ...parte } : x)),
  }));

export function receberContador(consultas: QueryClient, contador: ContadorDeMensagens): void {
  avisos++;
  consultas.setQueryData(CHAVE.contador, contador);
  mudarInicio(consultas, (i) => ({ ...i, contador }));
}

/** A linha da conversa como ela ficou, com o número do ícone quando ele vem junto. Nula: a conversa saiu da lista. */
function receberItem(
  consultas: QueryClient,
  codigo: string,
  item: ItemDaLista | null,
  contador?: ContadorDeMensagens,
): void {
  avisos++;
  mudarInicio(consultas, (i) => {
    const daqui = i.conversas.find((x) => x.codigo === codigo);
    // A resposta de algo que gravei pode chegar depois do aviso de uma novidade: a linha mais nova fica.
    if (item && daqui && item.versao < daqui.versao) return i;
    return { ...i, conversas: item ? comItem(i.conversas, item) : i.conversas.filter((x) => x.codigo !== codigo) };
  });
  if (contador) receberContador(consultas, contador);
}

/** Um combinado para hoje, respondido, com outro dia, desfeito ou apagado: o cartão "É hoje" acompanha. */
function acertarHoje(consultas: QueryClient, codigo: string, m: Mensagem | null | undefined): void {
  if (!m) return;
  if (m.apagada) {
    const deste = (h: CombinadoDeHoje) => h.codigo === codigo && h.combinado.seq === m.seq;
    mudarInicio(consultas, (i) => (i.hoje.some(deste) ? { ...i, hoje: i.hoje.filter((h) => !deste(h)) } : i));
    return;
  }
  const c = m.combinado;
  if (!c) return;
  const quem = lerConversa(consultas, codigo) ?? lerItem(consultas, codigo);
  mudarInicio(consultas, (i) => {
    if (!pedeOCartaoDeHoje(c, Date.now())) return { ...i, hoje: i.hoje.filter((h) => h.combinado.id !== c.id) };
    if (i.hoje.some((h) => h.combinado.id === c.id))
      return { ...i, hoje: i.hoje.map((h) => (h.combinado.id === c.id ? { ...h, combinado: c } : h)) };
    if (!quem) return i;
    return { ...i, hoje: [...i.hoje, { codigo, pessoa: quem.pessoa, nome: quem.nome, combinado: c }] };
  });
}

export const relerInicio = (consultas: QueryClient) => consultas.invalidateQueries({ queryKey: CHAVE.inicio });

/** Liguei, desliguei ou a equipe começou ou encerrou uma pausa: o campo de cada conversa muda junto. */
const mudouOQuePosso = (antes: AjustesDasMensagens, agora: AjustesDasMensagens) =>
  antes.ligadas !== agora.ligadas ||
  antes.suspensaAte !== agora.suspensaAte ||
  antes.aceitouRegras !== agora.aceitouRegras;

/**
 * O servidor avisou que a lista mudou sem uma mensagem nova: limpei uma conversa noutro aparelho, liguei ou desliguei, ou
 * uma pausa da equipe começou ou acabou. A lista, os ajustes e a conversa na tela são lidos de novo.
 */
export function relerTudo(consultas: QueryClient): void {
  void relerInicio(consultas);
  void consultas.invalidateQueries({ queryKey: CHAVE.ajustes });
  void consultas.invalidateQueries({ queryKey: CHAVE.contador });
  relerSituacao(consultas);
}

/** Mudou o que eu posso fazer com esta pessoa (ou com todas): o botão do perfil e a conversa são lidos de novo. */
export function relerSituacao(consultas: QueryClient, codigo?: string): void {
  void consultas.invalidateQueries({ queryKey: codigo ? CHAVE.situacao(codigo) : ['mensagens', 'situacao'] });
  void consultas.invalidateQueries({ queryKey: codigo ? CHAVE.conversa(codigo) : ['mensagens', 'conversa'] });
  void consultas.invalidateQueries({ queryKey: ['mensagens', 'pessoas'] });
}

// ------------------------------------------------------------------ a versão de cada conversa

/** A maior versão de que o aparelho ouviu falar, mesmo sem a conversa em cache. */
const vistas = new Map<string, number>();
const buscando = new Map<string, Promise<void>>();
const maisUma = new Set<string>();
/** A próxima leitura destas conversas não aproveita o passado que está no aparelho. */
const recomecar = new Set<string>();
/** As mensagens que a pessoa deixou de mandar sem saber se já tinham chegado: a chave de cada uma e a conversa dela. */
const desistidas = new Map<string, string>();

/** Desistiu de uma que pode ter chegado: confere agora e, se ela aparecer mais tarde, apaga na hora. */
export function desistirDe(consultas: QueryClient, codigo: string, chave: string): void {
  desistidas.set(chave, codigo);
  void buscarMudancas(consultas, codigo).catch(depois);
}

function apagarAsDesistidas(consultas: QueryClient, codigo: string): void {
  if (!desistidas.size) return;
  for (const m of lerConversa(consultas, codigo)?.mensagens ?? []) {
    if (!m.minha || !desistidas.delete(m.chave) || m.apagada) continue;
    apagarMensagem(consultas, codigo, m.seq).catch((e: unknown) => {
      if (passageiro(e)) desistidas.set(m.chave, codigo);
    });
  }
}

/** A diferença desde a versão que está na tela. Uma por vez em cada conversa: quem pede no meio ganha outra no fim. */
export function buscarMudancas(consultas: QueryClient, codigo: string): Promise<void> {
  const atual = buscando.get(codigo);
  if (atual) {
    maisUma.add(codigo);
    return atual;
  }
  const tarefa = (async () => {
    do {
      maisUma.delete(codigo);
      const c = lerConversa(consultas, codigo);
      if (!c) return;
      const m = await api<MudancasDaConversa>(`${MENSAGENS}/${enc(codigo)}/mudancas`, {
        busca: { desde: c.versao },
      }).catch((e: unknown) => {
        // A conversa saiu do servidor (a conta foi excluída, por exemplo): lida por inteiro, ela diz o que sobrou.
        if (e instanceof ErroDaApi && e.status === 404) return null;
        throw e;
      });
      // A internet está de pé: o que li e o servidor ainda não sabia vai agora.
      if (m) levarLeitura(consultas, codigo);
      else vistas.delete(codigo);
      // Sem a linha aberta, é por aqui que a lista (ao lado, no tablet) e o número do ícone também ficam sabendo.
      if (m?.versao !== c.versao) {
        void relerInicio(consultas);
        void consultas.invalidateQueries({ queryKey: CHAVE.contador });
      }
      // Quando a pessoa para (ou volta) de receber, a ficha dela muda junto: o que os dois têm em comum, os temas, o perfil.
      // A ficha também muda com uma aula apagada que não está na tela: não dá para saber daqui qual era.
      const lerDeNovo =
        !m ||
        m.recarregar ||
        m.situacao !== c.situacao ||
        m.recebe !== c.recebe ||
        m.mensagens.some((x) => apagouAulaForaDaTela(c, x));
      if (m && !m.recarregar) {
        mudarConversa(consultas, codigo, (x) => comMudancas(x, m));
        m.mensagens.forEach((x) => acertarHoje(consultas, codigo, x));
        apagarAsDesistidas(consultas, codigo);
      }
      if (lerDeNovo) {
        // Mudou coisa demais (ou a conversa foi limpa em outro aparelho): o passado que estava aqui não serve mais.
        if (m?.recarregar) recomecar.add(codigo);
        void consultas.invalidateQueries({ queryKey: CHAVE.situacao(codigo) });
        await consultas.invalidateQueries({ queryKey: CHAVE.conversa(codigo) });
      }
    } while (maisUma.has(codigo));
  })().finally(() => {
    buscando.delete(codigo);
    maisUma.delete(codigo);
  });
  buscando.set(codigo, tarefa);
  return tarefa;
}

/** Com a linha aberta ninguém mais pergunta: se a internet falhou bem nesta vez, a conversa na tela tenta de novo. */
const TENTAR_DE_NOVO_EM = 5_000;

function pedirMudancas(consultas: QueryClient, codigo: string): void {
  buscarMudancas(consultas, codigo).catch((e: unknown) => {
    if (!passageiro(e) || !useAoVivo.getState().ligado) return;
    setTimeout(() => {
      const naTela = consultas
        .getQueryCache()
        .find({ queryKey: CHAVE.conversa(codigo) })
        ?.isActive();
      if (naTela && estaAtras(consultas, codigo)) pedirMudancas(consultas, codigo);
    }, TENTAR_DE_NOVO_EM);
  });
}

/** O aviso "mudou" da linha aberta: a versão seguinte entra direto; um salto pede a diferença. */
export function receberMudou(
  consultas: QueryClient,
  codigo: string,
  versao: number,
  situacao: SituacaoDaConversa,
  mensagem: Mensagem | null,
  item: ItemDaLista | null,
  contador: ContadorDeMensagens,
): void {
  vistas.set(codigo, Math.max(versao, vistas.get(codigo) ?? 0));
  receberItem(consultas, codigo, item, contador);
  acertarHoje(consultas, codigo, mensagem);
  const c = lerConversa(consultas, codigo);
  if (c?.situacao !== situacao) void consultas.invalidateQueries({ queryKey: CHAVE.situacao(codigo) });
  if (!c || versao <= c.versao) return;
  // Se algo impedia de escrever e chegou uma novidade, o impedimento pode ter acabado: a diferença diz como ficou.
  const direto = versao === c.versao + 1 && situacao === c.situacao && c.recebe && !c.impedimento && !!mensagem;
  if (direto && !apagouAulaForaDaTela(c, mensagem)) {
    mudarConversa(consultas, codigo, (x) => ({ ...comMensagens(x, [mensagem]), versao }));
    apagarAsDesistidas(consultas, codigo);
  } else pedirMudancas(consultas, codigo);
}

/** A resposta de algo que eu gravei. Pode chegar depois do aviso da linha aberta: o mais novo ganha. */
export function receberGravada(consultas: QueryClient, codigo: string, g: Gravada): void {
  vistas.set(codigo, Math.max(g.versao, vistas.get(codigo) ?? 0));
  receberItem(consultas, codigo, g.item);
  acertarHoje(consultas, codigo, g.mensagem);
  const c = lerConversa(consultas, codigo);
  if (!c) return;
  const passou = g.versao < c.versao && c.mensagens.some((m) => m.seq === g.mensagem.seq);
  if (!passou)
    mudarConversa(consultas, codigo, (x) => ({
      ...comMensagens(x, [g.mensagem]),
      versao: g.versao === x.versao + 1 ? g.versao : x.versao,
    }));
  if (g.situacao !== c.situacao) relerSituacao(consultas, codigo);
  else if (g.versao > c.versao + 1) pedirMudancas(consultas, codigo);
  apagarAsDesistidas(consultas, codigo);
}

/** Leram: eu em outro aparelho, ou a outra pessoa (só chega quando os dois mostram a leitura). */
export function receberLida(
  consultas: QueryClient,
  codigo: string,
  ate: number,
  de: 'eu' | 'outra',
  item?: ItemDaLista | null,
  contador?: ContadorDeMensagens,
): void {
  if (item !== undefined) receberItem(consultas, codigo, item, contador);
  else if (contador) receberContador(consultas, contador);
  mudarConversa(consultas, codigo, (c) =>
    de === 'eu'
      ? { ...c, lidaAte: Math.max(c.lidaAte, ate) }
      : { ...c, lidaPelaOutra: Math.max(c.lidaPelaOutra ?? 0, ate) },
  );
}

/** A linha voltou (ou o app): a lista e as conversas abertas pedem o que perderam, e o que li e não foi contado vai. */
export function porEmDia(consultas: QueryClient): void {
  void relerInicio(consultas);
  void consultas.invalidateQueries({ queryKey: CHAVE.contador });
  const abertas = consultas.getQueryCache().findAll({ queryKey: ['mensagens', 'conversa'], type: 'active' });
  for (const codigo of new Set([...abertas.map((q) => String(q.queryKey[2])), ...desistidas.values()]))
    pedirMudancas(consultas, codigo);
  for (const codigo of [...porLevar.keys()]) levarLeitura(consultas, codigo);
}

// ------------------------------------------------------------------ dentro de uma conversa

const puxando = new Map<string, Promise<void>>();

/** Puxa o passado: a página de antes ou, com desde, tudo até aquela mensagem. */
export function puxarAntigas(consultas: QueryClient, codigo: string, desde?: number): Promise<void> {
  const chave = `${codigo}|${desde ?? ''}`;
  const atual = puxando.get(chave);
  if (atual) return atual;
  const primeira = lerConversa(consultas, codigo)?.mensagens[0]?.seq;
  if (primeira === undefined || (desde !== undefined && desde >= primeira)) return Promise.resolve();
  const tarefa = api<PaginaDaConversa>(`${MENSAGENS}/${enc(codigo)}/mensagens`, { busca: { antesDe: primeira, desde } })
    .then(
      (pagina) =>
        void mudarConversa(consultas, codigo, (c) =>
          // Enquanto a página vinha, a pessoa saiu (e só o fim da conversa ficou) ou a conversa recomeçou: ela não encosta mais.
          c.mensagens[0]?.seq === primeira ? comAntigas(c, pagina) : c,
        ),
    )
    .finally(() => puxando.delete(chave));
  puxando.set(chave, tarefa);
  return tarefa;
}

/** Quantas vêm junto, antes da mensagem procurada: ela aparece no meio da conversa, e não no começo do que chegou. */
const COM_AS_DE_ANTES = 25;

/** Puxa o passado até esta mensagem (o servidor manda no máximo mil por vez). */
export async function puxarAte(consultas: QueryClient, codigo: string, seq: number): Promise<void> {
  const desde = Math.max(1, seq - COM_AS_DE_ANTES);
  for (let antes = Infinity; ;) {
    const c = lerConversa(consultas, codigo);
    const primeira = c?.mensagens[0]?.seq;
    if (!c?.temAntes || primeira === undefined || primeira <= seq || primeira >= antes) return;
    antes = primeira;
    await puxarAntigas(consultas, codigo, desde);
  }
}

/** "Ver" numa mensagem que pode ofender: o texto aparece, só neste aparelho. */
export const mostrarCoberta = (consultas: QueryClient, codigo: string, seq: number) =>
  void mudarConversa(consultas, codigo, (c) => ({
    ...c,
    mensagens: c.mensagens.map((m) => (m.seq === seq ? { ...m, vista: true } : m)),
  }));

/** Fechou a conversa: o aparelho guarda só o fim dela. */
export const fecharConversa = (consultas: QueryClient, codigo: string) =>
  void mudarConversa(consultas, codigo, encurtar);

/** Até onde o servidor sabe (ou está sabendo agora) que li cada conversa. */
const marcadas = new Map<string, number>();
/** Até onde li e o servidor ainda não sabe: a internet caiu no meio. */
const porLevar = new Map<string, number>();
const LEVAR_DE_NOVO_EM = 10_000;

/** A linha da lista sem o número: li até a última. */
function semNovas(consultas: QueryClient, codigo: string, ate: number): void {
  const i = lerItem(consultas, codigo);
  if (i && (naoLida(i) || i.novidade) && (i.ultima?.seq ?? 0) <= ate)
    mudarItem(consultas, codigo, { naoLidas: 0, marcadaNaoLida: false, novidade: null });
}

async function contarQueLi(consultas: QueryClient, codigo: string, ate: number): Promise<void> {
  marcadas.set(codigo, ate);
  semNovas(consultas, codigo, ate);
  try {
    const contador = await api<ContadorDeMensagens>(`${MENSAGENS}/${enc(codigo)}/leitura`, {
      metodo: 'PUT',
      corpo: { ate },
    });
    if ((porLevar.get(codigo) ?? 0) <= ate) porLevar.delete(codigo);
    receberContador(consultas, contador);
    // De novo: a lista pode ter sido lida no meio do caminho, ainda com o número de antes.
    if (marcadas.get(codigo) === ate) semNovas(consultas, codigo, ate);
  } catch (e) {
    if (marcadas.get(codigo) === ate) marcadas.delete(codigo);
    if (passageiro(e) || (e instanceof ErroDaApi && e.status === 429))
      porLevar.set(codigo, Math.max(ate, porLevar.get(codigo) ?? 0));
    else porLevar.delete(codigo);
    throw e;
  }
}

/** Conta de novo o que o servidor não ficou sabendo. */
function levarLeitura(consultas: QueryClient, codigo: string): void {
  const ate = porLevar.get(codigo);
  if (ate !== undefined && (marcadas.get(codigo) ?? 0) < ate) void contarQueLi(consultas, codigo, ate).catch(depois);
}

/**
 * Li até aqui: a lista e o ícone mudam na hora. Uma novidade sem mensagem (aceitou o pedido, as duas respostas abriram)
 * também sai da lista, e o servidor fica sabendo. Se a internet falhar, ele fica sabendo quando ela voltar.
 */
export async function marcarLeitura(consultas: QueryClient, codigo: string, ate: number): Promise<void> {
  const item = lerItem(consultas, codigo);
  if ((marcadas.get(codigo) ?? 0) >= ate && !item?.marcadaNaoLida && !item?.novidade) return;
  mudarConversa(consultas, codigo, (c) => ({ ...c, lidaAte: Math.max(c.lidaAte, ate) }));
  try {
    await contarQueLi(consultas, codigo, ate);
  } catch (e) {
    setTimeout(() => levarLeitura(consultas, codigo), LEVAR_DE_NOVO_EM);
    throw e;
  }
}

/** Uma mudança de cada vez em cada conversa: a última escolha é a que fica. */
const filas = new Map<string, Promise<unknown>>();

function naFila<T>(codigo: string, tarefa: () => Promise<T>): Promise<T> {
  const minha = (filas.get(codigo) ?? Promise.resolve()).then(tarefa, tarefa);
  filas.set(
    codigo,
    minha.catch(() => undefined),
  );
  return minha;
}

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Muda a mensagem na hora e, se o servidor recusar, desfaz só o que ainda está como ficou (o que chegou no meio fica). */
async function mudarMensagem(
  consultas: QueryClient,
  codigo: string,
  seq: number,
  parte: Partial<Mensagem>,
  gravar: () => Promise<Gravada>,
): Promise<void> {
  const antes = lerConversa(consultas, codigo)?.mensagens.find((m) => m.seq === seq);
  const trocar = (mudar: (m: Mensagem) => Mensagem) =>
    mudarConversa(consultas, codigo, (c) => ({
      ...c,
      mensagens: c.mensagens.map((m) => (m.seq === seq ? mudar(m) : m)),
    }));
  trocar((m) => ({ ...m, ...parte }));
  try {
    receberGravada(consultas, codigo, await naFila(codigo, gravar));
  } catch (e) {
    if (antes)
      trocar((m) => {
        const campos = (Object.keys(parte) as (keyof Mensagem)[]).filter((k) => igual(m[k], parte[k]));
        return { ...m, ...Object.fromEntries(campos.map((k) => [k, antes[k]])) };
      });
    throw e;
  }
}

const daMensagem = (codigo: string, seq: number) => `${MENSAGENS}/${enc(codigo)}/mensagens/${seq}`;

export const editarMensagem = (consultas: QueryClient, codigo: string, seq: number, texto: string) =>
  mudarMensagem(consultas, codigo, seq, { texto, editada: true }, () =>
    api<Gravada>(daMensagem(codigo, seq), { metodo: 'PUT', corpo: { texto } }),
  );

export const apagarMensagem = (consultas: QueryClient, codigo: string, seq: number) =>
  mudarMensagem(consultas, codigo, seq, { apagada: true, reacoes: [] }, () =>
    api<Gravada>(daMensagem(codigo, seq), { metodo: 'DELETE' }),
  );

/** Uma reação por pessoa: escolher a mesma tira. */
export function reagirAMensagem(consultas: QueryClient, codigo: string, m: Mensagem, reacao: string): Promise<void> {
  const minha = m.reacoes.find((r) => r.minha)?.reacao;
  const nova = minha === reacao ? null : reacao;
  const reacoes = [...m.reacoes.filter((r) => !r.minha), ...(nova ? [{ reacao: nova, minha: true }] : [])];
  return mudarMensagem(consultas, codigo, m.seq, { reacoes }, () =>
    api<Gravada>(`${daMensagem(codigo, m.seq)}/reacao`, { metodo: 'PUT', corpo: { reacao: nova } }),
  );
}

// ------------------------------------------------------------------ mandar

/** Grava uma mensagem. A chave é a do aparelho: mandar de novo devolve a mesma, sem repetir. */
export const gravarMensagem = (codigo: string, corpo: Escrever, opcoes?: Pick<Opcoes, 'sinal' | 'limite'>) =>
  api<Gravada>(`${MENSAGENS}/${enc(codigo)}/mensagens`, { metodo: 'POST', corpo, ...opcoes });

/** Manda e espera a resposta (o pedido, o combinado, os dois olhares): o erro fica no formulário. */
export async function mandarJa(consultas: QueryClient, codigo: string, corpo: Escrever): Promise<void> {
  receberGravada(consultas, codigo, await gravarMensagem(codigo, corpo));
}

// ------------------------------------------------------------------ o pedido

export async function aceitarPedido(consultas: QueryClient, codigo: string): Promise<void> {
  const c = await api<Conversa>(`${MENSAGENS}/${enc(codigo)}/aceitar`, { metodo: 'POST' });
  consultas.setQueryData(CHAVE.conversa(codigo), c);
  mudarItem(consultas, codigo, { situacao: c.situacao, naoLidas: 0, marcadaNaoLida: false });
  void consultas.invalidateQueries({ queryKey: CHAVE.situacao(codigo) });
  void relerInicio(consultas);
}

/** Recusou: some da lista, e quem pediu não fica sabendo. */
export async function recusarPedido(consultas: QueryClient, codigo: string): Promise<void> {
  await api(`${MENSAGENS}/${enc(codigo)}/recusar`, { metodo: 'POST' });
  tirarDaLista(consultas, codigo);
}

function tirarDaLista(consultas: QueryClient, codigo: string): void {
  mudarInicio(consultas, (i) => ({ ...i, conversas: i.conversas.filter((x) => x.codigo !== codigo) }));
  consultas.removeQueries({ queryKey: CHAVE.conversa(codigo), type: 'inactive' });
  relerSituacao(consultas, codigo);
  void relerInicio(consultas);
}

// ------------------------------------------------------------------ as opções de cada conversa

export interface OpcoesDaConversa {
  silenciada?: boolean;
  fixada?: boolean;
  arquivada?: boolean;
  naoLida?: boolean;
}

/** De um objeto, só os campos que a mudança tem. */
const so = <T extends object>(de: T, mudanca: Partial<T>) =>
  Object.fromEntries(Object.keys(mudanca).map((k) => [k, de[k as keyof T]])) as Partial<T>;

export async function mudarOpcoes(consultas: QueryClient, codigo: string, opcoes: OpcoesDaConversa): Promise<void> {
  const { naoLida: naoLidaAgora, ...resto } = opcoes;
  const antes = lerItem(consultas, codigo);
  const conversa = lerConversa(consultas, codigo);
  if (naoLidaAgora) {
    marcadas.delete(codigo);
    porLevar.delete(codigo);
  }
  mudarItem(consultas, codigo, { ...resto, ...(naoLidaAgora === undefined ? {} : { marcadaNaoLida: naoLidaAgora }) });
  mudarConversa(consultas, codigo, (c) => ({ ...c, ...resto }));
  try {
    const item = await naFila(codigo, () =>
      api<ItemDaLista | null>(`${MENSAGENS}/${enc(codigo)}/opcoes`, { metodo: 'PUT', corpo: opcoes }),
    );
    receberItem(consultas, codigo, item);
    void consultas.invalidateQueries({ queryKey: CHAVE.contador });
  } catch (e) {
    // Volta só o que esta mudança mexeu: a mensagem que chegou no meio continua na lista.
    if (antes)
      mudarItem(consultas, codigo, {
        ...so(antes, resto),
        ...(naoLidaAgora === undefined ? {} : { marcadaNaoLida: antes.marcadaNaoLida }),
      });
    if (conversa) mudarConversa(consultas, codigo, (c) => ({ ...c, ...so(conversa, resto) }));
    throw e;
  }
}

/** Limpar a conversa: some só para mim. */
export async function limparConversa(consultas: QueryClient, codigo: string): Promise<void> {
  await api(`${MENSAGENS}/${enc(codigo)}`, { metodo: 'DELETE' });
  mudarConversa(consultas, codigo, (c) => ({ ...c, mensagens: [], temAntes: false, combinados: [], aulas: [] }));
  tirarDaLista(consultas, codigo);
}

/** O que ficou no campo, para continuar em outro aparelho (só onde já há conversa). */
export async function guardarRascunhoNoServidor(consultas: QueryClient, codigo: string, texto: string): Promise<void> {
  await api(`${MENSAGENS}/${enc(codigo)}/rascunho`, { metodo: 'PUT', corpo: { texto } });
  const rascunho = texto.trim() ? texto : null;
  mudarConversa(consultas, codigo, (c) => ({ ...c, rascunho }));
  mudarItem(consultas, codigo, { rascunho });
}

/** A mensagem saiu: o servidor já limpou o rascunho dela. */
export function esquecerRascunho(consultas: QueryClient, codigo: string): void {
  mudarConversa(consultas, codigo, (c) => (c.rascunho === null ? c : { ...c, rascunho: null }));
  if (lerItem(consultas, codigo)?.rascunho) mudarItem(consultas, codigo, { rascunho: null });
}

export interface DenunciaDeMensagens {
  motivo: MotivoDaDenuncia;
  nota: string | null;
  mensagens: number[];
  bloquear: boolean;
}

export async function denunciarMensagens(
  consultas: QueryClient,
  codigo: string,
  denuncia: DenunciaDeMensagens,
): Promise<void> {
  await api(`${MENSAGENS}/${enc(codigo)}/denuncias`, { metodo: 'POST', corpo: denuncia });
  if (!denuncia.bloquear) return;
  // Bloqueou junto: some da comunidade e das mensagens.
  void consultas.invalidateQueries({ queryKey: ['comunidade'] });
  void consultas.invalidateQueries({ queryKey: ['mensagens'] });
}

// ------------------------------------------------------------------ o combinado e os dois olhares

/** Troca o combinado em todas as mensagens dele que estão na tela e no cartão "É hoje". */
function trocarCombinado(consultas: QueryClient, codigo: string, novo: Combinado): void {
  const trocar = (c: Combinado | null) => (c?.id === novo.id ? novo : c);
  mudarConversa(consultas, codigo, (c) => ({
    ...c,
    mensagens: c.mensagens.map((m) => (m.combinado?.id === novo.id ? { ...m, combinado: novo } : m)),
    combinados: c.combinados.map((x) => trocar(x) ?? x),
  }));
}

/** "Estou junto" num combinado do colega (tocar de novo tira). */
export async function ficarJunto(
  consultas: QueryClient,
  codigo: string,
  combinado: Combinado,
  junto: boolean,
): Promise<void> {
  trocarCombinado(consultas, codigo, { ...combinado, junto });
  try {
    receberGravada(
      consultas,
      codigo,
      await naFila(codigo, () =>
        api<Gravada>(`${MENSAGENS}/combinados/${enc(combinado.id)}/junto`, { metodo: 'PUT', corpo: { junto } }),
      ),
    );
  } catch (e) {
    trocarCombinado(consultas, codigo, combinado);
    throw e;
  }
}

export interface RespostaDoCombinado {
  chave: string;
  como: ComoFoiO;
  aconteceu?: string;
  diferente?: string;
  dia?: string;
  fuso?: string;
}

/** "Como foi?": a resposta vira uma mensagem da conversa. */
export async function contarComoFoi(
  consultas: QueryClient,
  codigo: string,
  combinado: string,
  resposta: RespostaDoCombinado,
): Promise<void> {
  const g = await api<Gravada>(`${MENSAGENS}/combinados/${enc(combinado)}/resposta`, {
    metodo: 'POST',
    corpo: resposta,
  });
  receberGravada(consultas, codigo, g);
  void relerInicio(consultas);
}

/** A minha resposta nos dois olhares: se a outra já respondeu, as duas abrem juntas. */
export async function responderOlhares(
  consultas: QueryClient,
  codigo: string,
  olhares: string,
  texto: string,
): Promise<void> {
  const g = await api<Gravada>(`${MENSAGENS}/olhares/${enc(olhares)}/resposta`, { metodo: 'POST', corpo: { texto } });
  receberGravada(consultas, codigo, g);
}

// ------------------------------------------------------------------ os ajustes

export type MudancaNosAjustes = Partial<
  Pick<AjustesDasMensagens, 'mostrarLeitura' | 'textoNoAviso' | 'porEmail'> & {
    ligadas: boolean;
    aceitoAsRegras: boolean;
  }
>;

function receberAjustes(consultas: QueryClient, ajustes: AjustesDasMensagens): void {
  consultas.setQueryData(CHAVE.ajustes, ajustes);
  mudarInicio(consultas, (i) => ({ ...i, ajustes }));
}

/** Muda um ajuste na hora e volta se o servidor recusar. Ligar, desligar ou aceitar as regras muda o que dá para fazer. */
export async function mudarAjustes(consultas: QueryClient, mudanca: MudancaNosAjustes): Promise<void> {
  const antes = consultas.getQueryData<AjustesDasMensagens>(CHAVE.ajustes);
  const { aceitoAsRegras, ...parte } = mudanca;
  if (antes) receberAjustes(consultas, { ...antes, ...parte });
  try {
    receberAjustes(
      consultas,
      await api<AjustesDasMensagens>(`${MENSAGENS}/ajustes`, { metodo: 'PUT', corpo: mudanca }),
    );
  } catch (e) {
    if (antes) receberAjustes(consultas, antes);
    throw e;
  }
  if (mudanca.ligadas !== undefined || aceitoAsRegras) {
    relerSituacao(consultas);
    void relerInicio(consultas);
    void consultas.invalidateQueries({ queryKey: CHAVE.contador });
  }
  if (mudanca.mostrarLeitura !== undefined) void consultas.invalidateQueries({ queryKey: ['mensagens', 'conversa'] });
  if (aceitoAsRegras) void consultas.invalidateQueries({ queryKey: ['comunidade', 'inicio'] });
}

/** Saiu da conta: nada do que era dela fica em memória. */
export function esquecerMensagens(): void {
  for (const m of [vistas, buscando, puxando, marcadas, porLevar, desistidas, filas]) m.clear();
  maisUma.clear();
  recomecar.clear();
}
