import { type Aula, aulasDe, type Modulo, moduloDa, type Titulo, umVideoSo } from './catalogo';
import type { Progresso } from './portal-estado';

/**
 * Quais aulas de um conteúdo a pessoa já viu. Cada aula conta sozinha: quem volta para rever a segunda continua com as que já tinha visto, e o
 * conteúdo só fica concluído com todas vistas. Daqui para baixo, este arquivo é igual ao do app (app/src/dominio/aulas-vistas.ts), e o
 * AulasVistasTest compara: mude os dois juntos. O servidor segue a mesma regra (AulasVistas e MudancasDoEstado).
 */

/** A aula conta como vista com esta parte dela, como nos pontos do ranking: quem sai na despedida também viu. */
export const PARTE_VISTA = 0.9;

/** O que basta saber de um registro. No que o painel lê do servidor, qualquer campo pode vir vazio. */
interface OndeParou {
  aula?: string | null;
  segundos?: number | null;
  duracao?: number | null;
  concluido?: boolean | null;
  vistas?: string[] | null;
}

/** Se o ponto em que a pessoa chegou já vale como aula vista. */
export function viuAAula(segundos: number, duracao: number): boolean {
  return duracao > 0 && segundos >= Math.min(duracao * PARTE_VISTA, duracao - 1);
}

/**
 * As aulas já vistas (os ids), na ordem do conteúdo. Os registros de antes só guardavam onde a pessoa parou: neles valem as anteriores e, no
 * conteúdo concluído, todas.
 */
export function vistasDe(t: Titulo, p: OndeParou | null | undefined): Set<string> {
  const aulas = aulasDe(t).map((a) => a.id);
  if (!p) return new Set();
  const { vistas } = p;
  if (vistas) return new Set(aulas.filter((id) => vistas.includes(id)));
  if (p.concluido) return new Set(aulas);
  const atual = aulas.indexOf(p.aula ?? '');
  if (atual < 0) return new Set();
  return new Set(aulas.slice(0, viuAAula(p.segundos ?? 0, p.duracao ?? 0) ? atual + 1 : atual));
}

/** As aulas que faltam para concluir: só as que já têm vídeo, porque numa sem vídeo ninguém chega ao fim. */
export function aulasQueFaltam(t: Titulo, vistas: ReadonlySet<string>): Aula[] {
  const aulas = aulasDe(t);
  const comVideo = aulas.filter((a) => a.video);
  return (comVideo.length ? comVideo : aulas).filter((a) => !vistas.has(a.id));
}

/** Os módulos que a pessoa já assistiu inteiros (no conteúdo concluído, todos). */
export function modulosVistos(t: Titulo, p: OndeParou | null | undefined): Modulo[] {
  const modulos = t.modulos ?? [];
  if (p?.concluido) return modulos;
  const vistas = vistasDe(t, p);
  const faltam = aulasQueFaltam(t, vistas);
  return modulos.filter(
    (m) => m.aulas.some((a) => vistas.has(a.id)) && !m.aulas.some((a) => faltam.includes(a)),
  );
}

/**
 * Se abrir esta aula é rever: ela já tinha sido vista. Quem parou nos últimos segundos dela não está revendo, só ainda não terminou.
 */
export function eRevisao(t: Titulo, p: OndeParou | null | undefined, aula: string): boolean {
  const segundos = p?.segundos ?? 0;
  const duracao = p?.duracao ?? 0;
  const terminando = p?.aula === aula && viuAAula(segundos, duracao) && segundos < duracao - 1;
  return !terminando && vistasDe(t, p).has(aula);
}

/** O que vem quando uma aula termina. */
export interface DepoisDaAula {
  /** A próxima aula: a seguinte que falta ou, para quem está revendo, a seguinte. Nula: não falta nenhuma. */
  proxima: Aula | null;
  /** A próxima fica antes desta: a pessoa pulou aulas, e volta para elas. */
  volta: boolean;
  /** Quantas faltam para concluir. */
  faltam: number;
  /** O módulo que esta aula completou: é a hora da avaliação dele. Ao rever, só na última aula do módulo. */
  modulo: Modulo | null;
}

/** O que vem depois de uma aula que terminou. revisao: a de eRevisao, quando ela abriu. */
export function depoisDaAula(
  t: Titulo,
  aula: string | null,
  vistas: ReadonlySet<string>,
  revisao: boolean,
): DepoisDaAula {
  const aulas = aulasDe(t);
  const onde = aulas.findIndex((a) => a.id === aula);
  const faltam = aulasQueFaltam(t, vistas).filter((a) => a.id !== aula);
  const adiante = aulas.slice(onde + 1);
  const seguinte = revisao ? adiante[0] : adiante.find((a) => faltam.includes(a));
  const proxima = seguinte ?? faltam[0] ?? null;
  const modulo = onde < 0 ? null : moduloDa(t, aulas[onde]);
  const completou =
    !!modulo &&
    !modulo.aulas.some((a) => faltam.includes(a)) &&
    (!revisao || modulo.aulas[modulo.aulas.length - 1].id === aula);
  return {
    proxima,
    volta: !!proxima && aulas.indexOf(proxima) < onde,
    faltam: faltam.length,
    modulo: completou ? modulo : null,
  };
}

/** "Falta 1 aula para concluir" */
export const quantasFaltam = (n: number) =>
  `${n === 1 ? 'Falta 1 aula' : `Faltam ${n} aulas`} para concluir`;

/** O botão que leva às que ficaram para trás. */
export const assistirAsQueFaltam = (n: number) =>
  n === 1 ? 'Assistir à aula que falta' : 'Assistir às aulas que faltam';

/**
 * Para onde seguir com a avaliação de um módulo aprovada: a próxima aula que falta ou, sem nenhuma adiante, a primeira das que ficaram para
 * trás. Nulo: a pessoa já viu todas.
 */
export function depoisDaAvaliacao(
  t: Titulo,
  modulo: number,
  vistas: ReadonlySet<string>,
): { aula: string; botao: string; recado: string } | null {
  const faltam = aulasQueFaltam(t, vistas);
  if (!faltam.length) return null;
  const adiante = faltam.find((a) => (moduloDa(t, a)?.numero ?? 0) > modulo);
  if (adiante)
    return {
      aula: adiante.id,
      botao: `Assistir ao módulo ${moduloDa(t, adiante)?.numero}`,
      recado: 'Siga para o próximo módulo.',
    };
  const aula = faltam[0].id;
  return umVideoSo(t)
    ? { aula, botao: 'Assistir ao vídeo', recado: 'Falta assistir ao vídeo para concluir.' }
    : {
        aula,
        botao: assistirAsQueFaltam(faltam.length),
        recado: `${quantasFaltam(faltam.length)} o conteúdo.`,
      };
}

/** As avaliações que faltam para o certificado: "Falta a avaliação do módulo 2". Vazio: todas aprovadas. */
export function avaliacoesQueFaltam(t: Titulo, passou: (modulo: number) => boolean): string {
  const n = (t.modulos ?? [])
    .filter((m) => m.perguntas?.length && !passou(m.numero))
    .map((m) => m.numero);
  if (n.length < 2) return n.length ? `Falta a avaliação do módulo ${n[0]}` : '';
  return `Faltam as avaliações dos módulos ${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
}

/**
 * O registro depois de assistir a uma aula até um ponto. No fim dela, o ponto passa para a próxima que falta e, para quem já viu todas e está
 * revendo, para a seguinte. Conclui quem viu todas. Rever não tira a conclusão nem muda a data dela. revisao: a de eRevisao, quando ela abriu.
 */
export function aoAssistir(
  t: Titulo,
  antes: Progresso | null | undefined,
  { aula, segundos, duracao }: Pick<Progresso, 'aula' | 'segundos' | 'duracao'>,
  agora: number,
  revisao: boolean,
): Progresso {
  const vistas = new Set(antes?.vistas ?? vistasDe(t, antes));
  if (aula && viuAAula(segundos, duracao)) vistas.add(aula);
  const noFim = segundos >= duracao - 1;
  const faltam = aulasQueFaltam(t, vistas).length;
  let ponto = { aula, segundos, duracao };
  if (noFim) {
    const { proxima } = depoisDaAula(t, aula, vistas, revisao && !faltam);
    ponto = proxima
      ? { aula: proxima.id, segundos: 0, duracao: 0 }
      : { aula, segundos: duracao, duracao };
  }
  const viuTodas = !faltam && (noFim || aulasDe(t).length > 0);
  // Os concluídos de antes não guardavam a data: era o quando, que só mudava até concluir.
  const desde = antes?.concluido ? (antes.concluidoEm ?? antes.quando) : viuTodas ? agora : null;
  return {
    ...ponto,
    quando: agora,
    vistas: [...vistas],
    ...(desde === null ? null : { concluido: true, concluidoEm: desde }),
  };
}

/**
 * Dois registros do mesmo conteúdo, de dois aparelhos: vale o ponto deste, sem perder o que o outro já sabia. A aula vista em um continua vista,
 * e quem concluiu continua concluído, com a data da primeira vez.
 */
export function juntarProgresso(outro: Progresso | undefined, deste: Progresso): Progresso {
  if (!outro) return deste;
  const vistas = [...new Set([...(deste.vistas ?? []), ...(outro.vistas ?? [])])];
  const datas = [outro, deste].filter((p) => p.concluido).map((p) => p.concluidoEm ?? p.quando);
  return {
    ...deste,
    ...(deste.vistas || outro.vistas ? { vistas } : null),
    ...(datas.length ? { concluido: true, concluidoEm: Math.min(...datas) } : null),
  };
}
