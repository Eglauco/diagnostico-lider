import { aulasDe, Titulo } from '../../portal/catalogo';
import { aulaEm, CategoriaDoConteudo, EvolucaoDoLider } from './dados-exemplo';
import { ExtrasDoLider, pontosNoPeriodo } from './dados-lider';
import { usoDe } from './uso-real';

/**
 * Os números do grupo na aba Desenvolvimento, somados a partir de cada líder (assim o grupo e o painel de
 * cada um sempre batem): os conteúdos (onde param), os pontos de exemplo para a ordem "Mais pontos" e as
 * datas. Metas e PDI, competências, mentorias, pesquisa, impacto, obrigatórias, regras e a pauta do 1:1
 * eram de exemplo e saíram com o modo do gestor (19/12/2026).
 */

export interface LiderCompleto {
  e: EvolucaoDoLider;
  x: ExtrasDoLider;
}

const comConta = (l: LiderCompleto) => l.e.contaHa !== null;

// ---------------------------------------------------------------- datas

const DIA = 86_400_000;

function hojeZero(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const dois = (n: number) => String(n).padStart(2, '0');

/** AAAA-MM-DD daqui a tantos dias (negativo: atrás). */
export function isoEm(dias: number): string {
  const d = new Date(hojeZero() + dias * DIA);
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

// ---------------------------------------------------------------- os pontos de exemplo

export interface LinhaDoRanking {
  e: EvolucaoDoLider;
  x: ExtrasDoLider;
  pontos: number;
  posicao: number;
  /** Posições ganhas (positivo) ou perdidas no período; null: sem período anterior para comparar. */
  movimento: number | null;
}

export function ranking(linhas: LiderCompleto[], semanas: number): LinhaDoRanking[] {
  const lista = linhas.filter(comConta).map((l) => ({
    ...l,
    pontos: pontosNoPeriodo(l.e, l.x, semanas),
    antes: semanas < 12 ? pontosNoPeriodo(l.e, l.x, semanas, semanas) : null,
  }));
  const porNome = (a: { e: EvolucaoDoLider }, b: { e: EvolucaoDoLider }) =>
    a.e.lider.nome.localeCompare(b.e.lider.nome, 'pt-BR');
  const antes = new Map(
    [...lista]
      .sort((a, b) => (b.antes ?? 0) - (a.antes ?? 0) || porNome(a, b))
      .map((l, i) => [l.e.lider.id, i + 1]),
  );
  return lista
    .sort((a, b) => b.pontos - a.pontos || porNome(a, b))
    .map((l, i) => ({
      e: l.e,
      x: l.x,
      pontos: l.pontos,
      posicao: i + 1,
      movimento: l.antes === null ? null : (antes.get(l.e.lider.id) ?? i + 1) - (i + 1),
    }));
}

// ---------------------------------------------------------------- conteúdos: onde param

export interface ConteudoNoTime {
  titulo: Titulo;
  categoria: CategoriaDoConteudo;
  comecaram: number;
  concluiram: number;
  parados: number;
  /** A aula em que mais gente parou (há 14 dias ou mais); no conteúdo de um vídeo só, o rótulo vem vazio. */
  ondeParam: { rotulo: string; aula: string; quantos: number } | null;
  /** Quantos chegaram a cada aula. */
  porAula: number[];
  aulas: string[];
  maiorQueda: number | null;
  /** De quem avaliou no portal, a parte que gostou ou amou (null: ninguém avaliou). */
  gostaram: number | null;
  avaliacoes: number;
}

export function ondeParam(linhas: LiderCompleto[]): ConteudoNoTime[] {
  const porTitulo = new Map<
    string,
    {
      titulo: Titulo;
      categoria: CategoriaDoConteudo;
      progressos: { p: number; ultimaHa: number; concluida: boolean }[];
    }
  >();
  for (const l of linhas) {
    for (const t of l.e.conteudos) {
      const atual = porTitulo.get(t.titulo.id) ?? {
        titulo: t.titulo,
        categoria: t.categoria,
        progressos: [],
      };
      atual.progressos.push({
        p: t.progresso,
        ultimaHa: t.ultimaHa,
        concluida: t.concluidoHa !== null,
      });
      porTitulo.set(t.titulo.id, atual);
    }
  }
  return [...porTitulo.values()]
    .map(({ titulo, categoria, progressos }) => {
      const aulas = aulasDe(titulo);
      const n = Math.max(1, aulas.length);
      const alcance = progressos.map((x) =>
        x.concluida ? n : Math.min(n, Math.floor(x.p * n) + 1),
      );
      const porAula = Array.from({ length: n }, (_, i) => alcance.filter((a) => a >= i + 1).length);
      let maiorQueda: number | null = null;
      for (let i = 1; i < n; i++)
        if (
          porAula[i - 1] - porAula[i] > 0 &&
          (maiorQueda === null ||
            porAula[i - 1] - porAula[i] > porAula[maiorQueda - 1] - porAula[maiorQueda])
        )
          maiorQueda = i;
      const parados = progressos.filter((x) => !x.concluida && x.ultimaHa >= 14);
      const contagem = new Map<string, number>();
      for (const x of parados) {
        const rotulo = aulaEm(titulo, x.p) ?? '';
        contagem.set(rotulo, (contagem.get(rotulo) ?? 0) + 1);
      }
      const [rotulo, quantos] = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
      const indice = parados.length
        ? Math.min(
            n - 1,
            Math.floor((parados.find((x) => aulaEm(titulo, x.p) === rotulo)?.p ?? 0) * n),
          )
        : 0;
      const concluiram = progressos.filter((x) => x.concluida).length;
      const notas = linhas
        .map((l) => usoDe(l.e)?.avaliacoes[titulo.id])
        .filter((a): a is string => !!a);
      const gostaram = notas.filter((a) => a === 'gostei' || a === 'amei').length;
      return {
        titulo,
        categoria,
        comecaram: progressos.length,
        concluiram,
        parados: parados.length,
        ondeParam: quantos ? { rotulo, aula: aulas[indice]?.nome ?? '', quantos } : null,
        porAula,
        aulas: aulas.map((a) => a.nome),
        maiorQueda,
        gostaram: notas.length ? gostaram / notas.length : null,
        avaliacoes: notas.length,
      };
    })
    .sort((a, b) => b.comecaram - a.comecaram || b.concluiram - a.concluiram);
}
