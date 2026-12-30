import {
  aoAssistir,
  aulasQueFaltam,
  avaliacoesQueFaltam,
  depoisDaAula,
  depoisDaAvaliacao,
  eRevisao,
  juntarProgresso,
  modulosVistos,
  vistasDe,
  viuAAula,
} from './aulas-vistas';
import type { Aula, Titulo } from './catalogo';
import { aplicarMudancas } from './mudancas-do-estado';
import { type Progresso, revendo } from './portal-estado';

/** Dois módulos: o primeiro com as aulas a1, a2 e a3, o segundo com a4 e a5, de 100 segundos cada uma. */
function conteudo(mudar: (aula: Aula) => Aula = (a) => a): Titulo {
  const aula = (id: number, numero: number): Aula =>
    mudar({
      id: `a${id}`,
      numero,
      nome: `Aula ${id}`,
      resumo: '',
      minutos: 2,
      segundos: 100,
      video: { provedor: 'panda', id: `v${id}`, chave: 'c' } as Aula['video'],
    });
  return {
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
      { numero: 1, nome: '', aulas: [aula(1, 1), aula(2, 2), aula(3, 3)] },
      { numero: 2, nome: '', aulas: [aula(4, 1), aula(5, 2)] },
    ],
  };
}

const t = conteudo();
const ponto = (aula: string, segundos: number, mais: Partial<Progresso> = {}): Progresso => ({
  aula,
  segundos,
  duracao: 100,
  quando: 1,
  ...mais,
});
const vistas = (p: Progresso | null) => [...vistasDe(t, p)];
/** Assiste a uma aula até um ponto, como o player. */
const assiste = (antes: Progresso | null, aula: string, segundos: number, agora = 10) =>
  aoAssistir(t, antes, { aula, segundos, duracao: 100 }, agora, eRevisao(t, antes, aula));
const veInteiras = (aulas: string[], antes: Progresso | null = null) =>
  aulas.reduce<Progresso | null>((p, aula, i) => assiste(p, aula, 100, 10 + i), antes)!;

describe('As aulas vistas', () => {
  it('contam a partir de 90% da aula', () => {
    expect(viuAAula(89, 100)).toBe(false);
    expect(viuAAula(90, 100)).toBe(true);
    // Num vídeo de poucos segundos, vale chegar ao último.
    expect(viuAAula(3.9, 5)).toBe(false);
    expect(viuAAula(4, 5)).toBe(true);
    expect(viuAAula(0, 0)).toBe(false);
  });

  it('são as do registro, na ordem do conteúdo, sem as que saíram dele', () => {
    expect(vistas(ponto('a2', 5, { vistas: ['a4', 'a99', 'a1'] }))).toEqual(['a1', 'a4']);
    expect(vistas(null)).toEqual([]);
  });

  it('nos registros de antes, são as anteriores à do ponto', () => {
    expect(vistas(ponto('a3', 5))).toEqual(['a1', 'a2']);
    expect(vistas(ponto('a3', 95))).toEqual(['a1', 'a2', 'a3']);
    expect(vistas(ponto('a1', 5, { concluido: true }))).toHaveLength(5);
    expect(vistas(ponto('a99', 5))).toEqual([]);
  });

  it('completam um módulo quando a última que faltava é vista, seja qual for', () => {
    const numeros = (p: Progresso | null) => modulosVistos(t, p).map((m) => m.numero);
    expect(numeros(null)).toEqual([]);
    expect(numeros(ponto('a4', 5, { vistas: ['a1', 'a3', 'a4', 'a5'] }))).toEqual([2]);
    expect(numeros(ponto('a4', 5, { vistas: ['a1', 'a2', 'a3', 'a4', 'a5'] }))).toEqual([1, 2]);
    expect(numeros(ponto('a4', 5, { vistas: ['a4'], concluido: true }))).toEqual([1, 2]);
  });

  it('não esperam por uma aula que ainda não tem vídeo', () => {
    const semUma = conteudo((a) => (a.id === 'a5' ? { ...a, video: null } : a));
    expect(aulasQueFaltam(semUma, new Set(['a1', 'a2', 'a3', 'a4']))).toEqual([]);
    // No conteúdo que não abre para a pessoa, as aulas vêm todas sem o vídeo.
    const fechado = conteudo((a) => ({ ...a, video: null }));
    expect(aulasQueFaltam(fechado, new Set(['a1']))).toHaveLength(4);
  });
});

describe('Assistir a uma aula', () => {
  it('guarda o ponto e, no fim, passa para a próxima', () => {
    expect(assiste(null, 'a1', 30)).toEqual({
      aula: 'a1',
      segundos: 30,
      duracao: 100,
      quando: 10,
      vistas: [],
    });
    expect(assiste(null, 'a1', 100)).toMatchObject({ aula: 'a2', duracao: 0, vistas: ['a1'] });
  });

  it('não perde as já vistas de quem volta para rever', () => {
    const viuQuatro = veInteiras(['a1', 'a2', 'a3', 'a4']);
    const revendoASegunda = assiste(viuQuatro, 'a2', 30);
    expect(vistas(revendoASegunda)).toEqual(['a1', 'a2', 'a3', 'a4']);
    expect(revendoASegunda.concluido).toBeUndefined();
    // Terminou de rever: o ponto volta para a que falta.
    expect(assiste(revendoASegunda, 'a2', 100)).toMatchObject({ aula: 'a5', duracao: 0 });
  });

  it('só conclui quem viu todas, e não quem foi direto para a última', () => {
    const soAUltima = assiste(null, 'a5', 100);
    expect(soAUltima.concluido).toBeUndefined();
    expect(soAUltima).toMatchObject({ aula: 'a1', segundos: 0 });

    const todas = veInteiras(['a1', 'a2', 'a3', 'a4', 'a5']);
    expect(todas).toMatchObject({ concluido: true, concluidoEm: 14, aula: 'a5', segundos: 100 });
    expect(revendo(todas)).toBe(false);
  });

  it('conclui com uma do meio, se era ela que faltava, e sai do Continuar assistindo', () => {
    const faltaASegunda = veInteiras(['a1', 'a3', 'a4', 'a5']);
    expect(faltaASegunda).toMatchObject({ aula: 'a2', segundos: 0 });
    const quase = assiste(faltaASegunda, 'a2', 92, 50);
    expect(quase).toMatchObject({ concluido: true, concluidoEm: 50, segundos: 92 });
    expect(revendo(quase)).toBe(false);
    // O resto da mesma aula, como o player manda: ela ainda não tinha sido vista ao abrir.
    const fim = aoAssistir(t, quase, { aula: 'a2', segundos: 100, duracao: 100 }, 60, false);
    expect(fim).toMatchObject({ aula: 'a2', segundos: 100, concluidoEm: 50 });
    expect(revendo(fim)).toBe(false);
  });

  it('rever um concluído anda na ordem e não muda a data', () => {
    const concluido = veInteiras(['a1', 'a2', 'a3', 'a4', 'a5']);
    const reviu = assiste(concluido, 'a1', 100, 99);
    expect(reviu).toMatchObject({ aula: 'a2', duracao: 0, concluido: true, concluidoEm: 14 });
    expect(revendo(reviu)).toBe(true);
    expect(assiste(concluido, 'a5', 100, 99)).toMatchObject({ aula: 'a5', segundos: 100 });
  });

  it('quem saiu nos últimos segundos e voltou ainda está terminando, e não revendo', () => {
    const saiu = assiste(veInteiras(['a1', 'a3', 'a4', 'a5']), 'a2', 95, 50);
    expect(vistas(saiu)).toHaveLength(5);
    expect(eRevisao(t, saiu, 'a2')).toBe(false);
    expect(assiste(saiu, 'a2', 100, 60)).toMatchObject({ aula: 'a2', segundos: 100 });
    // Parou no fim de verdade: abrir de novo é rever.
    expect(eRevisao(t, assiste(saiu, 'a2', 100, 60), 'a2')).toBe(true);
    expect(eRevisao(t, saiu, 'a1')).toBe(true);
    expect(eRevisao(t, null, 'a1')).toBe(false);
  });

  it('traz o registro de antes para o jeito novo', () => {
    const deAntes = ponto('a4', 20);
    expect(assiste(deAntes, 'a2', 30).vistas).toEqual(['a1', 'a2', 'a3']);
    const concluidoDeAntes = ponto('a5', 100, { quando: 7, concluido: true });
    expect(assiste(concluidoDeAntes, 'a1', 30)).toMatchObject({ concluidoEm: 7 });
    expect(assiste(concluidoDeAntes, 'a1', 30).vistas).toHaveLength(5);
  });
});

describe('Depois da aula', () => {
  const depois = (aula: string, jaVistas: string[], revisao = false) => {
    const d = depoisDaAula(t, aula, new Set([...jaVistas, aula]), revisao);
    return {
      proxima: d.proxima?.id ?? null,
      volta: d.volta,
      faltam: d.faltam,
      modulo: d.modulo?.numero ?? null,
    };
  };

  it('vem a próxima que falta e, no fim do módulo, a avaliação dele', () => {
    expect(depois('a1', [])).toEqual({ proxima: 'a2', volta: false, faltam: 4, modulo: null });
    expect(depois('a3', ['a1', 'a2'])).toEqual({
      proxima: 'a4',
      volta: false,
      faltam: 2,
      modulo: 1,
    });
    // Pula a que a pessoa já tinha visto.
    expect(depois('a2', ['a1', 'a3'])).toMatchObject({ proxima: 'a4', modulo: 1 });
  });

  it('depois da última, volta para as puladas, e a avaliação vem quando o módulo se completa', () => {
    expect(depois('a5', ['a1', 'a4'])).toEqual({
      proxima: 'a2',
      volta: true,
      faltam: 2,
      modulo: 2,
    });
    expect(depois('a3', ['a1'])).toMatchObject({ proxima: 'a4', modulo: null });
    expect(depois('a2', ['a1', 'a3', 'a4', 'a5'])).toEqual({
      proxima: null,
      volta: false,
      faltam: 0,
      modulo: 1,
    });
  });

  it('ao rever, vem a seguinte, e a avaliação só no fim do módulo', () => {
    expect(depois('a2', ['a1', 'a3'], true)).toMatchObject({ proxima: 'a3', modulo: null });
    expect(depois('a3', ['a1', 'a2'], true)).toMatchObject({ proxima: 'a4', modulo: 1 });
    expect(depois('a5', ['a1', 'a2', 'a3', 'a4'], true)).toMatchObject({ proxima: null });
    expect(depois('a5', ['a1', 'a2', 'a4'], true)).toMatchObject({ proxima: 'a3', volta: true });
  });
});

describe('Depois da avaliação de um módulo', () => {
  const depois = (modulo: number, jaVistas: string[]) =>
    depoisDaAvaliacao(t, modulo, new Set(jaVistas));

  it('segue para a próxima que falta, volta para as puladas ou não tem mais nada', () => {
    const seguinte = 'Siga para o próximo módulo.';
    expect(depois(1, ['a1', 'a2', 'a3'])).toEqual({
      aula: 'a4',
      botao: 'Assistir ao módulo 2',
      recado: seguinte,
    });
    expect(depois(1, ['a1', 'a2', 'a3', 'a4'])).toMatchObject({ aula: 'a5', recado: seguinte });
    expect(depois(2, ['a1', 'a3', 'a4', 'a5'])).toEqual({
      aula: 'a2',
      botao: 'Assistir à aula que falta',
      recado: 'Falta 1 aula para concluir o conteúdo.',
    });
    // Fez a avaliação sem assistir ao módulo: as aulas dele também faltam.
    expect(depois(2, ['a1', 'a2', 'a3'])).toEqual({
      aula: 'a4',
      botao: 'Assistir às aulas que faltam',
      recado: 'Faltam 2 aulas para concluir o conteúdo.',
    });
    expect(depois(1, ['a1', 'a2', 'a3', 'a4', 'a5'])).toBeNull();
  });

  it('diz quais avaliações faltam para o certificado', () => {
    const modulo = t.modulos![0];
    const comPerguntas = {
      ...t,
      modulos: [1, 2, 3].map((numero) => ({
        ...modulo,
        numero,
        perguntas: [{ id: 'p1', enunciado: '', alternativas: [] }],
      })),
    };
    expect(avaliacoesQueFaltam(comPerguntas, () => false)).toBe(
      'Faltam as avaliações dos módulos 1, 2 e 3',
    );
    expect(avaliacoesQueFaltam(comPerguntas, (n) => n < 3)).toBe('Falta a avaliação do módulo 3');
    expect(avaliacoesQueFaltam(comPerguntas, () => true)).toBe('');
    expect(avaliacoesQueFaltam(t, () => false)).toBe('');
  });
});

describe('Dois aparelhos', () => {
  it('somam as aulas vistas e ficam com a primeira conclusão', () => {
    const celular = ponto('a3', 20, { vistas: ['a1', 'a2'], quando: 5 });
    const computador = ponto('a5', 40, { vistas: ['a4'], quando: 9 });
    expect(juntarProgresso(celular, computador)).toMatchObject({
      aula: 'a5',
      vistas: ['a4', 'a1', 'a2'],
    });
    expect(juntarProgresso(undefined, computador)).toBe(computador);
    const concluiu = { ...celular, concluido: true, concluidoEm: 5 };
    const concluiuDepois = { ...computador, concluido: true, concluidoEm: 9 };
    expect(juntarProgresso(concluiu, computador)).toMatchObject({ concluidoEm: 5 });
    expect(juntarProgresso(concluiu, concluiuDepois)).toMatchObject({ concluidoEm: 5 });
    // Sem as aulas vistas em nenhum dos dois, continua um registro de antes.
    expect('vistas' in juntarProgresso(ponto('a1', 1), ponto('a2', 1))).toBe(false);
  });

  it('o que mudou neste entra por cima da resposta do servidor sem apagar o que o outro viu', () => {
    const doServidor = { progresso: { trilha: ponto('a3', 20, { vistas: ['a1', 'a2'] }) } };
    const daqui = { por: { trilha: ponto('a5', 40, { vistas: ['a4'] }) } };
    const { progresso } = aplicarMudancas(doServidor, { progresso: daqui });
    expect(progresso.trilha).toMatchObject({ aula: 'a5', vistas: ['a4', 'a1', 'a2'] });
  });
});
