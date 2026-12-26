import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef } from 'react';

import { esquecerRascunho, guardarRascunhoNoServidor, lerConversa } from '@/api/mensagens';
import { apagarRascunho, gravarRascunhos, guardarRascunho, lerRascunho, temRascunho } from '@/api/rascunhos';

const PAUSA = 1_200;

const chaveDoRascunho = (codigo: string) => `mensagem:${codigo}`;

/** O que a pessoa começou a escrever para alguém e ainda está só neste aparelho. Vazio: ela apagou o que havia. */
export const rascunhoDaqui = (dono: string, codigo: string): string | undefined =>
  temRascunho(dono, chaveDoRascunho(codigo)) ? lerRascunho(dono, chaveDoRascunho(codigo)) : undefined;

/** Limpou a conversa: o que estava começado também sai (o servidor já apagou o dele). */
export const esquecerRascunhoDaqui = (dono: string, codigo: string) => apagarRascunho(dono, chaveDoRascunho(codigo));

/**
 * O texto que ficou no campo de uma conversa: no aparelho a cada letra e, onde já há conversa, no servidor depois de uma
 * pausa (para continuar em outro aparelho). O do aparelho é o mais novo e ganha.
 */
export function useRascunho(codigo: string, dono: string, doServidor: string | null, comServidor: boolean) {
  const consultas = useQueryClient();
  const chave = chaveDoRascunho(codigo);
  /** O que espera a pausa para ir ao servidor. */
  const espera = useRef<{ texto: string; relogio: ReturnType<typeof setTimeout> } | null>(null);
  const noServidor = useRef(doServidor ?? '');
  const indo = useRef<Promise<void> | null>(null);
  /** Quantas vezes o texto mudou: o que a pessoa escreve depois de enviar não pode ser apagado pelo envio. */
  const escritas = useRef(0);

  /** O texto de agora: o campo pode sair da tela (desliguei, a equipe pausou) e voltar com o que estava nele. */
  const atual = () => rascunhoDaqui(dono, codigo) ?? lerConversa(consultas, codigo)?.rascunho ?? '';

  /** O servidor tem o mesmo texto: a cópia daqui não precisa mais. */
  function soltar(texto: string) {
    if (lerRascunho(dono, chave).trim() === texto.trim()) apagarRascunho(dono, chave);
  }

  function levar() {
    const e = espera.current;
    if (!e) return;
    clearTimeout(e.relogio);
    // Um de cada vez: o de agora não pode chegar ao servidor antes do que ainda está no caminho.
    if (indo.current) {
      void indo.current.then(levar);
      return;
    }
    espera.current = null;
    // Sem a cópia daqui, a conversa foi limpa: o que estava começado saiu junto.
    if (!temRascunho(dono, chave)) return;
    if (e.texto.trim() === noServidor.current.trim()) {
      soltar(e.texto);
      return;
    }
    const ida = guardarRascunhoNoServidor(consultas, codigo, e.texto)
      .then(() => {
        noServidor.current = e.texto;
        soltar(e.texto);
      })
      .catch(() => undefined)
      .finally(() => {
        if (indo.current === ida) indo.current = null;
      });
    indo.current = ida;
  }

  function escreveu(texto: string) {
    escritas.current++;
    guardarRascunho(dono, chave, texto, comServidor);
    if (comServidor) levarDaquiAPouco(texto);
  }

  function levarDaquiAPouco(texto: string) {
    if (espera.current) clearTimeout(espera.current.relogio);
    espera.current = { texto, relogio: setTimeout(levar, PAUSA) };
  }

  /** Enviou: o servidor apaga o rascunho junto com a mensagem. */
  function mandou() {
    if (espera.current) clearTimeout(espera.current.relogio);
    espera.current = null;
    apagarRascunho(dono, chave);
    esquecerRascunho(consultas, codigo);
    noServidor.current = '';
    if (!indo.current) return;
    // Um rascunho que ainda ia no caminho pode chegar depois da mensagem: sai de novo, a não ser que já haja outro texto.
    const ate = escritas.current;
    void indo.current
      .then(async () => {
        if (escritas.current !== ate) return;
        await guardarRascunhoNoServidor(consultas, codigo, '');
        noServidor.current = '';
      })
      .catch(() => undefined);
  }

  // O que ficou só neste aparelho (sem internet, o app fechado antes da hora) vai agora: o site e o app mostram o mesmo.
  const entrar = useEffectEvent(() => {
    if (comServidor && temRascunho(dono, chave)) levarDaquiAPouco(lerRascunho(dono, chave));
  });
  const sair = useEffectEvent(() => {
    levar();
    gravarRascunhos();
  });
  useEffect(() => {
    entrar();
    return () => sair();
  }, []);

  return { atual, escreveu, mandou };
}
