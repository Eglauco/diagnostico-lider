import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { LOJA_NO_APP } from '@/dominio/loja';
import { PLANOS_NO_APP } from '@/dominio/planos';
import {
  ateOnde,
  atendimentoNovo,
  CHAMAM,
  daParaEscrever,
  DIGITANDO_A_CADA,
  DIGITANDO_NA_TELA,
  estaAberto,
  estadoDaqui,
  inicioDaqui,
  juntarMensagens,
  mensagemDaqui,
  semPressa,
  ultimaDe,
  type Abrir,
  type Atendimento,
  type AvisoDoSuporte,
  type Barra,
  type ContextoDoPedido,
  type Conversa,
  type Estado,
  type ImagemPronta,
  type Inicio,
  type Lista,
  type Mensagem,
  type Resolveu,
  type Resumo,
  type Saindo,
} from '@/dominio/suporte';

import { useAoVivo } from './ao-vivo';
import * as cofre from './armazenamento';
import { arquivoParaEnvio } from './arquivo-para-envio';
import { api, chaveNova, ErroDaApi, passageiro, type Opcoes } from './cliente';
import { falhaDe } from './perguntas';
import { apagarRascunho, guardarRascunho, lerRascunho } from './rascunhos';

/*
 * O Suporte no app: o atendimento aberto (que a barra acompanha em qualquer tela), as conversas que passaram pela tela, o que
 * ainda está saindo e o que chega pela linha. Sem ela, consulta de tempos em tempos. As mesmas regras do site
 * (frontend/src/app/portal/suporte/suporte-do-portal.ts): mude juntas. Só no app: o que a pessoa escreveu sem internet fica num
 * arquivo e sai sozinho quando ela volta, mesmo que o sistema feche o app no meio.
 */

const SUPORTE = '/api/portal/suporte';

/** Sem a linha, de quanto em quanto tempo cada coisa é consultada, com o app na frente (ms). */
const PASSO = 4_000;
const INICIO_A_CADA = 30_000;
const AGORA_A_CADA = 20_000;
/** Quem não tem nada aberto confere só de vez em quando: a equipe pode voltar a falar. */
const CONFERE_A_CADA = 5 * 60_000;
/** Com a tela aberta, a pessoa conta que está aqui (o servidor espera até 50 s: PresencaDoLider.java). */
const AQUI_A_CADA = 20_000;
/** Uma mensagem que não sai espera e tenta de novo sozinha (ms). */
const ESPERAS = [2_000, 5_000, 10_000, 20_000, 30_000];
/** Muitas de uma vez: elas esperam a vez, sem susto (ms). */
const COM_CALMA = 6_000;
/** Um pedido sem resposta neste tempo acabou (ms). A imagem leva mais. */
const DEMORA = 20_000;
const DEMORA_DA_IMAGEM = 60_000;
/** Depois de um dia esperando, o app pergunta antes de mandar: o problema pode já ter passado. */
const VALE_POR = 24 * 60 * 60_000;
const ESPEROU_DEMAIS = 'Ficou esperando a internet por mais de um dia.';

const ARQUIVO = 'suporte-saindo.json';
/** As imagens que ainda vão sair ficam aqui: o sistema pode limpar o cache antes de a internet voltar. */
const PASTA = 'suporte';
/** O aviso do Suporte que a pessoa fechou, neste aparelho. */
const DISPENSADO = 'suporte.dispensado';
const naWeb = Platform.OS === 'web';
/** Os assuntos do que pode ficar de fora deste app: a Loja e os planos. */
const FORA_DO_APP = new Set<string>([...(LOJA_NO_APP ? [] : ['loja']), ...(PLANOS_NO_APP ? [] : ['plano'])]);

export type Falha = string | null;

/** O que a pessoa manda de uma vez: um texto, uma imagem ou os dois (que viram duas mensagens). */
export interface Envio {
  texto: string;
  imagem: ImagemPronta | null;
}

interface OSuporte {
  /** O servidor já contou o que está aberto (antes disso, "nada" quer dizer "ainda não sei"). */
  emDia: boolean;
  /** O que a tela de começar mostra (nulo: ainda não veio). */
  inicio: Inicio | null;
  erroDoInicio: Falha;
  atendimentos: Readonly<Record<string, Atendimento>>;
  /** O que a pessoa tem para acompanhar: o aberto, ou o que acabou de encerrar e ela ainda não viu. */
  atual: string | null;
  lista: readonly Resumo[] | null;
  temMais: boolean;
  erroDaLista: Falha;
  /** Em quais atendimentos alguém da equipe está escrevendo. */
  digitando: Readonly<Record<number, true>>;
  /** A pessoa está numa tela do Suporte. */
  aqui: boolean;
  /** O atendimento que está na tela. */
  naTela: string | null;
  /** O atalho do alto das Mensagens está à vista: ele já diz o que a barra diria. */
  atalhoNaTela: boolean;
  /** O que a pessoa fechou (o atendimento e a última mensagem): só volta se acontecer mais alguma coisa. */
  dispensado: string | null;
  /** O assunto escolhido para começar: quem segue uma dica e volta encontra o que tinha escolhido. */
  assunto: number | null;
  /** O caminho da tela em que a pessoa estava antes de abrir o Suporte. */
  vimDe: string | null;
  /** Quantas vezes ela pediu um atendimento novo com o que terminou ainda na tela: a tela do Suporte volta ao começo. */
  pediuNovo: number;
  /** O que acabou de chegar, para o toque no aparelho e o leitor de tela. */
  novidade: Novidade | null;
}

export interface Novidade {
  vez: number;
  /** O número do atendimento e quem falou. */
  id: number;
  quem: string;
  /** Alguém acabou de assumir a conversa. */
  entrou: boolean;
  /** A conversa está na tela. */
  aqui: boolean;
  /** Como o leitor de tela diz. */
  texto: string;
  /** O que aconteceu, para quem está em outra tela do Suporte. */
  recado: string;
}

/** O que é da conta: sai com ela. */
const DA_CONTA = {
  emDia: false,
  inicio: null,
  erroDoInicio: null,
  atendimentos: {},
  atual: null,
  lista: null,
  temMais: false,
  erroDaLista: null,
  digitando: {},
  naTela: null,
  dispensado: null,
  assunto: null,
  vimDe: null,
  novidade: null,
} satisfies Partial<OSuporte>;

export const useSuporte = create<OSuporte>(() => ({ ...DA_CONTA, aqui: false, atalhoNaTela: false, pediuNovo: 0 }));

const ver = useSuporte.getState;
const mudar = useSuporte.setState;

/** O que cada atendimento tem nos bastidores: nada disto aparece na tela. */
interface Bastidor {
  buscando: Promise<void> | null;
  buscarDeNovo: boolean;
  mandando: boolean;
  /** Até onde este aparelho já contou que leu. */
  contouAte: number;
  /** A leitura que não chegou ao servidor, para contar de novo (0: nenhuma). */
  porContar: number;
  /** Até onde as novidades já tocaram: a mesma pode vir pela linha e, logo depois, pela busca. */
  tocouAte: number;
  /** Quando a linha contou alguma coisa daqui pela última vez. */
  avisadoEm: number;
  /** Quando o servidor disse como ele está pela última vez. */
  soubeEm: number;
  /** O envio que está sem resposta. */
  noAr: AbortController | null;
}
const bastidores = new Map<string, Bastidor>();

function bastidor(ref: string): Bastidor {
  let b = bastidores.get(ref);
  if (!b) {
    b = {
      buscando: null,
      buscarDeNovo: false,
      mandando: false,
      contouAte: 0,
      porContar: 0,
      tocouAte: 0,
      avisadoEm: 0,
      soubeEm: 0,
      noAr: null,
    };
    bastidores.set(ref, b);
  }
  return b;
}
/** As leituras sem resposta: quando a internet troca de caminho, elas param e vão de novo pelo novo. */
let leituras = new AbortController();

/** O pedido que abre cada um dos que ainda não têm número (o texto é o da primeira mensagem que sair: pedidoDeAbrir). */
const aberturas = new Map<string, Abrir>();
/** As imagens que saíram deste aparelho, pela chave: a conversa continua mostrando a daqui, sem baixar de novo. */
const imagensDaqui = new Map<string, string>();
export const imagemDaqui = (chave: string): string | null => imagensDaqui.get(chave) ?? null;

/** O que está no arquivo e é de outra conta deste celular: fica guardado, sem aparecer. */
let deOutros: NoArquivo[] = [];
let dono: string | null = null;
let naFrente = true;
let relogio: ReturnType<typeof setInterval> | undefined;
let volta: ReturnType<typeof setTimeout> | undefined;
let esperaDaLista: ReturnType<typeof setTimeout> | undefined;
const digitandoAte = new Map<number, ReturnType<typeof setTimeout>>();
let tentativas = 0;
let digiteiEm = 0;
let aquiEm = 0;
let agoraEm = 0;
let inicioEm = 0;
let lendoAgora: Promise<void> | null = null;
let lendoInicio: Promise<void> | null = null;
let lendoLista = 0;
let novidades = 0;
/** Muda quando a pessoa sai da conta: a resposta de um pedido de antes não vale mais. */
let vida = 0;
/** Como falar pela linha aberta (nula sem ela). */
let dizer: ((aviso: { t: string }) => void) | null = null;

// ------------------------------------------------------------------ o que está guardado

const umDe = (ref: string | null): Atendimento | null => (ref ? (ver().atendimentos[ref] ?? null) : null);

const refDoId = (id: number): string | null => Object.values(ver().atendimentos).find((a) => a.id === id)?.ref ?? null;

function mexer(ref: string, parte: Partial<Atendimento>): void {
  mudar((s) => {
    const a = s.atendimentos[ref];
    return a ? { atendimentos: { ...s.atendimentos, [ref]: { ...a, ...parte } } } : s;
  });
}

/** O atendimento com este número, já na memória ou não. Devolve a ref dele. */
export function atendimento(id: number): string {
  const ja = refDoId(id);
  if (ja) return ja;
  const ref = String(id);
  mudar((s) => ({ atendimentos: { ...s.atendimentos, [ref]: atendimentoNovo(ref, id) } }));
  return ref;
}

/** O que a pessoa tem para acompanhar. */
export const atualDe = (s: OSuporte): Atendimento | null => (s.atual ? (s.atendimentos[s.atual] ?? null) : null);

/** O atendimento com este número, se já está na memória. */
export const doNumero = (s: OSuporte, id: number | null): Atendimento | null =>
  id === null ? null : (Object.values(s.atendimentos).find((a) => a.id === id) ?? null);

const paraAcompanhar = (s: OSuporte): Estado | null => {
  const e = atualDe(s)?.estado ?? null;
  return e && semPressa(e) && s.dispensado === ateOnde(e) ? null : e;
};

/** O que a barra que acompanha a pessoa pelo app mostra (nula: nada, ou ela já está no Suporte). */
export const barraDe = (s: OSuporte): Barra | null => (s.aqui ? null : (paraAcompanhar(s)?.barra ?? null));
/** Quantas mensagens da equipe esperam a pessoa, com o aviso fechado ou não: a mesma conta do servidor (AvisoDoSuporte.java). */
export const novasDoSuporte = (s: OSuporte): number => atualDe(s)?.estado?.novas ?? 0;

/** Tira o aviso da frente. O atendimento continua no Suporte. */
export function dispensar(): void {
  const e = atualDe(ver())?.estado;
  if (!e || !semPressa(e)) return;
  mudar({ dispensado: ateOnde(e) });
  void cofre.gravar(DISPENSADO, ateOnde(e)).catch(() => undefined);
}

// ------------------------------------------------------------------ entrar, sair e ir para trás

/** Entrou: o que esta conta tinha escrito e não saiu volta para as conversas e vai. */
export function entrouNoSuporte(email: string): void {
  if (dono === email) return;
  if (dono) saiuDoSuporte();
  dono = email;
  const todos = lerArquivo();
  deOutros = todos.filter((i) => i.dono !== email);
  limparImagens(todos);
  for (const i of todos) {
    const saindo = i.dono === email ? i.saindo.flatMap(deVolta) : [];
    if (!saindo.length || (!i.id && !i.abrir)) continue;
    // A tela dele pode já estar aberta (o toque numa notificação abriu o app).
    const ref = i.id ? atendimento(i.id) : i.ref;
    if (!i.id && i.abrir) aberturas.set(ref, i.abrir);
    mudar((s) => ({
      atendimentos: { ...s.atendimentos, [ref]: { ...(s.atendimentos[ref] ?? atendimentoNovo(ref)), saindo } },
      atual: i.id ? s.atual : ref,
    }));
  }
  void cofre.ler(DISPENSADO).then((dispensado) => dono === email && mudar({ dispensado }));
  relogio = setInterval(consultar, PASSO);
  void lerAgora();
  mandarTudo();
}

/** Saiu da conta: some da memória. O que não saiu continua no arquivo, para quando ela voltar. */
export function saiuDoSuporte(): void {
  vida++;
  clearInterval(relogio);
  clearTimeout(volta);
  clearTimeout(esperaDaLista);
  digitandoAte.forEach(clearTimeout);
  bastidores.forEach((b) => b.noAr?.abort());
  pararLeituras();
  digitandoAte.clear();
  bastidores.clear();
  aberturas.clear();
  imagensDaqui.clear();
  dono = null;
  tentativas = 0;
  aquiEm = agoraEm = inicioEm = digiteiEm = 0;
  lendoAgora = lendoInicio = null;
  mudar(DA_CONTA);
}

/** A conta foi excluída: o que ela escreveu e ainda não tinha saído some também do aparelho. */
export function esvaziarSuporte(email: string): void {
  saiuDoSuporte();
  deOutros = lerArquivo().filter((i) => i.dono !== email);
  escreverArquivo(deOutros);
  limparImagens(deOutros);
}

/** O app foi para trás: quem atende fica sabendo, e a próxima mensagem já chega como aviso no celular. */
export function suporteFoiParaTras(): void {
  naFrente = false;
  if (ver().aqui) dizer?.({ t: 'suporte-saiu' });
}

export function suporteVoltou(): void {
  naFrente = true;
  dizerQueEstou();
  atualizarOSuporte();
}

/** Uma notificação chegou, ou o app voltou: sem a linha aberta, é hora de perguntar o que mudou. */
export function atualizarOSuporte(): void {
  if (!useAoVivo.getState().ligado) atualizar();
}

/** A linha está de pé (ou caiu, com nulo). */
export function linhaDoSuporte(comoDizer: ((aviso: { t: string }) => void) | null): void {
  dizer = comoDizer;
  if (!comoDizer) return;
  dizerQueEstou();
  atualizar();
}

const NO_SUPORTE = /^\/suporte(\/|$)/;

/** A tela em que a pessoa está: numa do Suporte, quem atende vê que ela está aqui; fora dele, é de lá que ela vem. */
export function estouNoSuporte(caminho: string): void {
  const aqui = NO_SUPORTE.test(caminho);
  const mudou = ver().aqui !== aqui;
  mudar(aqui ? { aqui } : { aqui, vimDe: caminho });
  if (!mudou) return;
  if (aqui) dizerQueEstou();
  else dizer?.({ t: 'suporte-saiu' });
}

/** "Tentar de novo" numa conversa que não abriu. */
export function tentarAbrir(ref: string): void {
  mexer(ref, { falha: null });
  void buscar(ref);
}

function dizerQueEstou(): void {
  if (!ver().aqui || !naFrente) return;
  aquiEm = Date.now();
  dizer?.({ t: 'suporte-aqui' });
}

export function porNaTela(ref: string | null): void {
  if (ver().naTela !== ref) mudar({ naTela: ref });
}

/** A pessoa quer começar outro atendimento, e o que terminou ainda está na tela. */
export const novoAtendimento = (): void => mudar((s) => ({ pediuNovo: s.pediuNovo + 1 }));

/** Todo pedido passa por aqui: ele tem hora para acabar e é da conta que o fez. */
async function pedir<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const minha = vida;
  for (;;) {
    // Uma leitura presa no caminho de antes da internet vai de novo pelo novo. Um envio tem o sinal dele (mandar).
    const leitura = opcoes.metodo ? undefined : leituras.signal;
    try {
      const r = await api<T>(SUPORTE + caminho, { limite: DEMORA, sinal: leitura, ...opcoes });
      if (minha === vida) return r;
    } catch (e) {
      if (minha === vida && leitura?.aborted) continue;
      if (minha === vida) throw e;
    }
    return new Promise<never>(() => undefined);
  }
}

function pararLeituras(): void {
  const antes = leituras;
  leituras = new AbortController();
  antes.abort();
}

const situacaoDe = (e: unknown): number => (e instanceof ErroDaApi ? e.status : 0);
/** A equipe desligou o Suporte: não é falta de internet, e tentar de novo sozinho não adianta (ErrosDoSuporte.java). */
const foraDoAr = (e: unknown): boolean => e instanceof ErroDaApi && e.codigo === 'fora-do-ar';

// ------------------------------------------------------------------ o que chega

/** O que a linha avisou. */
export function suporteRecebeu(aviso: AvisoDoSuporte): void {
  switch (aviso.t) {
    case 'suporte': {
      mudar({ emDia: true });
      reconhecer(aviso.e);
      const ref = atendimento(aviso.a);
      const situacao = umDe(ref)?.estado?.situacao;
      const completo = avisou(ref, aviso.e, aviso.m);
      acompanhar(ref);
      contarOQueChegou(ref, aviso.m);
      if (!completo) void buscar(ref);
      if (situacao !== aviso.e.situacao || aviso.m.length) mudouALista();
      break;
    }
    case 'suporte-digitando':
      estaDigitando(aviso.a);
      break;
    case 'suporte-ajustes':
      if (ver().inicio) void lerInicio();
      break;
  }
}

/** Falso: faltou alguma mensagem antes destas, e é preciso buscar. */
function avisou(ref: string, e: Estado, novas: readonly Mensagem[]): boolean {
  bastidor(ref).avisadoEm = Date.now();
  porEstado(ref, e);
  const a = umDe(ref);
  // Com a primeira leitura a caminho, é ela que confere se faltou alguma (buscarDeVez).
  if (!a?.lido) return true;
  const seguidas = !novas.length || novas[0].seq <= ultimaDe(a) + 1;
  if (seguidas) juntar(ref, novas);
  return seguidas && ultimaDe(umDe(ref) ?? a) >= e.ultimaSeq;
}

/** O que um pedido trouxe. saiu: quando ele foi feito (o que a linha contou depois disso é mais novo). */
function receber(ref: string, r: Conversa, saiu: number): void {
  receberEstado(ref, r.estado, saiu);
  juntar(ref, r.mensagens);
  mexer(ref, { lido: true, falha: null, sumiu: false });
}

function receberEstado(ref: string, e: Estado, saiu: number): void {
  const antes = umDe(ref)?.estado;
  if (antes && e.versao === antes.versao && saiu < bastidor(ref).avisadoEm) return;
  porEstado(ref, e);
}

/** Uma resposta que demorou não leva nada para trás. */
function porEstado(ref: string, e: Estado): void {
  const b = bastidor(ref);
  b.soubeEm = Date.now();
  const a = umDe(ref);
  if (!a || (a.estado && e.versao < a.estado.versao)) return;
  // O que ela já leu e o servidor ainda não sabe (a leitura está a caminho, ou espera a internet) continua lido.
  const lida = Math.max(e.lidaPorMim, b.contouAte, b.porContar);
  const lidas = a.mensagens.filter((m) => m.de === 'equipe' && m.seq > e.lidaPorMim && m.seq <= lida).length;
  mexer(ref, { estado: { ...estadoDaqui(e), lidaPorMim: lida, novas: Math.max(0, e.novas - lidas) } });
}

function juntar(ref: string, novas: readonly Mensagem[]): void {
  const a = umDe(ref);
  if (!a || !novas.length) return;
  const chegaram = new Set(novas.map((m) => m.chave));
  const saindo = a.saindo.filter((s) => !chegaram.has(s.chave));
  mexer(ref, { mensagens: juntarMensagens(a.mensagens, novas.map(mensagemDaqui)), saindo });
  if (saindo.length !== a.saindo.length) gravarArquivo();
}

/**
 * A linha pode contar do atendimento novo antes da resposta do pedido que o abriu: é o mesmo que já está na tela. Só um aberto:
 * o que já terminou não é o que a pessoa acabou de escrever.
 */
function reconhecer(e: Estado): void {
  if (!estaAberto(e) || refDoId(e.id)) return;
  const nova = Object.values(ver().atendimentos).find((a) => !a.id);
  if (nova) darNumero(nova.ref, e.id);
}

function darNumero(ref: string, id: number): void {
  const outra = refDoId(id);
  const antes = umDe(ref);
  if (outra === ref || !antes) return;
  const ja = umDe(outra);
  // O que se sabia era de outro, que terminou bem no meio do caminho: não serve a este.
  const { estado, mensagens, lido } = ja ?? (antes.id ? { estado: null, mensagens: [], lido: false } : antes);
  if (antes.id) Object.assign(bastidor(ref), { contouAte: 0, porContar: 0, tocouAte: 0, avisadoEm: 0 });
  mudar((s) => {
    const { [outra ?? '']: _, ...resto } = s.atendimentos;
    const saindo = [...(ja?.saindo ?? []), ...antes.saindo];
    return {
      atendimentos: { ...resto, [ref]: { ...antes, estado, mensagens, lido, saindo, id } },
      naTela: outra && s.naTela === outra ? ref : s.naTela,
    };
  });
  // O que a pessoa começou a escrever enquanto ele não tinha número vai com ele.
  levarRascunho(rascunhoDe(antes), rascunhoDe({ ...antes, id }));
}

/** O que a pessoa acompanha: o que está aberto nunca sai da frente por causa de um que já terminou. */
function acompanhar(ref: string): void {
  const e = umDe(ref)?.estado;
  const atual = atualDe(ver());
  if (atual && atual.ref !== ref && daParaEscrever(atual) && !estaAberto(e)) return;
  if (e && (estaAberto(e) || e.barra)) mudar({ atual: ref });
  else if (atual?.ref === ref) mudar({ atual: null });
}

function contarOQueChegou(ref: string, novas: readonly Mensagem[]): void {
  const b = bastidor(ref);
  const ineditas = novas.filter((m) => m.seq > b.tocouAte);
  b.tocouAte = Math.max(b.tocouAte, ...ineditas.map((m) => m.seq));
  const contam = ineditas.filter((m) => m.de === 'equipe' || (m.de === 'sistema' && CHAMAM.has(m.aviso ?? '')));
  const m = contam.at(-1);
  const a = umDe(ref);
  if (!m || !a) return;
  parouDeDigitar(a.id);
  const quem = a.estado?.atendente?.nome ?? 'A equipe';
  const doSistema = m.de === 'sistema' ? `${mensagemDaqui(m).texto}.` : null;
  mudar({
    novidade: {
      vez: ++novidades,
      id: a.id,
      quem,
      entrou: contam.some((x) => x.aviso === 'entrou' || x.aviso === 'trocou'),
      aqui: ver().naTela === ref,
      texto: doSistema ?? `${quem}: ${m.texto ?? 'mandou uma imagem'}`,
      recado: doSistema ?? `${quem}, do suporte, respondeu.`,
    },
  });
}

function estaDigitando(id: number): void {
  clearTimeout(digitandoAte.get(id));
  digitandoAte.set(
    id,
    setTimeout(() => parouDeDigitar(id), DIGITANDO_NA_TELA),
  );
  if (!ver().digitando[id]) mudar((s) => ({ digitando: { ...s.digitando, [id]: true } }));
}

function parouDeDigitar(id: number): void {
  clearTimeout(digitandoAte.get(id));
  digitandoAte.delete(id);
  if (!ver().digitando[id]) return;
  mudar((s) => {
    const { [id]: _, ...resto } = s.digitando;
    return { digitando: resto };
  });
}

// ------------------------------------------------------------------ ler

/** Sem a linha: o que está na tela vem de tempos em tempos. Com ela, só a presença. */
function consultar(): void {
  const agora = Date.now();
  if (!dono || !naFrente) return;
  const { aqui, atual } = ver();
  if (aqui && agora - aquiEm >= AQUI_A_CADA) dizerQueEstou();
  contarLeituras();
  if (useAoVivo.getState().ligado) return;
  const a = umDe(ver().naTela);
  if (a?.id && (a.falha || (a.lido && daParaEscrever(a)))) void buscar(a.ref);
  else if (aqui) {
    if (agora - inicioEm > INICIO_A_CADA) void lerInicio();
  } else if (agora - agoraEm > (atual ? AGORA_A_CADA : CONFERE_A_CADA)) void lerAgora();
}

/** A linha abriu ou o app voltou: o que aconteceu no intervalo. */
function atualizar(): void {
  if (!dono) return;
  const { naTela, atual, aqui } = ver();
  const a = umDe(naTela);
  if (a?.id) void buscar(a.ref);
  if (!a || a.ref !== atual) void lerAgora();
  if (aqui) void lerInicio();
  mudouALista();
  contarLeituras();
  mandarTudo();
}

export function lerAgora(): Promise<void> {
  lendoAgora ??= lerAgoraDeVez().finally(() => (lendoAgora = null));
  return lendoAgora;
}

async function lerAgoraDeVez(): Promise<void> {
  const saiu = Date.now();
  agoraEm = saiu;
  try {
    const { atual } = await pedir<{ atual: Estado | null }>('/agora');
    porAtual(atual, saiu);
    mudar({ emDia: true });
  } catch {
    // Sem internet, ou o servidor reiniciando: a próxima consulta tenta de novo.
  }
}

function porAtual(e: Estado | null, saiu: number): void {
  const antes = umDe(ver().atual);
  // O que a pessoa acompanhava já terminou (em outro aparelho). O que foi aberto depois desta pergunta continua.
  if (antes?.id && antes.id !== e?.id && bastidor(antes.ref).soubeEm < saiu) {
    mudar({ atual: null });
    if (antes.lido) void buscar(antes.ref);
  }
  if (!e) return;
  reconhecer(e);
  const ref = atendimento(e.id);
  receberEstado(ref, e, saiu);
  acompanhar(ref);
  // A barra contou que há mensagens novas de uma conversa que já está na memória: elas vêm agora.
  const a = umDe(ref);
  if (a?.lido && ultimaDe(a) < e.ultimaSeq) void buscar(ref);
}

export function lerInicio(): Promise<void> {
  lendoInicio ??= lerInicioDeVez().finally(() => (lendoInicio = null));
  return lendoInicio;
}

async function lerInicioDeVez(): Promise<void> {
  const saiu = Date.now();
  inicioEm = saiu;
  try {
    const lido = await pedir<Inicio>('');
    // O assunto de algo que este app não mostra também não aparece.
    const inicio = { ...lido, assuntos: lido.assuntos.filter((a) => !FORA_DO_APP.has(a.icone)) };
    porAtual(inicio.atual, saiu);
    mudar({ inicio: inicioDaqui(inicio), erroDoInicio: null, emDia: true });
  } catch (e) {
    if (!ver().inicio)
      mudar({ erroDoInicio: falhaDe(e, 'Não deu para abrir o Suporte agora. Confira a internet e tente de novo.') });
  }
}

/** Lê o atendimento, ou só o que veio depois do que a tela já tem. Uma busca por vez. */
export function buscar(ref: string): Promise<void> {
  const b = bastidor(ref);
  if (b.buscando) {
    b.buscarDeNovo = true;
    return b.buscando;
  }
  b.buscando = buscarDeVez(ref).finally(() => {
    b.buscando = null;
    if (!b.buscarDeNovo) return;
    b.buscarDeNovo = false;
    void buscar(ref);
  });
  return b.buscando;
}

async function buscarDeVez(ref: string): Promise<void> {
  const a = umDe(ref);
  if (!a?.id) return;
  const saiu = Date.now();
  const jaTinha = ultimaDe(a);
  try {
    const r = await pedir<Conversa>(`/atendimentos/${a.id}`, {
      // Sem a linha, é este pedido que conta para a equipe que a pessoa está aqui.
      busca: { depois: a.lido ? jaTinha : 0, aqui: (ver().naTela === ref && naFrente) || null },
    });
    receber(ref, r, saiu);
    acompanhar(ref);
    const b = bastidor(ref);
    if (a.lido) contarOQueChegou(ref, r.mensagens);
    // O que já estava lá quando a pessoa abriu não é novidade.
    else b.tocouAte = Math.max(b.tocouAte, r.estado.ultimaSeq);
    // Chegou uma pela linha enquanto esta resposta vinha: ela já não a trouxe.
    if (r.estado.ultimaSeq < (umDe(ref)?.estado?.ultimaSeq ?? 0)) b.buscarDeNovo = true;
  } catch (e) {
    if (situacaoDe(e) === 404) mexer(ref, { sumiu: true });
    else if (!umDe(ref)?.lido)
      mexer(ref, { falha: falhaDe(e, 'Não deu para abrir a conversa agora. Confira a internet e tente de novo.') });
  }
}

// ------------------------------------------------------------------ meus atendimentos

export async function lerLista(): Promise<void> {
  const vez = ++lendoLista;
  mudar({ erroDaLista: null });
  try {
    const r = await pedir<Lista>('/atendimentos');
    if (vez !== lendoLista) return;
    mudar((s) => {
      // Os mais antigos que a pessoa já tinha pedido continuam embaixo (o aberto, no alto, pode ter o número menor de todos).
      const ultimo = r.temMais ? (r.atendimentos.at(-1)?.id ?? 0) : 0;
      const antigos = s.lista?.filter((x) => x.id < ultimo && x.situacao === 'encerrado') ?? [];
      return { lista: juntarResumos(r.atendimentos, antigos), temMais: antigos.length ? s.temMais : r.temMais };
    });
  } catch (e) {
    if (vez === lendoLista && !ver().lista)
      mudar({
        erroDaLista: falhaDe(e, 'Não deu para buscar os seus atendimentos. Confira a internet e tente de novo.'),
      });
  }
}

export async function lerMaisDaLista(): Promise<Falha> {
  const ultimo = ver().lista?.at(-1);
  if (!ultimo) return null;
  try {
    const r = await pedir<Lista>('/atendimentos', { busca: { antes: ultimo.id } });
    mudar((s) => ({ lista: juntarResumos(s.lista ?? [], r.atendimentos), temMais: r.temMais }));
    return null;
  } catch (e) {
    return falhaDe(e, 'Não deu para buscar os mais antigos. Tente de novo.');
  }
}

/** As linhas de antes e as que vêm depois delas, sem repetir. */
function juntarResumos(primeiros: readonly Resumo[], depois: readonly Resumo[]): Resumo[] {
  const tem = new Set(primeiros.map((x) => x.id));
  return [...primeiros, ...depois.filter((x) => !tem.has(x.id))];
}

function mudouALista(): void {
  if (!ver().lista) return;
  clearTimeout(esperaDaLista);
  esperaDaLista = setTimeout(() => void lerLista(), 600);
}

const naLista = (id: number, parte: Partial<Resumo>) =>
  mudar((s) => ({ lista: s.lista?.map((x) => (x.id === id ? { ...x, ...parte } : x)) ?? null }));

// ------------------------------------------------------------------ escrever

function prepararSaida({ texto, imagem }: Envio): Saindo[] {
  const comum = { em: new Date().toISOString(), estado: 'enviando' as const, falha: null };
  const saindo: Saindo[] = [];
  if (texto) saindo.push({ ...comum, chave: chaveNova(), texto, imagem: null });
  if (imagem) {
    const chave = chaveNova();
    const guardada = guardarImagem(chave, imagem);
    imagensDaqui.set(chave, guardada.uri);
    saindo.push({ ...comum, chave, texto: null, imagem: guardada });
  }
  return saindo;
}

/**
 * A primeira mensagem abre o atendimento. A conversa aparece na hora, com ela saindo. Falso: o app abriu sem internet e ainda
 * não sabe de quem é a conta, e o texto continua no campo.
 */
export function comecar(envio: Envio, assunto: number | null, contexto: ContextoDoPedido | null): boolean {
  if (!dono) return false;
  const saindo = prepararSaida(envio);
  if (!saindo.length) return false;
  const ref = `novo-${saindo[0].chave}`;
  aberturas.set(ref, { chave: chaveNova(), assunto, texto: null, imagem: false, contexto });
  mudar((s) => ({
    atendimentos: { ...s.atendimentos, [ref]: { ...atendimentoNovo(ref), saindo } },
    atual: ref,
  }));
  gravarArquivo();
  apagarRascunho(dono, rascunhoDe(null));
  void mandar(ref);
  return true;
}

/** O que abre o atendimento é a primeira que ainda vai sair: um texto vai no próprio pedido, uma imagem vai logo depois dele. */
function pedidoDeAbrir(a: Atendimento, primeira: Saindo): Abrir {
  const pedido = aberturas.get(a.ref) ?? {
    chave: chaveNova(),
    assunto: null,
    texto: null,
    imagem: false,
    contexto: null,
  };
  return primeira.texto === null
    ? { ...pedido, imagem: true }
    : { ...pedido, chave: primeira.chave, texto: primeira.texto };
}

/** Manda na conversa: aparece na hora, "Enviando", e sai na ordem em que foi escrita. */
export function enviar(ref: string, envio: Envio): void {
  const a = umDe(ref);
  const saindo = prepararSaida(envio);
  if (!a || !saindo.length) return;
  mexer(ref, { saindo: [...a.saindo.map(deNovo), ...saindo] });
  gravarArquivo();
  void mandar(ref);
}

export function tentarDeNovo(ref: string): void {
  const a = umDe(ref);
  if (!a) return;
  mexer(ref, { saindo: a.saindo.map(deNovo) });
  gravarArquivo();
  void mandar(ref);
}

/** Desistiu de uma que não saiu. Se era a primeira de todas, a tela volta para o começo com o texto no campo. */
export function descartar(ref: string, chave: string): void {
  const a = umDe(ref);
  if (!a || !dono) return;
  const m = a.saindo.find((x) => x.chave === chave);
  const saindo = a.saindo.filter((x) => x.chave !== chave);
  mexer(ref, { saindo });
  if (!a.id && !saindo.length) {
    const texto = [m?.texto, rascunhoDoSuporte(a)].filter(Boolean).join('\n\n');
    apagarRascunho(dono, rascunhoDe(a));
    if (texto) guardarRascunho(dono, rascunhoDe(null), texto);
    aberturas.delete(ref);
    mudar((s) => {
      const { [ref]: _, ...resto } = s.atendimentos;
      return { atendimentos: resto, atual: s.atual === ref ? null : s.atual };
    });
  }
  gravarArquivo();
}

/** Manda o que espera neste atendimento, uma de cada vez, na ordem em que a pessoa escreveu. */
async function mandar(ref: string): Promise<void> {
  const b = bastidor(ref);
  if (b.mandando) return;
  b.mandando = true;
  const minha = vida;
  try {
    for (;;) {
      const a = umDe(ref);
      const m = a?.saindo.find((x) => x.estado !== 'falhou');
      if (minha !== vida || !a || !m) return;
      if (Date.now() - Date.parse(m.em) > VALE_POR) {
        naoSaiu(ref, (x) => x.chave === m.chave, ESPEROU_DEMAIS);
        continue;
      }
      if (m.estado !== 'enviando') marcar(ref, (x) => x.chave === m.chave, 'enviando');
      const envio = new AbortController();
      b.noAr = envio;
      try {
        const saiu = Date.now();
        let r: Conversa;
        if (a.id) {
          r = await mandarUma(a, m, envio.signal);
          receber(ref, r, saiu);
          // A resposta traz a mensagem. Se ela não veio (já tinha chegado antes), sai daqui do mesmo jeito.
          tirar(ref, m.chave);
        } else {
          r = await pedir<Conversa>('/atendimentos', {
            metodo: 'POST',
            corpo: pedidoDeAbrir(a, m),
            sinal: envio.signal,
          });
          darNumero(ref, r.estado.id);
          receber(ref, r, saiu);
          // O que já estava nele (aberto em outro aparelho) não acabou de chegar.
          b.tocouAte = Math.max(b.tocouAte, r.estado.ultimaSeq);
          aberturas.delete(ref);
          gravarArquivo();
          mudouALista();
        }
        acompanhar(ref);
        contarOQueChegou(ref, r.mensagens);
        tentativas = 0;
      } catch (e) {
        // A internet trocou de caminho com a mensagem no meio: vai de novo já, pelo novo.
        if (envio.signal.aborted) continue;
        const situacao = situacaoDe(e);
        if (situacao === 429) {
          // Continua "Enviando…": não falta internet, só um instante.
          voltarEm(COM_CALMA);
          return;
        }
        if (!foraDoAr(e) && (passageiro(e) || situacao === 401)) {
          marcar(ref, (x) => x.estado === 'enviando', 'esperando');
          voltarEm(ESPERAS[Math.min(tentativas++, ESPERAS.length - 1)]);
          return;
        }
        // Uma imagem que o servidor não quis não segura o resto; a conversa encerrada, sim.
        const soEla = situacao === 422 && !!a.id;
        naoSaiu(ref, (x) => !soEla || x.chave === m.chave, falhaDe(e, 'Não deu para enviar agora. Tente de novo.'));
        if (situacao === 409) void buscar(ref);
        // O Suporte pode ter saído do ar enquanto ela escrevia: a tela de começar precisa saber.
        if (!a.id) void lerInicio();
        if (!soEla) return;
      } finally {
        b.noAr = null;
      }
    }
  } finally {
    b.mandando = false;
  }
}

async function mandarUma(a: Atendimento, m: Saindo, sinal: AbortSignal): Promise<Conversa> {
  const depois = ultimaDe(a);
  if (!m.imagem)
    return pedir(`/atendimentos/${a.id}/mensagens`, {
      metodo: 'POST',
      corpo: { chave: m.chave, texto: m.texto },
      busca: { depois },
      sinal,
    });
  const formulario = new FormData();
  formulario.append('arquivo', await arquivoParaEnvio(m.imagem.uri), 'imagem.jpg');
  return pedir(`/atendimentos/${a.id}/imagens`, {
    metodo: 'POST',
    formulario,
    busca: { depois, chave: m.chave },
    limite: DEMORA_DA_IMAGEM,
    sinal,
  });
}

function marcar(ref: string, quais: (m: Saindo) => boolean, estado: 'enviando' | 'esperando'): void {
  const a = umDe(ref);
  if (a) mexer(ref, { saindo: a.saindo.map((m) => (quais(m) ? { ...m, estado, falha: null } : m)) });
}

function naoSaiu(ref: string, quais: (m: Saindo) => boolean, falha: string): void {
  const a = umDe(ref);
  if (!a) return;
  mexer(ref, {
    saindo: a.saindo.map((m) => (m.estado !== 'falhou' && quais(m) ? { ...m, estado: 'falhou' as const, falha } : m)),
  });
  gravarArquivo();
}

function tirar(ref: string, chave: string): void {
  const a = umDe(ref);
  if (!a?.saindo.some((m) => m.chave === chave)) return;
  mexer(ref, { saindo: a.saindo.filter((m) => m.chave !== chave) });
  gravarArquivo();
}

function voltarEm(ms: number): void {
  clearTimeout(volta);
  volta = setTimeout(mandarTudo, ms);
}

/** A linha voltou (ou o app, ou a hora marcada): manda o que esperava. */
function mandarTudo(): void {
  clearTimeout(volta);
  for (const a of Object.values(ver().atendimentos))
    if (a.saindo.some((m) => m.estado !== 'falhou')) void mandar(a.ref);
}

/** A internet voltou ou trocou de caminho: solta o que ficou preso no de antes, manda tudo já e vê o que mudou. */
export function suporteComRedeNova(): void {
  tentativas = 0;
  bastidores.forEach((b) => b.noAr?.abort());
  pararLeituras();
  atualizar();
}

const deNovo = (m: Saindo): Saindo =>
  m.estado === 'falhou' ? { ...m, em: new Date().toISOString(), estado: 'enviando', falha: null } : m;

/** Você está escrevendo: conta para quem atende, no máximo uma vez a cada 3 s. */
export function escrevendoAoSuporte(ref: string): void {
  const agora = Date.now();
  if (agora - digiteiEm < DIGITANDO_A_CADA || umDe(ref)?.estado?.situacao !== 'conversa') return;
  digiteiEm = agora;
  dizer?.({ t: 'suporte-digitando' });
}

/** A pessoa viu até esta mensagem (a tela só chama com ela à vista e o app na frente). */
export function leuNoSuporte(ref: string, ate: number): void {
  const a = umDe(ref);
  const e = a?.estado;
  if (!a?.id || !e || ate <= Math.max(e.lidaPorMim, bastidor(ref).contouAte)) return;
  const faltam = a.mensagens.filter((m) => m.seq > ate && m.de === 'equipe').length;
  mexer(ref, { estado: { ...e, novas: Math.min(e.novas, faltam), lidaPorMim: ate } });
  void contarQueLeu(ref, a.id, ate);
}

async function contarQueLeu(ref: string, id: number, ate: number): Promise<void> {
  const b = bastidor(ref);
  b.contouAte = ate;
  b.porContar = 0;
  const saiu = Date.now();
  try {
    const novo = await pedir<Estado>(`/atendimentos/${id}/leitura`, { metodo: 'PUT', corpo: { ate } });
    receberEstado(ref, novo, saiu);
    acompanhar(ref);
    naLista(novo.id, { novas: novo.novas });
  } catch (e) {
    b.contouAte = 0;
    // A internet caiu bem na hora em que ela leu: quem atende fica sabendo quando voltar.
    if (passageiro(e) || situacaoDe(e) === 429) b.porContar = ate;
  }
}

/** As leituras que não tinham chegado ao servidor vão agora. */
function contarLeituras(): void {
  bastidores.forEach((b, ref) => {
    const id = umDe(ref)?.id;
    if (b.porContar && id) void contarQueLeu(ref, id, b.porContar);
  });
}

// ------------------------------------------------------------------ terminar, continuar e avaliar

/** A resposta ao "Resolveu?". */
export const responderResolveu = (ref: string, sim: boolean): Promise<Falha> =>
  agir(ref, sim ? 'resolveu' : 'ainda-nao', 'resolveu', { sim });

export const encerrar = (ref: string, resolveu: boolean | null): Promise<Falha> =>
  agir(ref, 'encerrar', 'encerrar', { resolveu });

/** "Continuar a conversa": volta com tudo o que já foi dito, e o que não tinha saído sai agora. */
export async function reabrir(ref: string): Promise<Falha> {
  const falha = await agir(ref, 'reabrir', 'reabrir');
  if (falha === null && umDe(ref)?.saindo.length) tentarDeNovo(ref);
  return falha;
}

async function agir(ref: string, nome: string, caminho: string, corpo?: unknown): Promise<Falha> {
  const a = umDe(ref);
  if (!a?.id || a.fazendo) return null;
  mexer(ref, { fazendo: nome });
  const saiu = Date.now();
  try {
    const r = await pedir<Conversa>(`/atendimentos/${a.id}/${caminho}`, {
      metodo: 'POST',
      corpo,
      busca: { depois: ultimaDe(a) },
    });
    receber(ref, r, saiu);
    acompanhar(ref);
    contarOQueChegou(ref, r.mensagens);
    mudouALista();
    if (ver().inicio) void lerInicio();
    return null;
  } catch (e) {
    if (situacaoDe(e) === 409) void buscar(ref);
    return falhaDe(e, 'Não deu para fazer isso agora. Confira a internet e tente de novo.');
  } finally {
    mexer(ref, { fazendo: null });
  }
}

/** A nota, o "resolveu?" e o comentário vão um de cada vez: o que não vai fica como estava. */
export async function avaliar(
  ref: string,
  corpo: { nota?: number; resolveu?: Resolveu; comentario?: string },
): Promise<Falha> {
  const a = umDe(ref);
  if (!a?.id) return null;
  const saiu = Date.now();
  try {
    const e = await pedir<Estado>(`/atendimentos/${a.id}/avaliacao`, { metodo: 'PUT', corpo });
    receberEstado(ref, e, saiu);
    acompanhar(ref);
    naLista(e.id, { nota: e.avaliacao?.nota ?? null });
    return null;
  } catch (e) {
    return falhaDe(e, 'Não deu para enviar agora. Confira a internet e tente de novo.');
  }
}

export async function mandarCopia(ref: string): Promise<Falha> {
  const a = umDe(ref);
  if (!a?.id) return null;
  try {
    await pedir(`/atendimentos/${a.id}/copia`, { metodo: 'POST' });
    return null;
  } catch (e) {
    return falhaDe(e, 'Não deu para mandar a cópia agora. Tente de novo daqui a pouco.');
  }
}

// ------------------------------------------------------------------ o que foi escrito e ainda não saiu

/** O campo de começar, o de um que ainda está sendo aberto (pela ref) ou o de um que já tem número. */
const rascunhoDe = (a: Atendimento | null): string => `suporte|${a ? a.id || a.ref : 'novo'}`;

/** O texto que a pessoa deixou no campo. a nulo: o de começar. */
export const rascunhoDoSuporte = (a: Atendimento | null): string => (dono ? lerRascunho(dono, rascunhoDe(a)) : '');

export function guardarNoSuporte(a: Atendimento | null, texto: string): void {
  if (dono) guardarRascunho(dono, rascunhoDe(a), texto);
}

/** O comentário da avaliação que ela começou a escrever e ainda não enviou. */
export const comentarioGuardado = (a: Atendimento): string => (dono ? lerRascunho(dono, `comentario|${a.id}`) : '');
export function guardarComentario(a: Atendimento, texto: string): void {
  if (dono) guardarRascunho(dono, `comentario|${a.id}`, texto);
}

function levarRascunho(de: string, para: string): void {
  const texto = dono ? lerRascunho(dono, de) : '';
  if (!dono || !texto) return;
  guardarRascunho(dono, para, [lerRascunho(dono, para), texto].filter(Boolean).join('\n\n'));
  apagarRascunho(dono, de);
}

/**
 * O que a pessoa começou a escrever em outra tela espera por ela no campo do Suporte, embaixo do que já estava nele. Falso: não
 * havia o que levar.
 */
export function levarTexto(texto: string): boolean {
  const novo = texto.trim();
  if (!dono || !novo) return false;
  const atual = atualDe(ver());
  const a = atual && daParaEscrever(atual) ? atual : null;
  const escrito = rascunhoDoSuporte(a).trim();
  if (!escrito.includes(novo)) guardarNoSuporte(a, escrito ? `${escrito}\n\n${novo}` : novo);
  return true;
}

/** Uma linha do arquivo: o que um atendimento ainda tem para mandar. */
interface NoArquivo {
  dono: string;
  ref: string;
  id: number;
  /** O pedido que o abre, enquanto ele não tem número. */
  abrir: Abrir | null;
  saindo: Saindo[];
}

function lerArquivo(): NoArquivo[] {
  try {
    const arquivo = naWeb ? null : new File(Paths.document, ARQUIVO);
    const texto = naWeb ? globalThis.localStorage?.getItem(ARQUIVO) : arquivo?.exists ? arquivo.textSync() : null;
    const itens: unknown = texto ? JSON.parse(texto) : [];
    return Array.isArray(itens) ? (itens as NoArquivo[]) : [];
  } catch {
    return [];
  }
}

const arquivoDaImagem = (chave: string) => new File(Paths.document, PASTA, `${chave}.jpg`);

/** A imagem escolhida sai do cache e fica guardada até a próxima vez que o app abrir. */
function guardarImagem(chave: string, imagem: ImagemPronta): ImagemPronta {
  if (naWeb) return imagem;
  try {
    const pasta = new Directory(Paths.document, PASTA);
    if (!pasta.exists) pasta.create();
    const guardada = arquivoDaImagem(chave);
    new File(imagem.uri).moveSync(guardada);
    return { ...imagem, uri: guardada.uri };
  } catch {
    return imagem;
  }
}

/** O que esperava no arquivo volta a esperar. Uma imagem que não está mais no aparelho não tem o que mandar. */
function deVolta(m: Saindo): Saindo[] {
  const parada: Saindo = m.estado === 'enviando' ? { ...m, estado: 'esperando' } : m;
  if (!m.imagem) return [parada];
  if (naWeb) return [];
  // O endereço muda quando o app é atualizado no iPhone: quem diz onde ela está é a chave.
  const arquivo = arquivoDaImagem(m.chave);
  if (!arquivo.exists) return [];
  imagensDaqui.set(m.chave, arquivo.uri);
  return [{ ...parada, imagem: { ...m.imagem, uri: arquivo.uri } }];
}

/** As imagens que já saíram não precisam mais ficar no aparelho: as de lá valem por elas. */
function limparImagens(itens: readonly NoArquivo[]): void {
  if (naWeb) return;
  try {
    const pasta = new Directory(Paths.document, PASTA);
    if (!pasta.exists) return;
    const ficam = new Set(itens.flatMap((i) => i.saindo.map((m) => `${m.chave}.jpg`)));
    for (const f of pasta.list()) if (!ficam.has(f.name)) f.delete();
  } catch {
    // Na próxima vez que o app abrir.
  }
}

function escreverArquivo(itens: NoArquivo[]): void {
  try {
    const texto = JSON.stringify(itens);
    if (naWeb) globalThis.localStorage?.setItem(ARQUIVO, texto);
    else new File(Paths.document, ARQUIVO).writeSync(texto);
  } catch (e) {
    if (__DEV__) console.warn('A mensagem ao Suporte não foi guardada no aparelho:', (e as Error)?.message);
  }
}

function gravarArquivo(): void {
  if (!dono) return;
  const quem = dono;
  escreverArquivo([
    ...deOutros,
    ...Object.values(ver().atendimentos)
      .filter((a) => a.saindo.length)
      .map((a) => ({
        dono: quem,
        ref: a.ref,
        id: a.id,
        abrir: a.id ? null : (aberturas.get(a.ref) ?? null),
        saindo: [...a.saindo],
      })),
  ]);
}
