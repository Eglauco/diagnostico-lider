import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import type * as Notificacoes from 'expo-notifications';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { fusoDoAparelho } from '@/dominio/mensagens';
import {
  assuntosDe,
  CANAL_DA_NOITE,
  dadosDaNotificacao,
  doAtendimento,
  ehDeConversa,
  podeConvidar,
  registroEmDia,
  type Dispensas,
  type MotivoDoConvite,
  type QuemRecebe,
  type Registro,
} from '@/dominio/push';

import * as cofre from './armazenamento';
import { api, ErroDaApi, VERSAO } from './cliente';

/**
 * O push neste aparelho: a permissão do sistema, o endereço (o token da Expo) e o registro no servidor
 * (/api/portal/push). A biblioteca só é carregada onde funciona: no app instalado (no Expo Go, o Android nem deixa
 * importar) e, em desenvolvimento, no navegador, com uma simulação.
 *
 * O app nunca pede a permissão sozinho: a pessoa toca em "Ativar avisos" no convite (no iPhone, "Continuar") ou liga a chave
 * de Avisos no celular. Com a permissão dada, o registro é conferido ao entrar, ao voltar para o app e quando o sistema troca
 * o token.
 */
export type Suporte = 'sim' | 'expo-go' | 'nao';
export type Permissao = 'lendo' | 'permitida' | 'perguntar' | 'bloqueada';

const naWeb = Platform.OS === 'web';

export const SUPORTE: Suporte = naWeb ? (__DEV__ ? 'sim' : 'nao') : isRunningInExpoGo() ? 'expo-go' : 'sim';

/** A biblioteca (null onde o push não funciona). */
/* eslint-disable @typescript-eslint/no-require-imports */
export const notificacoes: typeof Notificacoes | null =
  SUPORTE !== 'sim' ? null : naWeb ? require('./push-simulado').simulado : require('expo-notifications');
/* eslint-enable @typescript-eslint/no-require-imports */

const CHAVE_DO_REGISTRO = 'push.registro';
const CHAVE_DAS_DISPENSAS = 'push.dispensas';

interface EstadoDoPush {
  permissao: Permissao;
  /** Este celular recebe: a permissão está dada, a pessoa não desligou e o servidor tem o endereço. */
  ligado: boolean;
  /** A pessoa desligou neste celular (o app não convida mais). */
  desligado: boolean;
  ocupado: boolean;
  erro: string | null;
  dispensas: Dispensas | null;
  /** O convite aberto na tela; null sem convite. */
  convite: MotivoDoConvite | null;
}

export const usePush = create<EstadoDoPush>(() => ({
  permissao: 'lendo',
  ligado: false,
  desligado: false,
  ocupado: false,
  erro: null,
  dispensas: null,
  convite: null,
}));

const mudar = usePush.setState;

/** Quem está no app; null fora dele. */
let conta: string | null = null;
/** O mentor tem o canal das perguntas das aulas dele; quem usa as mensagens, os canais delas. */
let recebe: QuemRecebe = { mentor: false, mensagens: false };
/** Muda a cada entrada e saída: o que uma pessoa começou não termina na conta de outra. */
let geracao = 0;
/** Um registro de cada vez (ao abrir, a entrada, a volta ao app e o token chegam quase juntos). */
let fila: Promise<unknown> = Promise.resolve();

function naFila<T>(tarefa: () => Promise<T>): Promise<T> {
  const minha = fila.then(tarefa, tarefa);
  fila = minha.catch(() => undefined);
  return minha;
}

async function lerJson<T>(chave: string): Promise<T | null> {
  try {
    return JSON.parse((await cofre.ler(chave)) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

const vazio = (quem: string): Registro => ({ conta: quem, desligado: false, token: null, fuso: '', versao: '', em: 0 });

async function lerRegistro(quem: string): Promise<Registro> {
  const r = await lerJson<Registro>(CHAVE_DO_REGISTRO);
  return r?.conta === quem ? r : vazio(quem);
}

const gravarRegistro = (r: Registro) => cofre.gravar(CHAVE_DO_REGISTRO, JSON.stringify(r)).catch(() => undefined);

function permissaoDe(n: typeof Notificacoes, p: Notificacoes.NotificationPermissionsStatus): Permissao {
  const ios = p.ios?.status;
  const { AUTHORIZED, PROVISIONAL, EPHEMERAL } = n.IosAuthorizationStatus;
  if (p.granted || ios === AUTHORIZED || ios === PROVISIONAL || ios === EPHEMERAL) return 'permitida';
  return p.canAskAgain ? 'perguntar' : 'bloqueada';
}

/**
 * Os canais do Android, um por assunto. Antes do pedido da permissão: sem canal, o Android 13 não mostra a pergunta. Os das
 * mensagens e do Suporte aparecem por cima da tela; à noite, os dois usam um só, sem som.
 */
async function criarCanais(n: typeof Notificacoes): Promise<void> {
  if (Platform.OS !== 'android') return;
  // Com o aparelho configurado para esconder o conteúdo, a tela bloqueada mostra só que chegou um aviso.
  const lockscreenVisibility = n.AndroidNotificationVisibility.PRIVATE;
  await Promise.all([
    ...assuntosDe(recebe).map((a) =>
      n.setNotificationChannelAsync(a.canal, {
        name: a.nome,
        description: a.descricao,
        importance: a.porCima ? n.AndroidImportance.HIGH : n.AndroidImportance.DEFAULT,
        lockscreenVisibility,
      }),
    ),
    n.setNotificationChannelAsync(CANAL_DA_NOITE.canal, {
      name: CANAL_DA_NOITE.nome,
      description: CANAL_DA_NOITE.descricao,
      importance: n.AndroidImportance.LOW,
      sound: null,
      enableVibrate: false,
      lockscreenVisibility,
    }),
  ]);
}

/** O endereço deste aparelho no serviço da Expo. O projeto vem do app.json (extra.eas.projectId). */
async function lerToken(n: typeof Notificacoes, doSistema?: Notificacoes.DevicePushToken): Promise<string> {
  const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  const { data } = await n.getExpoPushTokenAsync({ projectId, devicePushToken: doSistema });
  return data;
}

/** Deixa o servidor igual a este aparelho: registra, renova ou tira. Lança o erro da rede. */
async function acertar(forcar: boolean, doSistema?: Notificacoes.DevicePushToken): Promise<void> {
  const n = notificacoes;
  const quem = conta;
  const minha = geracao;
  if (!n || !quem) return;
  const permissao = permissaoDe(n, await n.getPermissionsAsync());
  const registro = await lerRegistro(quem);
  if (minha !== geracao) return;
  mudar({ permissao, desligado: registro.desligado });

  if (permissao !== 'permitida' || registro.desligado) {
    mudar({ ligado: false });
    if (registro.token) {
      await api('/api/portal/push/aparelho/desligar', { metodo: 'POST', corpo: { token: registro.token } });
      if (minha === geracao) await gravarRegistro({ ...registro, token: null });
    }
    return;
  }

  const fuso = fusoDoAparelho();
  if (!forcar && !doSistema && registroEmDia(registro, fuso, VERSAO, Date.now())) {
    // Um canal pode ter entrado depois do registro: o das perguntas, para quem acabou de virar mentor.
    await criarCanais(n);
    mudar({ ligado: true, erro: null });
    return;
  }
  // Já registrado e só renovando: se a rede falhar agora, o endereço de antes continua valendo no servidor.
  mudar({ ligado: !!registro.token });
  await criarCanais(n);
  const token = await lerToken(n, doSistema);
  if (minha !== geracao) return;
  await api('/api/portal/push/aparelho', {
    metodo: 'POST',
    corpo: { token, plataforma: Platform.OS === 'ios' ? 'ios' : 'android', fuso, versao: VERSAO },
  });
  if (minha !== geracao) return;
  await gravarRegistro({ conta: quem, desligado: false, token, fuso, versao: VERSAO, em: Date.now() });
  mudar({ ligado: true, erro: null });
}

/** Confere em silêncio: o que falhar fica para a próxima volta ao app. */
export async function conferirPush(forcar = false, doSistema?: Notificacoes.DevicePushToken): Promise<void> {
  try {
    await naFila(() => acertar(forcar, doSistema));
  } catch (e) {
    if (__DEV__) console.warn('Push: o registro deste aparelho ficou para depois:', (e as Error)?.message);
  }
}

// ------------------------------------------------------------------ entrar e sair da conta

export async function entrouNoPush(email: string, quem: QuemRecebe): Promise<void> {
  const mesmo = recebe.mentor === quem.mentor && recebe.mensagens === quem.mensagens;
  if (!notificacoes || (conta === email && mesmo)) return;
  const outraConta = conta !== email;
  conta = email;
  recebe = quem;
  if (!outraConta) return conferirPush();
  geracao++;
  mudar({ dispensas: await lerJson<Dispensas>(CHAVE_DAS_DISPENSAS) });
  await conferirPush();
}

/** Saiu da conta: o servidor já não manda nada para este acesso; aqui, some o que era dela. */
export async function saiuDoPush(): Promise<void> {
  const n = notificacoes;
  const quem = conta;
  conta = null;
  geracao++;
  mudar({ ligado: false, desligado: false, erro: null, convite: null });
  if (!n) return;
  n.clearLastNotificationResponse();
  await Promise.allSettled([n.dismissAllNotificationsAsync(), n.setBadgeCountAsync(0)]);
  if (!quem) return;
  const registro = await lerRegistro(quem);
  if (registro.token) await gravarRegistro({ ...registro, token: null });
}

// ------------------------------------------------------------------ a bandeja do celular

/** Tira da bandeja as notificações que já cumpriram o papel. Se não der, elas ficam lá: a pessoa tira com o dedo. */
async function dispensar(quais: (n: Notificacoes.Notification) => boolean): Promise<void> {
  const n = notificacoes;
  if (!n) return;
  try {
    const naBandeja = await n.getPresentedNotificationsAsync();
    await Promise.all(naBandeja.filter(quais).map((x) => n.dismissNotificationAsync(x.request.identifier)));
  } catch (e) {
    if (__DEV__) console.warn('Push: a bandeja ficou como estava:', (e as Error)?.message);
  }
}

const daConversa = ({ request: r }: Notificacoes.Notification) => ehDeConversa(r.identifier, r.content.data);
const doSuporte = ({ request: r }: Notificacoes.Notification) => doAtendimento(r.identifier, r.content.data);

/** O sino zerou: saem os avisos dele, e as mensagens e o Suporte ficam. */
export const dispensarAvisosDoSino = () => dispensar((n) => !daConversa(n) && doSuporte(n) === null);

/** A pessoa abriu este atendimento (nulo: não há mais nenhum para acompanhar). */
export const dispensarAvisosDoSuporte = (id: number | null) =>
  dispensar((n) => {
    const qual = doSuporte(n);
    return qual !== null && (id === null || qual === id);
  });

/** Não há mais nada por ler nas mensagens. */
export const dispensarAvisosDasMensagens = () => dispensar(daConversa);

/**
 * A pessoa abriu a conversa: saem as notificações dela. As que o Android mostrou sozinho (o app estava fechado) não trazem
 * com quem é a conversa: ali, o nome está no título ou, num pedido, no texto.
 */
export const dispensarAvisosDaConversa = (codigo: string, nome: string) =>
  dispensar((n) => {
    if (!daConversa(n)) return false;
    const { data, title, body } = n.request.content;
    const { conversa } = dadosDaNotificacao(data);
    return conversa ? conversa === codigo : title === nome || !!body?.startsWith(nome);
  });

/** Saiu sem internet: o servidor não soube. O aparelho solta o endereço, e os avisos da conta param aqui mesmo assim. */
export async function soltarEndereco(): Promise<void> {
  await notificacoes?.unregisterForNotificationsAsync().catch(() => undefined);
}

// ------------------------------------------------------------------ ligar, desligar e testar

const SEM_PUSH = 'Não deu para ativar os avisos agora. Confira a conexão e tente de novo.';

/**
 * Liga os avisos neste celular, com a pergunta do sistema quando ela ainda não foi feita. Devolve se ficou ligado; o
 * motivo de não ter ficado vai para o estado (a permissão negada ou o erro).
 */
export async function ligarPush(): Promise<boolean> {
  const n = notificacoes;
  const quem = conta;
  if (!n || !quem) {
    // Sem uma conta não há o que ligar, e o convite do iPhone não tem outro jeito de sair da frente.
    fecharConvite();
    return false;
  }
  if (usePush.getState().ocupado) return false;
  mudar({ ocupado: true, erro: null });
  try {
    await criarCanais(n);
    let permissao = permissaoDe(n, await n.getPermissionsAsync());
    if (permissao === 'perguntar') {
      permissao = permissaoDe(
        n,
        await n.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } }),
      );
    }
    mudar({ permissao });
    if (permissao !== 'permitida') {
      // Negou na pergunta do sistema: vale como um "Agora não".
      dispensarConvite();
      return false;
    }
    await naFila(async () => gravarRegistro({ ...(await lerRegistro(quem)), desligado: false }));
    await naFila(() => acertar(true));
    return usePush.getState().ligado;
  } catch (e) {
    if (__DEV__) console.warn('Push: não ligou:', (e as Error)?.message);
    mudar({ erro: e instanceof ErroDaApi && e.status ? e.message : SEM_PUSH });
    return false;
  } finally {
    mudar({ ocupado: false });
  }
}

/** Desliga neste celular. Sem internet, vale daqui a pouco: o app manda ao servidor na próxima volta. */
export async function desligarPush(): Promise<void> {
  const quem = conta;
  if (!quem) return;
  mudar({ ligado: false, desligado: true, erro: null });
  await naFila(async () => gravarRegistro({ ...(await lerRegistro(quem)), desligado: true }));
  await conferirPush();
}

/** Pede um aviso para conferir se chega aqui. deVerdade: falso com o servidor em desenvolvimento, que não manda nada. */
export async function testarPush(): Promise<{ deVerdade: boolean }> {
  const token = conta ? (await lerRegistro(conta)).token : null;
  if (!token) throw new Error(SEM_PUSH);
  return api<{ deVerdade: boolean }>('/api/portal/push/teste', { metodo: 'POST', corpo: { token } });
}

// ------------------------------------------------------------------ o convite

/** Dá para convidar agora: o sistema ainda não perguntou, a pessoa não desligou e não dispensou há pouco. */
export const convitePossivel = (e: EstadoDoPush, agora: number) =>
  !!notificacoes && e.permissao === 'perguntar' && !e.desligado && podeConvidar(e.dispensas, agora);

/**
 * Convida a ativar os avisos no momento em que eles fazem sentido (publicou, respondeu, perguntou). A espera deixa a
 * tela de trás terminar o que estava mostrando.
 */
export function convidarParaOPush(motivo: MotivoDoConvite, espera = 500): void {
  if (!convitePossivel(usePush.getState(), Date.now())) return;
  const minha = geracao;
  setTimeout(() => {
    if (minha === geracao && convitePossivel(usePush.getState(), Date.now())) mudar({ convite: motivo });
  }, espera);
}

/** "Agora não" (ou fechar): o app espera 30 dias para convidar de novo, no máximo 3 vezes. */
export function dispensarConvite(): void {
  const dispensas = { vezes: (usePush.getState().dispensas?.vezes ?? 0) + 1, em: Date.now() };
  mudar({ convite: null, dispensas });
  void cofre.gravar(CHAVE_DAS_DISPENSAS, JSON.stringify(dispensas)).catch(() => undefined);
}

export const fecharConvite = () => mudar({ convite: null });
