import { useEffect, useEffectEvent, type RefObject } from 'react';

/**
 * As abas e a conversa entre a barra (que flutua sobre as telas, desenhada na raiz) e cada tela: tocar de novo
 * na aba atual sobe a tela ao topo, e abrir a Buscar pela barra já põe o teclado de pé, como nos apps de vídeo.
 */
export type Aba = 'index' | 'clipes' | 'comunidade' | 'buscar' | 'jornada';

const ouvintes = new Map<Aba, Set<() => void>>();
let focoPedido = false;

export function tocarNaAbaAtual(aba: Aba): void {
  ouvintes.get(aba)?.forEach((ouvir) => ouvir());
}

/** A Buscar foi aberta pela barra: a próxima vez que a tela aparecer, o campo ganha o foco. */
export function pedirFocoDaBusca(): void {
  focoPedido = true;
}

export function atenderFocoDaBusca(): boolean {
  const pedido = focoPedido;
  focoPedido = false;
  return pedido;
}

export function useToqueNaAbaAtual(aba: Aba, acao: () => void): void {
  const ouvir = useEffectEvent(acao);
  useEffect(() => {
    const deUm = () => ouvir();
    const daAba = ouvintes.get(aba) ?? new Set();
    daAba.add(deUm);
    ouvintes.set(aba, daAba);
    return () => void daAba.delete(deUm);
  }, [aba]);
}

interface Rolavel {
  scrollTo?: (opcoes: { y: number; animated: boolean }) => void;
  scrollToOffset?: (opcoes: { offset: number; animated: boolean }) => void;
}

/** Tocar na aba em que a pessoa já está leva a lista (ou a rolagem) de volta ao topo. */
export function useSubirAoTocarNaAba(aba: Aba, lista: RefObject<unknown>): void {
  useToqueNaAbaAtual(aba, () => {
    const alvo = lista.current as Rolavel | null;
    if (alvo?.scrollToOffset) alvo.scrollToOffset({ offset: 0, animated: true });
    else alvo?.scrollTo?.({ y: 0, animated: true });
  });
}
