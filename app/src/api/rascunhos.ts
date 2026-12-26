import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

/**
 * O que a pessoa começou a escrever (a resposta do mentor, a pergunta da aula) fica no aparelho até ela enviar: atender
 * uma ligação ou o sistema fechar o app não apaga. Cada rascunho tem o dono (o e-mail da conta): outra pessoa no mesmo
 * celular não vê. No cofre do aparelho não cabe (uma resposta tem até 4.000 caracteres), e o texto não é um segredo.
 */
const NOME = 'rascunhos.json';
const ESPERA_PARA_GRAVAR = 400;

const naWeb = Platform.OS === 'web';

let guardados: Record<string, string> | null = null;
let espera: ReturnType<typeof setTimeout> | undefined;

function ler(): Record<string, string> {
  if (guardados) return guardados;
  try {
    const arquivo = naWeb ? null : new File(Paths.document, NOME);
    const texto = naWeb ? globalThis.localStorage?.getItem(NOME) : arquivo?.exists ? arquivo.textSync() : null;
    guardados = texto ? (JSON.parse(texto) as Record<string, string>) : {};
  } catch {
    guardados = {};
  }
  return guardados;
}

function gravar(): void {
  clearTimeout(espera);
  espera = undefined;
  try {
    const texto = JSON.stringify(guardados ?? {});
    if (naWeb) globalThis.localStorage?.setItem(NOME, texto);
    else new File(Paths.document, NOME).writeSync(texto);
  } catch (e) {
    if (__DEV__) console.warn('O rascunho não foi guardado:', (e as Error)?.message);
  }
}

const chaveDe = (dono: string, chave: string) => `${dono}|${chave}`;

export const lerRascunho = (dono: string, chave: string): string => ler()[chaveDe(dono, chave)] ?? '';

/** Há uma cópia aqui: o texto ou, vazia, a lembrança de que a pessoa o apagou. */
export const temRascunho = (dono: string, chave: string): boolean => chaveDe(dono, chave) in ler();

/**
 * Guarda o texto. Vazio, apaga; com lembrar, anota que a pessoa apagou (quando o servidor também guarda, o texto de antes
 * ainda está lá). Grava depois de uma pausa na escrita.
 */
export function guardarRascunho(dono: string, chave: string, texto: string, lembrar = false): void {
  const todos = ler();
  if (texto.trim() || lembrar) todos[chaveDe(dono, chave)] = texto.trim() ? texto : '';
  else delete todos[chaveDe(dono, chave)];
  clearTimeout(espera);
  espera = setTimeout(gravar, ESPERA_PARA_GRAVAR);
}

/** Enviou: o rascunho sai na hora. */
export function apagarRascunho(dono: string, chave: string): void {
  delete ler()[chaveDe(dono, chave)];
  gravar();
}

/** A conta foi excluída: nada do que ela começou a escrever fica no aparelho. */
export function apagarRascunhosDe(dono: string): void {
  const todos = ler();
  for (const chave of Object.keys(todos)) if (chave.startsWith(chaveDe(dono, ''))) delete todos[chave];
  gravar();
}

/** Saiu da tela ou do app: grava o que esperava. */
export function gravarRascunhos(): void {
  if (espera) gravar();
}
