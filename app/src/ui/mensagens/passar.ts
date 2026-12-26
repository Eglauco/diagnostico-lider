import { create } from 'zustand';

import type { Trecho } from '@/dominio/mensagens';

/**
 * O que uma tela das mensagens entrega à outra sem passar pelo endereço (o texto de uma conversa não vai em URL). Quem
 * recebe pega uma vez só. Para o valor de começo de um formulário: ver ao abrir e limpar logo depois (olhar não muda
 * nada, então o React pode repetir a primeira leitura).
 */
function entrega<T>() {
  let guardado: T | null = null;
  return {
    deixar: (valor: T) => {
      guardado = valor;
    },
    pegar: (): T | null => {
      const valor = guardado;
      guardado = null;
      return valor;
    },
    ver: (): T | null => guardado,
    limpar: () => {
      guardado = null;
    },
  };
}

/** A aula escolhida, para o formulário que pediu (o combinado e os dois olhares). */
export const aulaEscolhida = entrega<Trecho>();

/**
 * O começo de uma mensagem ("Como foi?"), para o campo de uma conversa: a que vai abrir ou a que já está na tela. Com o
 * combinado, a mensagem responde ao cartão dele.
 */
export const useTextoParaOCampo = create<{ codigo: string | null; texto: string; combinado: string | null }>(() => ({
  codigo: null,
  texto: '',
  combinado: null,
}));

/** "Virar combinado": o texto e a aula da mensagem, para o formulário do combinado. */
export const comecoDoCombinado = entrega<{ texto: string; trecho: Trecho | null }>();

/** O que a pessoa procurou nas conversas e quer procurar entre todos os líderes. */
export const nomeParaProcurar = entrega<string>();

/** O que a pessoa contou em "Como foi?" e quer dividir com o mural. */
export const textoParaOMural = entrega<string>();
