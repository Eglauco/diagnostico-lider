/** Quanto da conversa aparece acima do que a faz parar (px). */
const RESPIRO = 72;

/**
 * Até onde uma conversa desce sozinha: o fim, sem passar do começo da primeira mensagem que a pessoa ainda não viu (semVer; nulo:
 * ela já viu todas) nem do que está marcado com data-parar, os cartões do fim. Assim, o que é mais alto que a tela se lê de cima.
 * As Mensagens e o Suporte, do líder e da equipe, seguem esta conta (no app: pararEm, na lista da conversa).
 */
export function ateOndeDesce(caixa: HTMLElement, semVer: number | null): number {
  const paradas = [...caixa.querySelectorAll('[data-parar]')];
  const nova = semVer === null ? null : caixa.querySelector(`[data-seq="${semVer}"]`);
  if (nova) {
    // Com o separador em cima dela, é ele que fica à vista.
    const antes = nova.previousElementSibling;
    paradas.push(antes?.classList.contains('marco') ? antes : nova);
  }
  const alto = caixa.getBoundingClientRect().top - caixa.scrollTop + RESPIRO;
  const fim = caixa.scrollHeight - caixa.clientHeight;
  return Math.max(0, Math.min(fim, ...paradas.map((p) => p.getBoundingClientRect().top - alto)));
}

/** O número da última mensagem que aparece na tela (0: nenhuma). */
export function ultimaNaTela(caixa: HTMLElement): number {
  const fundo = caixa.getBoundingClientRect().bottom - 16;
  const linhas = caixa.querySelectorAll<HTMLElement>('[data-seq]');
  for (let i = linhas.length - 1; i >= 0; i--)
    if (linhas[i].getBoundingClientRect().top < fundo) return Number(linhas[i].dataset['seq']);
  return 0;
}
