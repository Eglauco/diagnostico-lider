import * as Application from 'expo-application';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

/**
 * O endereço da API: EXPO_PUBLIC_API_URL (app/.env em desenvolvimento, as variáveis do EAS nos builds); sem ele, o
 * servidor de produção. O site (para a página do player) segue a mesma regra com EXPO_PUBLIC_SITE_URL.
 */
export const API = (process.env.EXPO_PUBLIC_API_URL ?? 'https://app.liderancaadulta.com.br').replace(/\/+$/, '');
export const SITE = (process.env.EXPO_PUBLIC_SITE_URL ?? API).replace(/\/+$/, '');
/** As páginas públicas da marca (os Termos de uso, a política de privacidade): no site dela, fora do sistema. */
export const PAGINAS = process.env.EXPO_PUBLIC_SITE_URL ? SITE : 'https://liderancaadulta.com.br';

/**
 * Uma página do site ou do portal que o app abre no navegador ("/termos", "/portal-lider/…"). O "no-app" tira dela os caminhos para o
 * resto do portal (frontend/src/index.html): as lojas não deixam um app abrir uma página que acabe num pagamento fora delas.
 */
export function enderecoDaPagina(caminho: string, origem = SITE): string {
  const [semAncora, ancora] = caminho.split('#');
  return `${origem}${semAncora}${semAncora.includes('?') ? '&' : '?'}no-app${ancora ? `#${ancora}` : ''}`;
}

/** O erro que a tela mostra: a mensagem do servidor (o "detail" do problem+json) ou uma explicação do que houve. */
export class ErroDaApi extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
    /** O campo do formulário que o servidor apontou (senhaAtual, novaSenha…). */
    readonly campo?: string,
    /** Todos os campos com erro e a mensagem de cada um (os 422 com mais de um campo, como o endereço). */
    readonly campos: Record<string, string> = {},
    /** O código do conflito (os 409 da Loja: sem-saldo, acabou, limite…). */
    readonly codigo?: string,
  ) {
    super(mensagem);
    this.name = 'ErroDaApi';
  }
}

/** Sem rede ou com o servidor fora: vale tentar de novo com o mesmo pedido. O resto (403, 409, 422) é recusa. */
export const passageiro = (e: unknown): boolean =>
  !(e instanceof ErroDaApi) || e.status === 0 || e.status === 408 || e.status >= 500;

// Os Samsung dizem um código interno no lugar de "Android" (Device.osName).
const SISTEMA = Platform.OS === 'android' ? 'Android' : Device.osName;

/**
 * O que identifica o app em cada chamada (o servidor guarda o aparelho na lista de acessos): "SM-X205, Android 14". Só
 * letras sem acento, números e sinais simples: no Android, um cabeçalho com outro caractere (até o "·") derruba a
 * chamada antes de sair, e a tela diz que não há internet.
 */
export const APARELHO = [
  Device.modelName ?? (Platform.OS === 'web' ? 'Navegador' : 'Celular'),
  SISTEMA && Device.osVersion ? `${SISTEMA} ${Device.osVersion}` : null,
]
  .filter(Boolean)
  .join(', ')
  .normalize('NFD')
  .replace(/[^\x20-\x7E]/g, '');

export const VERSAO = Application.nativeApplicationVersion ?? '1.0.0';

const CABECALHOS_DO_APP: Record<string, string> = {
  'X-App-Versao': VERSAO,
  'X-App-Plataforma': Platform.OS,
  'X-App-Aparelho': APARELHO.slice(0, 100),
};

type Ouvintes = {
  /** O servidor mandou um token novo (depois de trocar a senha): o app guarda no cofre. */
  tokenNovo?: (token: string) => void;
  /** O token não vale mais (saiu em outro lugar, trocou a senha, 180 dias sem usar): volta para a entrada. */
  semAcesso?: () => void;
};

let token: string | null = null;
let ouvintes: Ouvintes = {};

export function usarToken(novo: string | null): void {
  token = novo;
}

export function ouvir(novos: Ouvintes): void {
  ouvintes = novos;
}

/** A sessão voltou sem ninguém (/api/portal/sessao responde 200, com a pessoa nula): é a mesma coisa que um 401. */
export const perdeuOAcesso = (): void => ouvintes.semAcesso?.();

const SEM_REDE = 'Sem conexão com a internet. Confira a rede e tente de novo.';

/** Quanto o relógio do servidor está à frente do deste aparelho (ms), pela hora que vem em cada resposta. */
let adiantado = 0;
/** Até aqui, a diferença é só o tempo que a resposta levou. */
const FOLGA_DO_RELOGIO = 5_000;

function acertarORelogio(hora: string | null): void {
  const diferenca = Date.parse(hora ?? '') - Date.now();
  if (!Number.isNaN(diferenca)) adiantado = Math.abs(diferenca) > FOLGA_DO_RELOGIO ? diferenca : 0;
}

/** Que horas são para o servidor: uma contagem até uma hora dele não depende do relógio do aparelho estar certo. */
export const agoraNoServidor = (): number => Date.now() + adiantado;

/**
 * O tempo máximo de uma chamada. Numa rede que parou sem avisar, o Android a deixaria pendurada para sempre: passou
 * disto, é como estar sem internet. O envio de arquivos tem mais tempo.
 */
const LIMITE = 40_000;
const LIMITE_DOS_ARQUIVOS = 120_000;

export interface Opcoes {
  metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  corpo?: unknown;
  /** Quem chamou desistiu (saiu da tela): a chamada para. */
  sinal?: AbortSignal;
  /** Outro tempo máximo, em milissegundos. */
  limite?: number;
  /** Um envio de arquivos (multipart), no lugar do corpo em JSON. */
  formulario?: FormData;
  /** Os parâmetros do endereço (os nulos e vazios ficam de fora). */
  busca?: Record<string, string | number | boolean | null | undefined>;
}

function comBusca(caminho: string, busca: Opcoes['busca']): string {
  if (!busca) return caminho;
  const partes = Object.entries(busca)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return partes.length ? `${caminho}${caminho.includes('?') ? '&' : '?'}${partes.join('&')}` : caminho;
}

/** Chama a API com o token do aparelho. Devolve o JSON (ou null nas respostas sem corpo). */
export async function api<T>(
  caminho: string,
  { metodo = 'GET', corpo, sinal, formulario, busca, limite = formulario ? LIMITE_DOS_ARQUIVOS : LIMITE }: Opcoes = {},
): Promise<T> {
  const cabecalhos: Record<string, string> = { Accept: 'application/json', ...CABECALHOS_DO_APP };
  // O token deste pedido: se ele trocar no caminho (entrou, saiu, abriu a sessão), a resposta não mexe no novo.
  const usado = token;
  if (usado) cabecalhos.Authorization = `Bearer ${usado}`;
  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';
  const chamada = new AbortController();
  const parar = () => chamada.abort();
  if (sinal?.aborted) parar();
  else sinal?.addEventListener('abort', parar);
  const relogio = setTimeout(parar, limite);
  let resposta: Response;
  let texto: string;
  try {
    resposta = await fetch(API + comBusca(caminho, busca), {
      method: metodo,
      headers: cabecalhos,
      body: formulario ?? (corpo === undefined ? undefined : JSON.stringify(corpo)),
      signal: chamada.signal,
      credentials: 'omit',
    });
    acertarORelogio(resposta.headers.get('Date'));
    const novo = resposta.headers.get('X-Acesso-Portal');
    if (novo && usado && usado === token && novo !== token) {
      token = novo;
      ouvintes.tokenNovo?.(novo);
    }
    if (resposta.status === 401 && usado && usado === token && !caminho.startsWith('/api/app/v1/'))
      ouvintes.semAcesso?.();
    texto = await resposta.text();
  } catch (e) {
    if (sinal?.aborted) throw e;
    if (__DEV__) console.warn(`A chamada ${metodo} ${caminho} não saiu:`, (e as Error)?.message);
    throw new ErroDaApi(0, SEM_REDE);
  } finally {
    clearTimeout(relogio);
    sinal?.removeEventListener('abort', parar);
  }
  const json = texto ? tentarJson(texto) : null;
  if (!resposta.ok)
    throw new ErroDaApi(
      resposta.status,
      mensagemDo(resposta.status, json),
      campoDo(json),
      camposDo(json),
      codigoDo(json),
    );
  return json as T;
}

function tentarJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

function mensagemDo(status: number, json: unknown): string {
  const detalhe = (json as { detail?: unknown } | null)?.detail;
  if (typeof detalhe === 'string' && detalhe.trim()) return detalhe;
  if (status === 429) return 'Muitas tentativas seguidas. Espere um pouco e tente de novo.';
  if (status >= 500) return 'O servidor não respondeu agora. Tente de novo em instantes.';
  if (status === 404) return 'Não encontramos o que você pediu.';
  return 'Não deu certo agora. Tente de novo.';
}

/** O servidor aponta o campo em "campos" ({ senhaAtual: "A senha atual não confere." }). */
function camposDo(json: unknown): Record<string, string> {
  const campos = (json as { campos?: unknown } | null)?.campos;
  if (!campos || typeof campos !== 'object') return {};
  return Object.fromEntries(Object.entries(campos).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
}

function codigoDo(json: unknown): string | undefined {
  const codigo = (json as { codigo?: unknown } | null)?.codigo;
  return typeof codigo === 'string' ? codigo : undefined;
}

function campoDo(json: unknown): string | undefined {
  const campos = (json as { campos?: unknown } | null)?.campos;
  return campos && typeof campos === 'object' ? Object.keys(campos)[0] : undefined;
}

/** O cabeçalho do acesso, para as imagens que só a pessoa conectada vê (a foto de perfil). */
export function cabecalhoDeAcesso(): Record<string, string> | undefined {
  return token ? { Authorization: `Bearer ${token}` } : undefined;
}

/**
 * Uma chave nova (UUID) para o que o servidor confere pela chave no corpo: a tentativa da avaliação mandada de novo
 * não conta duas vezes. Os outros envios (pedido da Loja, post) não têm chave: o que evita o dobro é a tela não deixar
 * tocar de novo enquanto envia.
 */
export function chaveNova(): string {
  return Crypto.randomUUID();
}
