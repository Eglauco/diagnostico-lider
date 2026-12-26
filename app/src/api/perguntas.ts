import { useQuery, type QueryClient } from '@tanstack/react-query';
import { create } from 'zustand';

import { api, ErroDaApi } from './cliente';
import type {
  AvisoPorEmail,
  FilaDoMentor,
  ItemDaFila,
  MinhaPergunta,
  NovaPergunta,
  PerguntaAoMentor,
  PerguntasDaAula,
  QuemVeONome,
  RespostaDaAula,
  SituacaoDaFila,
} from './tipos';

/*
 * As perguntas das aulas: as do líder (/api/portal/comunidade/perguntas) e a fila do mentor (/api/portal/mentor). O
 * player, a tela da aula e "Minhas perguntas" dividem as mesmas leituras: mudar numa atualiza as outras. O que a pessoa
 * marca muda na hora e volta atrás se o servidor recusar.
 */

const COMUNIDADE = '/api/portal/comunidade';
const MENTOR = '/api/portal/mentor';
const enc = encodeURIComponent;

// ------------------------------------------------------------------ as leituras

export const usePerguntasDaAula = (conteudo: string | undefined, aula: string | undefined) =>
  useQuery({
    queryKey: ['perguntas', 'aula', conteudo, aula],
    queryFn: () => api<PerguntasDaAula>(`${COMUNIDADE}/perguntas`, { busca: { conteudo, aula } }),
    enabled: !!conteudo && !!aula,
    staleTime: 30_000,
  });

export const useMinhasPerguntas = (ligada = true) =>
  useQuery({
    queryKey: ['perguntas', 'minhas'],
    queryFn: () => api<{ perguntas: MinhaPergunta[] }>(`${COMUNIDADE}/minhas-perguntas`),
    enabled: ligada,
    staleTime: 15_000,
  });

/** Quantas perguntas esperam a resposta do mentor (só pergunta para quem é mentor). */
export const useEsperandoOMentor = (ehMentor: boolean) =>
  useQuery({
    queryKey: ['mentor', 'esperando'],
    queryFn: () => api<{ esperando: number }>(`${MENTOR}/esperando`),
    enabled: ehMentor,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });

export const useFilaDoMentor = (situacao: SituacaoDaFila, conteudo: string | null, ligada = true) =>
  useQuery({
    queryKey: ['mentor', 'fila', situacao, conteudo ?? ''],
    queryFn: () => api<FilaDoMentor>(`${MENTOR}/perguntas`, { busca: { situacao, conteudo } }),
    enabled: ligada,
    staleTime: 15_000,
  });

export const useAvisoPorEmail = (ligada: boolean) =>
  useQuery({
    queryKey: ['mentor', 'avisos'],
    queryFn: () => api<{ avisoPorEmail: AvisoPorEmail }>(`${MENTOR}/avisos`),
    enabled: ligada,
  });

// ------------------------------------------------------------------ o recado entre as telas

/** O que acabou de acontecer na tela de escrever ("Pergunta enviada"), para a tela de trás mostrar ao voltar. */
export const useRecado = create<{ recado: string | null }>(() => ({ recado: null }));
export const deixarRecado = (recado: string | null) => useRecado.setState({ recado });

// ------------------------------------------------------------------ o líder

/** Aplica a mudança em cada conversa das aulas lidas e das suas perguntas (nulo tira a conversa). */
function emTodas(consultas: QueryClient, f: <P extends PerguntaAoMentor>(p: P) => P | null): void {
  const mudar = <P extends PerguntaAoMentor>(lista: P[]): P[] =>
    lista.flatMap((p) => {
      const nova = f(p);
      return nova ? [nova] : [];
    });
  consultas.setQueriesData<PerguntasDaAula>({ queryKey: ['perguntas', 'aula'] }, (d) =>
    d ? { ...d, perguntas: mudar(d.perguntas) } : d,
  );
  consultas.setQueryData<{ perguntas: MinhaPergunta[] }>(['perguntas', 'minhas'], (d) =>
    d ? { ...d, perguntas: mudar(d.perguntas) } : d,
  );
}

const mudarPergunta = (consultas: QueryClient, id: string, parte: Partial<PerguntaAoMentor>) =>
  emTodas(consultas, (p) => (p.id === id ? { ...p, ...parte } : p));

function mudarResposta(consultas: QueryClient, id: string, parte: Partial<RespostaDaAula>): void {
  const mudar = <P extends PerguntaAoMentor>(p: P): P =>
    p.resposta?.id === id ? { ...p, resposta: { ...p.resposta, ...parte } } : p;
  emTodas(consultas, (p) => ({ ...mudar(p), continuacoes: p.continuacoes.map(mudar) }));
}

/** Manda a pergunta: ela entra no alto da lista da aula e das suas. */
export async function perguntar(consultas: QueryClient, nova: NovaPergunta): Promise<void> {
  const p = await api<PerguntaAoMentor>(`${COMUNIDADE}/perguntas`, { metodo: 'POST', corpo: nova });
  if (nova.conteudo && nova.aula) {
    consultas.setQueryData<PerguntasDaAula>(['perguntas', 'aula', nova.conteudo, nova.aula], (d) =>
      d ? { ...d, perguntas: [p, ...d.perguntas.filter((x) => x.id !== p.id)] } : d,
    );
  }
  void consultas.invalidateQueries({ queryKey: ['perguntas', 'minhas'] });
}

/** "Perguntar de novo": continua a conversa com quem respondeu. */
export async function perguntarDeNovo(consultas: QueryClient, id: string, texto: string): Promise<void> {
  const nova = await api<PerguntaAoMentor>(`${COMUNIDADE}/perguntas/${enc(id)}/de-novo`, {
    metodo: 'POST',
    corpo: { texto, noVideo: null },
  });
  mudarPergunta(consultas, nova.id, nova);
}

/** Muda quem vê o seu nome na conversa inteira (vale na hora, também no que já foi respondido). */
export async function mudarQuemVeONome(consultas: QueryClient, id: string, quem: QuemVeONome): Promise<void> {
  const nova = await api<PerguntaAoMentor>(`${COMUNIDADE}/perguntas/${enc(id)}/nome`, {
    metodo: 'PUT',
    corpo: { quemVeONome: quem },
  });
  mudarPergunta(consultas, nova.id, nova);
}

/** O que já está indo ao servidor: tocar de novo enquanto isso não manda outra vez. */
const emVoo = new Set<string>();

async function umaVez(chave: string, tarefa: () => Promise<void>): Promise<void> {
  if (emVoo.has(chave)) return;
  emVoo.add(chave);
  try {
    await tarefa();
  } finally {
    emVoo.delete(chave);
  }
}

/** "Eu também" numa pergunta de outra pessoa. */
export const alternarEuTambem = (consultas: QueryClient, p: PerguntaAoMentor) =>
  umaVez(`p${p.id}`, async () => {
    if (p.sua) return;
    const marcado = !p.marquei;
    mudarPergunta(consultas, p.id, { marquei: marcado, euTambem: Math.max(0, p.euTambem + (marcado ? 1 : -1)) });
    try {
      const r = await api<{ euTambem: number; marquei: boolean }>(`${COMUNIDADE}/perguntas/${enc(p.id)}/eu-tambem`, {
        metodo: 'PUT',
        corpo: { marcado },
      });
      mudarPergunta(consultas, p.id, { marquei: r.marquei, euTambem: r.euTambem });
    } catch (e) {
      mudarPergunta(consultas, p.id, { marquei: p.marquei, euTambem: p.euTambem });
      throw e;
    }
  });

/** "Resolveu minha dúvida" numa resposta. */
export const alternarResolveu = (consultas: QueryClient, r: RespostaDaAula) =>
  umaVez(`r${r.id}`, async () => {
    const marcado = !r.marquei;
    mudarResposta(consultas, r.id, { marquei: marcado, resolveu: Math.max(0, r.resolveu + (marcado ? 1 : -1)) });
    try {
      const f = await api<{ resolveu: number; marquei: boolean }>(
        `${COMUNIDADE}/respostas-das-aulas/${enc(r.id)}/resolveu`,
        { metodo: 'PUT', corpo: { marcado } },
      );
      mudarResposta(consultas, r.id, { marquei: f.marquei, resolveu: f.resolveu });
    } catch (e) {
      mudarResposta(consultas, r.id, { marquei: r.marquei, resolveu: r.resolveu });
      throw e;
    }
  });

/** Exclui a sua pergunta (só enquanto não há resposta): ela some da aula. */
export async function excluirPergunta(consultas: QueryClient, id: string): Promise<void> {
  await api(`${COMUNIDADE}/perguntas/${enc(id)}`, { metodo: 'DELETE' });
  emTodas(consultas, (p) => (p.id === id ? null : { ...p, continuacoes: p.continuacoes.filter((c) => c.id !== id) }));
}

// ------------------------------------------------------------------ o mentor

/** Os itens sem estas perguntas (o que ficou sem nenhuma sai). */
const semAsPerguntas = (itens: ItemDaFila[], ids: ReadonlySet<string>): ItemDaFila[] =>
  itens.map((i) => ({ ...i, perguntas: i.perguntas.filter((p) => !ids.has(p.id)) })).filter((i) => i.perguntas.length);

/** Tira das filas o que foi respondido ou passado e baixa os números; o servidor confirma logo depois. */
function tirarDaFila(consultas: QueryClient, conteudo: string | null, ids: ReadonlySet<string>): void {
  const menos = (n: number) => Math.max(0, n - ids.size);
  consultas.setQueriesData<FilaDoMentor>({ queryKey: ['mentor', 'fila', 'abertas'] }, (d) =>
    d
      ? {
          itens: semAsPerguntas(d.itens, ids),
          conteudos: d.conteudos.map((c) => (c.id === conteudo ? { ...c, esperando: menos(c.esperando) } : c)),
          esperando: menos(d.esperando),
        }
      : d,
  );
  consultas.setQueryData<{ esperando: number }>(['mentor', 'esperando'], (d) =>
    d ? { esperando: menos(d.esperando) } : d,
  );
  void consultas.invalidateQueries({ queryKey: ['mentor', 'esperando'] });
  void consultas.invalidateQueries({ queryKey: ['mentor', 'fila', 'respondidas'] });
  // Na aula, a resposta aparece para todos.
  void consultas.invalidateQueries({ queryKey: ['perguntas', 'aula'] });
}

/** Uma resposta para uma ou mais perguntas da mesma aula. */
export async function responderNaAula(consultas: QueryClient, perguntas: string[], texto: string): Promise<ItemDaFila> {
  const item = await api<ItemDaFila>(`${MENTOR}/respostas`, { metodo: 'POST', corpo: { perguntas, texto } });
  tirarDaFila(consultas, item.aula?.conteudo ?? null, new Set(item.perguntas.map((p) => p.id)));
  return item;
}

export async function corrigirResposta(consultas: QueryClient, resposta: string, texto: string): Promise<void> {
  const item = await api<ItemDaFila>(`${MENTOR}/respostas/${enc(resposta)}`, { metodo: 'PUT', corpo: { texto } });
  consultas.setQueriesData<FilaDoMentor>({ queryKey: ['mentor', 'fila', 'respondidas'] }, (d) =>
    d ? { ...d, itens: d.itens.map((i) => (i.resposta?.id === item.resposta?.id ? item : i)) } : d,
  );
  void consultas.invalidateQueries({ queryKey: ['perguntas', 'aula'] });
}

/** Passa uma pergunta para a equipe da plataforma (ela sai da lista do mentor). */
export async function passarParaAEquipe(
  consultas: QueryClient,
  conteudo: string | null,
  pergunta: string,
): Promise<void> {
  await api(`${MENTOR}/perguntas/${enc(pergunta)}/passar`, { metodo: 'POST' });
  tirarDaFila(consultas, conteudo, new Set([pergunta]));
}

/** O mentor denunciou uma pergunta: ela sai das listas dele na hora. A equipe revê e, se ela ficar na aula, responde. */
export function tirarDenunciada(
  consultas: QueryClient,
  situacao: SituacaoDaFila,
  conteudo: string | null,
  pergunta: string,
): void {
  const ids = new Set([pergunta]);
  if (situacao === 'abertas') return tirarDaFila(consultas, conteudo, ids);
  consultas.setQueriesData<FilaDoMentor>({ queryKey: ['mentor', 'fila', 'respondidas'] }, (d) =>
    d ? { ...d, itens: semAsPerguntas(d.itens, ids) } : d,
  );
}

export async function salvarAvisoPorEmail(consultas: QueryClient, avisoPorEmail: AvisoPorEmail): Promise<void> {
  const chave = ['mentor', 'avisos'];
  const antes = consultas.getQueryData(chave);
  consultas.setQueryData(chave, { avisoPorEmail });
  try {
    consultas.setQueryData(
      chave,
      await api<{ avisoPorEmail: AvisoPorEmail }>(`${MENTOR}/avisos`, { metodo: 'PUT', corpo: { avisoPorEmail } }),
    );
  } catch (e) {
    consultas.setQueryData(chave, antes);
    throw e;
  }
}

/** O que dizer quando não deu: a mensagem do servidor (ou a de sem internet) ou a frase da tela. */
export const falhaDe = (e: unknown, frase: string) => (e instanceof ErroDaApi && e.message ? e.message : frase);
