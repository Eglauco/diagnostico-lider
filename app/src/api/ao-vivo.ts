import { create } from 'zustand';

import { DIGITANDO_A_CADA, DIGITANDO_POR } from '@/dominio/mensagens';

/**
 * O que a linha aberta com o servidor (tempo-real.ts) conta para as telas: se ela está de pé e quem está digitando. Sem
 * ela (no navegador ou com a rede ruim), as telas perguntam ao servidor de tempos em tempos.
 */
interface AoVivo {
  ligado: boolean;
  /** Os códigos de quem está digitando para mim agora. */
  digitando: Record<string, true>;
}

export const useAoVivo = create<AoVivo>(() => ({ ligado: false, digitando: {} }));

const paradas = new Map<string, ReturnType<typeof setTimeout>>();

/** A pessoa parou (ou a mensagem dela chegou): o "digitando…" some. */
export function parouDeDigitar(codigo: string): void {
  clearTimeout(paradas.get(codigo));
  paradas.delete(codigo);
  if (!useAoVivo.getState().digitando[codigo]) return;
  useAoVivo.setState((e) => ({
    digitando: Object.fromEntries(Object.entries(e.digitando).filter(([c]) => c !== codigo)),
  }));
}

/** Avisou que está digitando: vale por 6 segundos, e cada aviso novo conta de novo. */
export function estaDigitando(codigo: string): void {
  clearTimeout(paradas.get(codigo));
  paradas.set(
    codigo,
    setTimeout(() => parouDeDigitar(codigo), DIGITANDO_POR),
  );
  if (!useAoVivo.getState().digitando[codigo])
    useAoVivo.setState((e) => ({ digitando: { ...e.digitando, [codigo]: true } }));
}

export function ninguemDigitando(): void {
  paradas.forEach(clearTimeout);
  paradas.clear();
  useAoVivo.setState({ digitando: {} });
}

// ------------------------------------------------------------------ contar que eu estou digitando

let mandar: ((codigo: string) => void) | null = null;
const ultimos = new Map<string, number>();

/** A linha aberta diz como mandar (nula quando ela cai). */
export function usarLinha(novo: ((codigo: string) => void) | null): void {
  mandar = novo;
}

/** Estou escrevendo para esta pessoa: no máximo um aviso a cada 3 segundos, e só com a linha de pé. */
export function avisarQueDigito(codigo: string): void {
  const agora = Date.now();
  if (!mandar || agora - (ultimos.get(codigo) ?? 0) < DIGITANDO_A_CADA) return;
  ultimos.set(codigo, agora);
  mandar(codigo);
}
