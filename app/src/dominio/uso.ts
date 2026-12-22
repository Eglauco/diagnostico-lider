import { api } from '@/api/cliente';

/**
 * O uso do app para o painel acompanhar o desenvolvimento (como o site, em frontend/src/app/portal/uso-do-portal.ts):
 * o tempo realmente assistido, aula a aula (pular para a frente não conta), e as visitas. O player chama
 * {@link assistindo} a cada sinal do vídeo e {@link parou} quando ele para; as abas chamam {@link presente}.
 */
const AVISAR_A_CADA = 30;
const MAIOR_INTERVALO = 5;
const PRESENCA_A_CADA = 5 * 60_000;

let conteudo: string | null = null;
let aula: string | null = null;
let juntado = 0;
let ultimoSinal: number | null = null;
let ultimoAviso = 0;

function mandar(c: string | null, a: string | null, segundos: number): void {
  ultimoAviso = Date.now();
  api('/api/portal/uso', { metodo: 'POST', corpo: { conteudo: c, aula: a, segundos, aparelho: 'CELULAR' } }).catch(
    () => undefined,
  );
}

function enviar(): void {
  const segundos = Math.floor(juntado);
  if (!conteudo || segundos < 1) return;
  juntado -= segundos;
  mandar(conteudo, aula, Math.min(segundos, 600));
}

/** O vídeo da aula andou (tocando): soma o tempo de verdade desde o sinal anterior. */
export function assistindo(doConteudo: string, daAula: string): void {
  const agora = Date.now();
  if (doConteudo !== conteudo || daAula !== aula) {
    enviar();
    conteudo = doConteudo;
    aula = daAula;
    ultimoSinal = null;
  }
  if (ultimoSinal !== null) juntado += Math.min(MAIOR_INTERVALO, Math.max(0, (agora - ultimoSinal) / 1000));
  ultimoSinal = agora;
  if (juntado >= AVISAR_A_CADA) enviar();
}

/** O vídeo parou (pausou, terminou, trocou de aula, saiu do player, o app foi para o fundo). */
export function parou(): void {
  ultimoSinal = null;
  enviar();
}

/** O vídeo está carregando: o tempo parado não conta. */
export function esperando(): void {
  ultimoSinal = null;
}

/** A pessoa está no app: mantém a visita aberta (no máximo um aviso a cada 5 minutos). */
export function presente(): void {
  if (Date.now() - ultimoAviso < PRESENCA_A_CADA) return;
  mandar(null, null, 0);
}
