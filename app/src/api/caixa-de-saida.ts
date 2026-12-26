import type { QueryClient } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { create } from 'zustand';

import type { Escrever, Mensagem, MensagemNaTela, Saida, Trecho } from '@/dominio/mensagens';

import { chaveNova, ErroDaApi, passageiro } from './cliente';
import { desistirDe, gravarMensagem, receberGravada, relerSituacao } from './mensagens';

/**
 * As mensagens que ainda não chegaram ao servidor. Cada uma aparece na conversa na hora em que a pessoa toca em enviar e
 * sai na ordem; sem internet, espera no aparelho (num arquivo, como os rascunhos) e vai sozinha quando a rede volta, com a
 * mesma chave: se a primeira tentativa chegou e só a resposta se perdeu, o servidor devolve a que já gravou.
 */
interface NaSaida extends Saida {
  chave: string;
  /** O e-mail da conta: outra pessoa no mesmo celular não vê nem manda. */
  dono: string;
  /** Com quem é a conversa. */
  codigo: string;
  corpo: Escrever;
  em: string;
  /** Para desenhar a mensagem antes de o servidor devolver. */
  responde: Mensagem['responde'];
  trecho: Trecho | null;
}

const NOME = 'mensagens-saindo.json';
const naWeb = Platform.OS === 'web';

/** Depois de um dia esperando, o app pergunta antes de mandar: a conversa pode já ter mudado de assunto. */
const VALE_POR = 24 * 60 * 60_000;
const ESPERAS = [2_000, 5_000, 10_000, 20_000, 30_000];
/** O servidor pediu calma (muitas mensagens em 30 segundos): daqui a pouco a mesma passa. */
const COM_CALMA = 5_000;
/** Passou disto sem resposta, a mensagem volta a esperar: mandar de novo não repete. */
const LIMITE_DO_ENVIO = 20_000;

const ESPEROU_DEMAIS = 'Ficou esperando a internet por mais de um dia.';

export const useSaida = create<{ itens: NaSaida[] }>(() => ({ itens: [] }));

/** O que está no arquivo e é de outra conta deste celular: fica guardado, sem aparecer. */
let deOutros: NaSaida[] = [];
let dono: string | null = null;
let consultas: QueryClient | null = null;
let tentativas = 0;
let relogio: ReturnType<typeof setTimeout> | undefined;
const andando = new Set<string>();
/** Os envios que ainda não tiveram resposta, pela chave da mensagem. */
const noAr = new Map<string, AbortController>();

function ler(): NaSaida[] {
  try {
    const arquivo = naWeb ? null : new File(Paths.document, NOME);
    const texto = naWeb ? globalThis.localStorage?.getItem(NOME) : arquivo?.exists ? arquivo.textSync() : null;
    const itens: unknown = texto ? JSON.parse(texto) : [];
    return Array.isArray(itens) ? (itens as NaSaida[]) : [];
  } catch {
    return [];
  }
}

function gravar(): void {
  try {
    const texto = JSON.stringify([...deOutros, ...useSaida.getState().itens]);
    if (naWeb) globalThis.localStorage?.setItem(NOME, texto);
    else new File(Paths.document, NOME).writeSync(texto);
  } catch (e) {
    if (__DEV__) console.warn('A mensagem não foi guardada no aparelho:', (e as Error)?.message);
  }
}

function mudar(f: (itens: NaSaida[]) => NaSaida[]): void {
  useSaida.setState((e) => ({ itens: f(e.itens) }));
  gravar();
}

const marcar = (chave: string, saida: Saida) =>
  mudar((itens) => itens.map((i) => (i.chave === chave ? { ...i, ...saida } : i)));

const tirar = (chave: string) => mudar((itens) => itens.filter((i) => i.chave !== chave));

/** Manda o que espera nesta conversa, uma de cada vez, na ordem em que a pessoa escreveu. */
async function andar(codigo: string): Promise<void> {
  if (andando.has(codigo) || !consultas || !dono) return;
  andando.add(codigo);
  const quem = dono;
  try {
    for (;;) {
      const item = useSaida.getState().itens.find((i) => i.codigo === codigo && i.situacao !== 'falhou');
      if (!item || dono !== quem || !consultas) return;
      if (Date.now() - Date.parse(item.em) > VALE_POR) {
        marcar(item.chave, { situacao: 'falhou', erro: ESPEROU_DEMAIS });
        continue;
      }
      if (item.situacao !== 'enviando') marcar(item.chave, { situacao: 'enviando', erro: null });
      const envio = new AbortController();
      noAr.set(item.chave, envio);
      try {
        const g = await gravarMensagem(codigo, item.corpo, { sinal: envio.signal, limite: LIMITE_DO_ENVIO });
        if (dono !== quem || !consultas) return;
        // Primeiro entra na conversa, depois sai daqui: a mensagem não pisca.
        receberGravada(consultas, codigo, g);
        tirar(item.chave);
        tentativas = 0;
      } catch (e) {
        if (dono !== quem || !consultas) return;
        // A internet trocou de caminho com a mensagem no meio (vai de novo já, pelo novo), ou a pessoa desistiu dela.
        if (envio.signal.aborted) continue;
        const status = e instanceof ErroDaApi ? e.status : 0;
        if (status === 429) {
          // Continua "Enviando…": não falta internet, só um instante.
          voltarEm(COM_CALMA);
          return;
        }
        // Sem acesso (401) ou com as mensagens fora do ar para todos (403), não há nada de errado com a mensagem: ela espera.
        if (passageiro(e) || status === 401 || status === 403) {
          esperar();
          return;
        }
        marcar(item.chave, { situacao: 'falhou', erro: (e as Error).message });
        // A conversa mudou (bloqueio, pausa, conta que saiu): a frase certa entra no lugar do campo.
        if (status === 404 || status === 409) relerSituacao(consultas, codigo);
      } finally {
        noAr.delete(item.chave);
      }
    }
  } finally {
    andando.delete(codigo);
  }
}

/** A rede caiu: tudo espera, e o app tenta de novo daqui a pouco (ou quando a linha voltar). */
function esperar(): void {
  mudar((itens) => itens.map((i) => (i.situacao === 'enviando' ? { ...i, situacao: 'esperando' } : i)));
  voltarEm(ESPERAS[Math.min(tentativas, ESPERAS.length - 1)]);
  tentativas++;
}

function voltarEm(ms: number): void {
  clearTimeout(relogio);
  relogio = setTimeout(tentarAgora, ms);
}

/** A internet voltou ou trocou de caminho: solta o que ficou preso no de antes e manda tudo já. */
export function tentarComRedeNova(): void {
  tentativas = 0;
  noAr.forEach((envio) => envio.abort());
  tentarAgora();
}

/** A linha voltou (ou o app, ou a hora marcada): manda o que esperava em cada conversa. */
export function tentarAgora(): void {
  clearTimeout(relogio);
  const codigos = new Set(useSaida.getState().itens.flatMap((i) => (i.situacao === 'falhou' ? [] : [i.codigo])));
  codigos.forEach((codigo) => void andar(codigo));
}

// ------------------------------------------------------------------ entrar e sair da conta

/** Entrou: o que esta conta tinha escrito e não saiu volta para as conversas e vai. */
export function abrirCaixa(email: string, quais: QueryClient): void {
  consultas = quais;
  if (dono === email) return;
  dono = email;
  tentativas = 0;
  const todos = ler();
  deOutros = todos.filter((i) => i.dono !== email);
  useSaida.setState({
    itens: todos
      .filter((i) => i.dono === email)
      .map((i) => (i.situacao === 'enviando' ? { ...i, situacao: 'esperando' } : i)),
  });
  tentarAgora();
}

/** Saiu da conta: some da memória e continua no arquivo, para quando ela voltar. */
export function fecharCaixa(): void {
  clearTimeout(relogio);
  dono = null;
  consultas = null;
  useSaida.setState({ itens: [] });
}

/** A conta foi excluída: o que ela escreveu e ainda não tinha saído some também do aparelho. */
export function esvaziarCaixa(email: string): void {
  clearTimeout(relogio);
  deOutros = ler().filter((i) => i.dono !== email);
  useSaida.setState({ itens: [] });
  gravar();
}

// ------------------------------------------------------------------ mandar

/** Põe a mensagem na conversa e manda. Devolve a chave dela. */
export function mandar(
  codigo: string,
  corpo: Omit<Escrever, 'chave'>,
  { responde = null, trecho = null }: { responde?: Mensagem['responde']; trecho?: Trecho | null } = {},
): string {
  const chave = chaveNova();
  if (!dono) return chave;
  const item: NaSaida = {
    chave,
    dono,
    codigo,
    corpo: { ...corpo, chave },
    em: new Date().toISOString(),
    situacao: 'enviando',
    erro: null,
    responde,
    trecho,
  };
  mudar((itens) => [...itens, item]);
  void andar(codigo);
  return chave;
}

/** "Tentar de novo" numa que não foi: volta para o fim da fila, com a hora de agora. */
export function mandarDeNovo(chave: string): void {
  const item = useSaida.getState().itens.find((i) => i.chave === chave);
  if (!item) return;
  mudar((itens) => [
    ...itens.filter((i) => i.chave !== chave),
    { ...item, em: new Date().toISOString(), situacao: 'enviando', erro: null },
  ]);
  void andar(item.codigo);
}

/**
 * Desistiu de uma que não foi: some daqui. Se o servidor a recusou, ele nunca a teve; se ela só ficou sem resposta, pode ter
 * chegado: quando aparecer na conversa, sai de lá também.
 */
export function desistir(chave: string): void {
  const item = useSaida.getState().itens.find((i) => i.chave === chave);
  if (!item) return;
  tirar(chave);
  const recusada = item.situacao === 'falhou' && item.erro !== ESPEROU_DEMAIS;
  if (recusada || !consultas) return;
  noAr.get(chave)?.abort();
  desistirDe(consultas, item.codigo, chave);
}

/** Limpou a conversa: o que ainda ia para ela não vai mais. */
export function desistirDaConversa(codigo: string): void {
  const daqui = useSaida.getState().itens.filter((i) => i.codigo === codigo);
  if (!daqui.length) return;
  mudar((itens) => itens.filter((i) => i.codigo !== codigo));
  daqui.forEach((i) => noAr.get(i.chave)?.abort());
}

// ------------------------------------------------------------------ na tela

/** A mensagem que está saindo, com a mesma cara das outras. */
export function naTela(i: NaSaida): MensagemNaTela {
  return {
    seq: -1,
    chave: i.chave,
    minha: true,
    tipo: i.corpo.tipo,
    texto: i.corpo.texto ?? null,
    em: i.em,
    editada: false,
    apagada: false,
    contaExcluida: false,
    guardada: false,
    editavelAte: null,
    responde: i.responde,
    reacoes: [],
    trecho: i.trecho,
    combinado: null,
    comoFoi: null,
    olhares: null,
    alerta: null,
    saida: { situacao: i.situacao, erro: i.erro },
  };
}
