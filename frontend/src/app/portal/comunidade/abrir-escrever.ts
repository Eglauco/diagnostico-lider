import { MANTER_ROLAGEM } from '../../compartilhado/rolagem';

/**
 * O estado da navegação que abre a janela de escrever (?escrever=1, janela-de-escrever.ts). Com ele, fechar a janela
 * volta uma página, como o voltar do celular; sem ele (um link direto), fechar só tira o ?escrever= da URL.
 */

/** Do próprio mural: a página atrás não rola. */
export const ABRIR_ESCREVER = { ...MANTER_ROLAGEM, abriuEscrever: true } as const;
/** De outra página (a conversa, a página do conteúdo): fechar volta para lá. */
export const ABRIR_ESCREVER_DE_FORA = { abriuEscrever: true } as const;
