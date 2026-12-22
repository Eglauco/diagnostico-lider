import { aulasDe, rotuloDaAula, umVideoSo, type Aula, type Titulo } from './catalogo';
import { fracaoDe, type Progresso } from './estado';

/** Onde a pessoa parou num conteúdo (o mesmo de frontend/.../previa/portal-previa.ts, andamentoDe). */
export interface Andamento {
  rotulo: string;
  nome: string;
  resumo: string;
  aulaId: string | null;
  fracao: number;
  vistos: number;
  total: number;
}

export function andamentoDe(t: Titulo, p: Progresso | undefined): Andamento | null {
  const fracao = fracaoDe(p);
  if (!p || fracao === null) return null;
  const aula = aulasDe(t).find((a) => a.id === p.aula);
  if (aula && !umVideoSo(t)) {
    return {
      rotulo: rotuloDaAula(t, aula),
      nome: aula.nome,
      resumo: aula.resumo || t.resumo,
      aulaId: aula.id,
      fracao,
      vistos: Math.round(fracao * aula.minutos),
      total: aula.minutos,
    };
  }
  const total = t.minutos ?? aula?.minutos ?? 0;
  return {
    rotulo: '',
    nome: t.nome,
    resumo: t.resumo,
    aulaId: aula?.id ?? null,
    fracao,
    vistos: Math.round(fracao * total),
    total,
  };
}

/** "Continuar" quando há onde retomar; "Ver de novo" no concluído parado no fim; "Assistir" no resto. */
export function rotuloDoPlay(p: Progresso | undefined): string {
  if (fracaoDe(p) !== null) return 'Continuar';
  return p?.concluido ? 'Ver de novo' : 'Assistir';
}

/** Quanto de uma aula já foi visto: as anteriores à atual inteiras, a atual pela fração, as seguintes nada. */
export function fracaoDaAula(t: Titulo, aula: Aula, p: Progresso | undefined): number | null {
  if (!p) return null;
  if (p.concluido) return 1;
  const aulas = aulasDe(t);
  const atual = aulas.findIndex((a) => a.id === p.aula);
  const indice = aulas.findIndex((a) => a.id === aula.id);
  if (indice < atual) return 1;
  if (indice === atual) return fracaoDe(p);
  return null;
}
