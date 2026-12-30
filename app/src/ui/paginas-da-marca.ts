import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { enderecoDaPagina, PAGINAS } from '@/api/cliente';

import { avisarNoApp } from './recado-do-app';

/** O contato público da marca, o mesmo dos Termos e da política de privacidade. */
export const CONTATO = 'contato@liderancaadulta.com.br';
/** De quem vende: vai na tela dos planos. O mesmo de frontend/src/app/privacidade/responsavel.ts. */
export const CNPJ = '49.725.747/0001-04';

/** O endereço do site, para ler e digitar: no app que não vende os planos, ele nunca é um link (dominio/planos.ts). */
export const ENDERECO_DO_SITE = 'liderancaadulta.com.br';

const abrir = (pagina: string) =>
  void WebBrowser.openBrowserAsync(enderecoDaPagina(pagina, PAGINAS)).catch(() => undefined);

export const abrirTermos = () => abrir('/termos');
export const abrirPrivacidade = () => abrir('/privacidade');

/** Abre o e-mail do aparelho. Sem um aplicativo de e-mail, copia o endereço, para a pessoa escrever de onde quiser. */
export function escreverParaNos(): void {
  Linking.openURL(`mailto:${CONTATO}`).catch(async () => {
    await Clipboard.setStringAsync(CONTATO).catch(() => undefined);
    avisarNoApp({ texto: `Copiamos o endereço: ${CONTATO}` });
  });
}
