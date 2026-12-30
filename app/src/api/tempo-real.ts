import type { QueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';

import type { ContadorDeMensagens, ItemDaLista, Mensagem, SituacaoDaConversa } from '@/dominio/mensagens';
import type { AvisoDoSuporte } from '@/dominio/suporte';

import { estaDigitando, ninguemDigitando, parouDeDigitar, useAoVivo, usarLinha } from './ao-vivo';
import { tentarAgora } from './caixa-de-saida';
import { API, api, cabecalhoDeAcesso, perdeuOAcesso } from './cliente';
import { porEmDia, receberContador, receberLida, receberMudou, relerTudo } from './mensagens';
import { linhaDoSuporte, suporteRecebeu } from './suporte';

/**
 * A linha aberta com o servidor (WebSocket /api/portal/tempo-real) enquanto o app está na frente, uma só para as Mensagens,
 * para o Suporte e para o plano. Ela só avisa: tudo o que grava vai pela API, e o que se perde numa queda vem na volta. O servidor
 * dá sinal a cada 25 s; um minuto de silêncio é queda. No navegador não dá para mandar o cabeçalho do acesso: ali as telas
 * só consultam.
 */
type Aviso =
  | { t: 'oi' }
  | {
      t: 'mudou';
      c: string;
      v: number;
      s: SituacaoDaConversa;
      m: Mensagem | null;
      /** Nula: a conversa saiu da lista. */
      i: ItemDaLista | null;
      n: ContadorDeMensagens;
    }
  | { t: 'lida'; c: string; ate: number; de: 'eu' | 'outra'; i?: ItemDaLista | null; n?: ContadorDeMensagens }
  | { t: 'digitando'; c: string }
  | { t: 'lista' }
  | { t: 'contador'; n: ContadorDeMensagens }
  /** O plano mudou por outro lado: o pagamento passou no site, a equipe abriu tudo. */
  | { t: 'plano' }
  | AvisoDoSuporte;

const SILENCIO = 60_000;
const CONFERE_A_CADA = 10_000;
const PRIMEIRA_VOLTA = 5_000;
const VOLTA_MAXIMA = 30_000;

/** O servidor recusou o acesso (a conta saiu, o token venceu) ou está reiniciando. */
const ACESSO = 1008;
const REINICIOU = 1012;

/** A pessoa abriu mais linhas do que cabem (muitos aparelhos e abas) e esta, a mais antiga, saiu para a nova entrar. */
const LINHAS_DEMAIS = 4008;

/** O WebSocket do React Native aceita os cabeçalhos num terceiro parâmetro, que o tipo do navegador não tem. */
const LinhaComCabecalhos = WebSocket as unknown as new (
  url: string,
  protocolos: null,
  opcoes: { headers: Record<string, string> },
) => WebSocket;

const ENDERECO = `${API.replace(/^http/, 'ws')}/api/portal/tempo-real`;

let consultas: QueryClient | null = null;
let linha: WebSocket | null = null;
let ultimoSinal = 0;
let quedas = 0;
let volta: ReturnType<typeof setTimeout> | undefined;
let vigia: ReturnType<typeof setInterval> | undefined;
/** A linha ficou fora com o app na frente: um aviso pode ter se perdido. */
let ficouFora = false;
let oPlanoMudou: (() => void) | null = null;

/** Quem lê o plano de novo quando ele muda por outro lado (ui/planos/acompanhar.ts). A função devolvida para de ouvir. */
export function quandoOPlanoMudar(fazer: () => void): () => void {
  oPlanoMudou = fazer;
  return () => {
    if (oPlanoMudou === fazer) oPlanoMudou = null;
  };
}

function ouvir(texto: unknown): void {
  if (!consultas || typeof texto !== 'string') return;
  let aviso: Aviso;
  try {
    aviso = JSON.parse(texto) as Aviso;
  } catch {
    return;
  }
  switch (aviso.t) {
    case 'oi':
      if (!useAoVivo.getState().ligado) voltou();
      break;
    case 'mudou':
      if (aviso.m && !aviso.m.minha) parouDeDigitar(aviso.c);
      receberMudou(consultas, aviso.c, aviso.v, aviso.s, aviso.m, aviso.i, aviso.n);
      break;
    case 'lida':
      receberLida(consultas, aviso.c, aviso.ate, aviso.de, aviso.i, aviso.n);
      break;
    case 'digitando':
      estaDigitando(aviso.c);
      break;
    case 'lista':
      relerTudo(consultas);
      break;
    case 'contador':
      receberContador(consultas, aviso.n);
      break;
    case 'plano':
      oPlanoMudou?.();
      break;
    case 'suporte':
    case 'suporte-digitando':
    case 'suporte-ajustes':
      suporteRecebeu(aviso);
      break;
  }
}

/** O que o app conta pela linha (quem digita, quem está com o Suporte aberto). Sem ela, não vai: nada disso se guarda. */
function dizer(aviso: { t: string; c?: string }): void {
  if (linha?.readyState === WebSocket.OPEN) linha.send(JSON.stringify(aviso));
}

/** A linha está de pé: busca o que se perdeu e manda o que esperava. */
function voltou(): void {
  quedas = 0;
  useAoVivo.setState({ ligado: true });
  usarLinha((codigo) => dizer({ t: 'digitando', c: codigo }));
  linhaDoSuporte(dizer);
  if (consultas) porEmDia(consultas);
  tentarAgora();
  if (ficouFora) oPlanoMudou?.();
  ficouFora = false;
}

function abrir(): void {
  clearTimeout(volta);
  const cabecalhos = cabecalhoDeAcesso();
  if (!consultas || linha || !cabecalhos) return;
  const nova = new LinhaComCabecalhos(ENDERECO, null, { headers: cabecalhos });
  linha = nova;
  ultimoSinal = Date.now();
  nova.onmessage = (e) => {
    if (linha !== nova) return;
    ultimoSinal = Date.now();
    ouvir(e.data);
  };
  nova.onclose = (e) => {
    if (linha === nova) caiu(e.code);
  };
  clearInterval(vigia);
  vigia = setInterval(() => {
    if (linha === nova && Date.now() - ultimoSinal > SILENCIO) {
      soltar();
      caiu(0);
    }
  }, CONFERE_A_CADA);
}

/** Fecha sem ouvir mais nada dela. */
function soltar(): void {
  clearInterval(vigia);
  const velha = linha;
  linha = null;
  usarLinha(null);
  linhaDoSuporte(null);
  ninguemDigitando();
  if (useAoVivo.getState().ligado) useAoVivo.setState({ ligado: false });
  try {
    velha?.close(1000);
  } catch {
    // Ainda estava abrindo: o sistema solta sozinho.
  }
}

/** Caiu: a primeira volta é sorteada (muita gente cai junto) e as outras dobram até 30 segundos. */
function caiu(codigo: number): void {
  soltar();
  ficouFora = true;
  // Voltar agora tiraria a linha de outro aparelho, que voltaria e tiraria esta: as telas consultam de tempos em tempos, e
  // a linha volta quando a pessoa voltar para o app.
  if (!consultas || codigo === LINHAS_DEMAIS) return;
  const espera =
    codigo === REINICIOU
      ? Math.random() * 1_000
      : quedas === 0
        ? Math.random() * PRIMEIRA_VOLTA
        : Math.min(VOLTA_MAXIMA, 2_500 * 2 ** quedas) * (0.8 + Math.random() * 0.4);
  quedas++;
  clearTimeout(volta);
  volta = setTimeout(() => {
    if (codigo !== ACESSO) return abrir();
    // Antes de insistir, confere se o acesso ainda vale: sem ele, a pessoa volta para a tela de entrar.
    api<{ pessoa: unknown }>('/api/portal/sessao').then(
      ({ pessoa }) => (pessoa ? abrir() : perdeuOAcesso()),
      () => caiu(0),
    );
  }, espera);
}

/** O app está na frente: abre a linha (sem repetir, se já houver uma). */
export function ligarTempoReal(quais: QueryClient): void {
  consultas = quais;
  if (Platform.OS === 'web') return;
  quedas = 0;
  ficouFora = false;
  if (!linha) abrir();
}

/** A internet voltou ou trocou de caminho: a linha de antes morreu com ela. Abre outra já, sem esperar a hora marcada. */
export function trocarALinha(): void {
  if (!consultas || Platform.OS === 'web') return;
  quedas = 0;
  ficouFora = true;
  soltar();
  abrir();
}

/** O app foi para trás ou a pessoa saiu. */
export function desligarTempoReal(): void {
  consultas = null;
  clearTimeout(volta);
  soltar();
}
