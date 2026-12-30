import { vistasDe } from './aulas-vistas';
import {
  type Aula,
  aulasDe,
  disponivel,
  formatarMinutos,
  maisNovos,
  moduloDa,
  type Titulo,
  umVideoSo,
} from './catalogo';
import { fracaoDe, type Progresso } from './portal-estado';

/**
 * As fileiras de aulas da home: cada conteúdo numa fileira, com as aulas na ordem, como os episódios de uma série. Uma aula é a sequência da
 * outra, então nenhuma aparece solta. Daqui para baixo, este arquivo é igual ao do app (app/src/dominio/aulas-na-ordem.ts), e o
 * AulasNaOrdemTest compara: mude os dois juntos.
 */

/** O código delas no painel: um só, que vira uma fileira para cada conteúdo. */
export const AULAS = 'AULAS';

/** Até quantos conteúdos ganham a fileira das aulas. */
const CONTEUDOS_COM_FILEIRA = 6;

type OndeParou = Progresso | null | undefined;

/**
 * Os conteúdos que ganham a fileira das aulas (os de mais de uma): primeiro os da fileira numerada da home, na ordem dela, e depois os outros,
 * os mais novos antes. O que ainda não abre para a pessoa fica depois do que abre, e o que ela já concluiu vai para o fim.
 */
export function conteudosComAulas(
  titulos: Titulo[],
  numerados: Titulo[],
  concluidos: Set<string>,
): Titulo[] {
  const naOrdem = new Map([...numerados, ...[...titulos].sort(maisNovos)].map((t) => [t.id, t]));
  const peso = (t: Titulo) => (concluidos.has(t.id) ? 2 : 0) + (t.bloqueado ? 1 : 0);
  return [...naOrdem.values()]
    .filter((t) => disponivel(t) && !umVideoSo(t))
    .sort((a, b) => peso(a) - peso(b))
    .slice(0, CONTEUDOS_COM_FILEIRA);
}

/**
 * A posição da aula em que a pessoa parou, ou que está revendo; se ela saiu do conteúdo, a primeira que falta ver. Quem não começou, ou já
 * terminou, abre na primeira.
 */
export function posicaoAtual(t: Titulo, p: OndeParou): number {
  if (!p || fracaoDe(p) === null) return 0;
  const aulas = aulasDe(t);
  const parou = aulas.findIndex((a) => a.id === p.aula);
  if (parou >= 0) return parou;
  const vistas = vistasDe(t, p);
  return Math.max(
    0,
    aulas.findIndex((a) => !vistas.has(a.id)),
  );
}

/** Quanto de uma aula já foi visto: as vistas inteiras, a atual pela fração, as outras nada. */
export function fracaoDaAula(t: Titulo, aula: Aula, p: OndeParou): number | null {
  if (!p) return null;
  if (vistasDe(t, p).has(aula.id)) return 1;
  return p.aula === aula.id ? fracaoDe(p) : null;
}

/** A linha embaixo do nome: o tamanho ("8 aulas · 48min") ou, com aulas já vistas, até onde a pessoa foi ("2 de 8 aulas vistas"). */
export function ateOndeFoi(t: Titulo, p: OndeParou): { frase: string; andou: boolean } {
  if (p?.concluido) return { frase: 'Concluído', andou: true };
  const aulas = aulasDe(t);
  const vistas = vistasDe(t, p).size;
  if (vistas) return { frase: `${vistas} de ${aulas.length} aulas vistas`, andou: true };
  const minutos = aulas.reduce((soma, a) => soma + a.minutos, 0);
  const tempo = minutos ? ` · ${formatarMinutos(minutos)}` : '';
  return { frase: `${aulas.length} aulas${tempo}`, andou: false };
}

/** "Módulo 2 · aula 1" ou, no conteúdo de um módulo só, "Aula 1" (o número não se separa da palavra). */
export function lugarDaAula(t: Titulo, aula: Aula): string {
  const modulo = (t.modulos?.length ?? 0) > 1 ? moduloDa(t, aula) : null;
  return modulo
    ? `Módulo\u00a0${modulo.numero} · aula\u00a0${aula.numero}`
    : `Aula\u00a0${aula.numero}`;
}

/** "4 min" ou, com uma hora ou mais, "1h 5min" (vazio: a aula ainda não tem a duração). */
export function tempoDaAula({ minutos }: Aula): string {
  if (!minutos) return '';
  return minutos < 60 ? `${minutos}\u00a0min` : formatarMinutos(minutos);
}

/** O que se ouve depois do nome da aula: quanto dura, se já foi vista e, quando ela não abre, por quê. */
export function falaDaAula(aula: Aula, fracao: number | null, naoAbre: string): string {
  const { minutos } = aula;
  const dura =
    minutos < 60 ? `${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}` : tempoDaAula(aula);
  const vista = fracao === 1 ? 'já vista' : 'você parou aqui';
  return [minutos ? dura : '', fracao === null ? '' : vista, naoAbre].filter(Boolean).join(', ');
}

/** Depois de qual fileira vem o convite do plano pago: a terceira, sem partir ao meio as aulas dos conteúdos. */
export function ondeVaiOConvite(deAulas: boolean[]): number {
  let onde = Math.min(2, deAulas.length - 1);
  while (deAulas[onde] && deAulas[onde + 1]) onde++;
  return onde;
}
