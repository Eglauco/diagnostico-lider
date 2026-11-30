/**
 * A apresentação (na TV) e as notas do apresentador (no notebook) andam juntas pelo
 * BroadcastChannel: as duas janelas são do mesmo navegador e do mesmo endereço, então nada passa
 * pelo servidor. Quem troca de tela avisa a outra.
 */
export type MensagemApresentacao =
  /** Foi para a tela (0 = a primeira). */
  | { tipo: 'ir'; indice: number }
  | { tipo: 'escuro'; ativo: boolean }
  /** As notas abriram e perguntam onde a apresentação está. */
  | { tipo: 'oi' }
  | { tipo: 'estado'; indice: number; escuro: boolean; inicio: number }
  /** A apresentação fechou. */
  | { tipo: 'fim' };

export const temCanal = () => typeof BroadcastChannel !== 'undefined';

export function abrirCanal(empresaId: number, aoReceber: (m: MensagemApresentacao) => void): { enviar: (m: MensagemApresentacao) => void; fechar: () => void } {
  if (!temCanal()) return { enviar: () => undefined, fechar: () => undefined };
  const canal = new BroadcastChannel(`diagnostico-lider:apresentacao:${empresaId}`);
  canal.onmessage = (e: MessageEvent<MensagemApresentacao>) => aoReceber(e.data);
  return {
    enviar: (m) => {
      try {
        canal.postMessage(m);
      } catch {
        /* a outra janela fechou no meio: segue sem ela */
      }
    },
    fechar: () => canal.close(),
  };
}

/** O que muda a tela, igual nas duas janelas (o passador manda PageDown/PageUp ou as setas). */
export function comandoDaTecla(e: KeyboardEvent): 'proxima' | 'anterior' | 'primeira' | 'ultima' | 'escuro' | 'tela-cheia' | 'todas' | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const alvo = e.target as HTMLElement | null;
  const emBotao = !!alvo?.closest('button, a, input, textarea, select');
  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowDown':
    case 'PageDown':
    case 'n':
    case 'N':
      return 'proxima';
    case ' ':
    case 'Enter':
      return emBotao ? null : 'proxima';
    case 'ArrowLeft':
    case 'ArrowUp':
    case 'PageUp':
    case 'Backspace':
    case 'p':
    case 'P':
      return 'anterior';
    case 'Home':
      return 'primeira';
    case 'End':
      return 'ultima';
    case 'b':
    case 'B':
    case '.':
      return 'escuro';
    case 'f':
    case 'F':
    case 'F5':
      return 'tela-cheia';
    case 'g':
    case 'G':
      return 'todas';
    default:
      return null;
  }
}

/** Mantém a tela do notebook acesa durante a reunião (onde o navegador deixa). */
export async function manterTelaAcesa(): Promise<{ soltar: () => void } | null> {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(tipo: 'screen'): Promise<{ release(): Promise<void> }> } };
    if (!nav.wakeLock) return null;
    const trava = await nav.wakeLock.request('screen');
    return { soltar: () => void trava.release().catch(() => undefined) };
  } catch {
    return null;
  }
}
