import type { Aula, Titulo } from '../../portal/catalogo';
import type { LiderRh } from '../dados-rh';
import { painelDoConteudo } from './conteudo-na-equipe';
import { type LiderCompleto, ondeParam } from './dados-time';
import { evolucaoReal, type ProgressoNoPortal, type UsoDoLider } from './uso-real';

/** Dois módulos com avaliação: o primeiro com as aulas a1, a2 e a3, o segundo com a4 e a5. */
const aula = (id: number, numero: number): Aula => ({
  id: `a${id}`,
  numero,
  nome: `Aula ${id}`,
  resumo: '',
  minutos: 2,
  segundos: 100,
});
const perguntas = [{ id: 'p1', enunciado: '', alternativas: [] }];
const titulo: Titulo = {
  id: 'trilha',
  categoria: 'trilhas',
  nome: 'Trilha',
  resumo: '',
  foto: '',
  video: null,
  ano: 2026,
  nivel: 1,
  temas: [],
  clima: [],
  mentores: [],
  faixas: [],
  popularidade: 0,
  modulos: [
    { numero: 1, nome: 'Um', aulas: [aula(1, 1), aula(2, 2), aula(3, 3)], perguntas },
    { numero: 2, nome: 'Dois', aulas: [aula(4, 1), aula(5, 2)], perguntas },
  ],
};

const HOJE = '2026-12-29';
const ONTEM = Date.parse('2026-12-28T12:00:00-03:00');
const HA_UM_MES = Date.parse('2026-11-28T12:00:00-03:00');

function uso(id: number, p: Partial<ProgressoNoPortal>): UsoDoLider {
  const registro = {
    aula: null,
    segundos: 0,
    duracao: 0,
    quando: ONTEM,
    vistas: null,
    concluido: null,
  };
  return {
    id,
    conta: { desde: '2026-10-01', ultimoAcesso: HOJE },
    horas: [],
    visitas: [],
    segundosNoTotal: 600,
    progresso: { trilha: { ...registro, ...p } },
    avaliacoes: {},
    indicacoes: [],
    certificados: [],
  };
}

/** Quem vai na ordem (um registro de antes), quem pulou aulas e quem concluiu e está revendo a segunda. */
const USOS = [
  uso(1, { aula: 'a3', segundos: 50, duracao: 100, quando: HA_UM_MES }),
  uso(2, { aula: 'a4', segundos: 95, duracao: 100, vistas: ['a1', 'a4', 'a5'] }),
  uso(3, { aula: 'a2', segundos: 10, duracao: 100, concluido: true, concluidoEm: ONTEM }),
];
const linhas = USOS.map((u) => ({
  e: evolucaoReal(
    { id: u.id, nome: `Líder ${u.id}` } as LiderRh,
    u,
    HOJE,
    ['trilha'],
    (id) => (id === 'trilha' ? titulo : null),
    [],
    { plano: { feitos: 0, total: 0 }, refezHa: null },
  ),
})) as unknown as LiderCompleto[];

describe('O painel conta cada aula vista', () => {
  it('na parte feita e na aula em que o líder está', () => {
    const [naOrdem, pulou, concluiu] = linhas.map((l) => l.e.conteudos[0]);
    expect(naOrdem).toMatchObject({ progresso: 0.5, aula: 'Módulo 1 · Aula 3', indice: 2 });
    // A atual já conta entre as vistas: não soma duas vezes.
    expect(pulou).toMatchObject({ progresso: 0.6, aula: 'Módulo 2 · Aula 1', indice: 3 });
    expect(concluiu).toMatchObject({ progresso: 1, aula: null, concluidoHa: 1 });
  });

  it('em quantos chegaram a cada aula e em quem pode fazer cada avaliação', () => {
    const painel = painelDoConteudo({
      titulo,
      categorias: [],
      linhas,
      usos: new Map(USOS.map((u) => [u.id, u])),
      hoje: HOJE,
      periodo: 30,
      servidor: null,
      indicadoEm: () => null,
      doTime: [],
    });
    // a1: os três; a2: quem vai na ordem e quem concluiu; a3: ele está nela; a4 e a5: quem pulou e quem concluiu.
    expect(painel.aulas.map((a) => a.chegaram)).toEqual([3, 2, 2, 2, 2]);
    expect(painel.lideres.map((l) => l.aula?.id ?? null).sort()).toEqual(['a3', 'a4', null]);
    // O módulo 1, só quem concluiu; o 2, também quem pulou para ele.
    expect(painel.avaliacoes.map((a) => a.viram)).toEqual([1, 2]);
  });

  it('na lista de conteúdos do time', () => {
    const [c] = ondeParam(linhas);
    expect(c).toMatchObject({ comecaram: 3, concluiram: 1, parados: 1, porAula: [3, 2, 2, 2, 2] });
    expect(c.ondeParam).toEqual({ rotulo: 'Módulo 1 · Aula 3', aula: 'Aula 3', quantos: 1 });
  });
});
