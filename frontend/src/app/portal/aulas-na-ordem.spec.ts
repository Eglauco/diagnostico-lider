import {
  ateOndeFoi,
  conteudosComAulas,
  falaDaAula,
  fracaoDaAula,
  lugarDaAula,
  ondeVaiOConvite,
  posicaoAtual,
  tempoDaAula,
} from './aulas-na-ordem';
import type { Aula, Titulo } from './catalogo';
import type { Progresso } from './portal-estado';

/** Um conteúdo com os módulos deste tamanho ("trilha", [2, 3]: dois módulos, com duas e três aulas de 4 minutos). */
function conteudo(id: string, modulos: number[], mais: Partial<Titulo> = {}): Titulo {
  const aula = (modulo: number, numero: number): Aula => ({
    id: `${id}-${modulo}-${numero}`,
    numero,
    nome: `Aula ${numero}`,
    resumo: '',
    minutos: 4,
  });
  return {
    id,
    categoria: 'trilhas',
    nome: id,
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
    modulos: modulos.map((quantas, i) => ({
      numero: i + 1,
      nome: '',
      aulas: Array.from({ length: quantas }, (_, j) => aula(i + 1, j + 1)),
    })),
    ...mais,
  };
}

const parou = (aula: string | null, mais: Partial<Progresso> = {}): Progresso => ({
  aula,
  segundos: 60,
  duracao: 240,
  quando: 1,
  ...mais,
});
const ids = (lista: Titulo[]) => lista.map((t) => t.id);
const NADA = new Set<string>();

describe('As fileiras de aulas', () => {
  const t = conteudo('trilha', [2, 3]);
  const aulas = t.modulos!.flatMap((m) => m.aulas);

  it('seguem a fileira numerada e, depois dela, os conteúdos mais novos', () => {
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id, i) =>
      conteudo(id, [2], { publicadoEm: `2026-12-0${i + 1}` }),
    );
    expect(ids(conteudosComAulas([a, b, c, d], [c, a], NADA))).toEqual(['c', 'a', 'd', 'b']);
  });

  it('deixam de fora o conteúdo de um vídeo só e o que ainda vai estrear', () => {
    const palestra = conteudo('palestra', [1]);
    const breve = conteudo('breve', [3], { selo: 'Em breve' });
    expect(ids(conteudosComAulas([palestra, breve, t], [palestra], NADA))).toEqual(['trilha']);
  });

  it('põem antes o que abre para a pessoa e, no fim, o que ela já concluiu', () => {
    const pago = conteudo('pago', [2], { bloqueado: true });
    const visto = conteudo('visto', [2]);
    const aberto = conteudo('aberto', [2]);
    const lista = [visto, pago, aberto];
    expect(ids(conteudosComAulas(lista, lista, new Set(['visto'])))).toEqual([
      'aberto',
      'pago',
      'visto',
    ]);
  });

  it('são no máximo seis, e as dos concluídos são as primeiras a sair', () => {
    const lista = Array.from({ length: 8 }, (_, i) => conteudo(`c${i}`, [2]));
    expect(ids(conteudosComAulas(lista, lista, new Set(['c0', 'c1'])))).toEqual([
      'c2',
      'c3',
      'c4',
      'c5',
      'c6',
      'c7',
    ]);
  });

  it('abrem na aula em que a pessoa parou', () => {
    expect(posicaoAtual(t, null)).toBe(0);
    expect(posicaoAtual(t, parou('trilha-2-1'))).toBe(2);
    // A próxima, que ela ainda não abriu.
    expect(posicaoAtual(t, parou('trilha-2-2', { segundos: 0, duracao: 0 }))).toBe(3);
    // Concluído, no fim da última; e revendo a segunda.
    const fim = { segundos: 240, concluido: true };
    expect(posicaoAtual(t, parou('trilha-2-3', fim))).toBe(0);
    expect(posicaoAtual(t, parou('trilha-1-2', { concluido: true }))).toBe(1);
    // A aula saiu do ar.
    expect(posicaoAtual(t, parou('outra'))).toBe(0);
  });

  it('marcam o que já foi visto', () => {
    const vistas = (p: Progresso | null) => aulas.map((a) => fracaoDaAula(t, a, p));
    expect(vistas(null)).toEqual([null, null, null, null, null]);
    expect(vistas(parou('trilha-2-1'))).toEqual([1, 1, 0.25, null, null]);
    expect(vistas(parou('trilha-2-3', { concluido: true }))).toEqual([1, 1, 1, 1, 1]);
    expect(vistas(parou('outra'))).toEqual([null, null, null, null, null]);
  });

  it('dizem o tamanho do conteúdo ou até onde a pessoa foi', () => {
    expect(ateOndeFoi(t, null)).toEqual({ frase: '5 aulas · 20min', andou: false });
    // Ainda na primeira: nenhuma aula vista inteira.
    expect(ateOndeFoi(t, parou('trilha-1-1')).frase).toBe('5 aulas · 20min');
    expect(ateOndeFoi(t, parou('trilha-1-2')).frase).toBe('1 de 5 aulas vistas');
    expect(ateOndeFoi(t, parou('trilha-2-3'))).toEqual({
      frase: '4 de 5 aulas vistas',
      andou: true,
    });
    expect(ateOndeFoi(t, parou('trilha-1-1', { concluido: true })).frase).toBe('Concluído');
    const semTempo = conteudo('nova', [2]);
    semTempo.modulos![0].aulas.forEach((a) => (a.minutos = 0));
    expect(ateOndeFoi(semTempo, null).frase).toBe('2 aulas');
  });

  it('dizem o lugar de cada aula', () => {
    expect(lugarDaAula(t, aulas[2])).toBe('Módulo\u00a02 · aula\u00a01');
    const umModulo = conteudo('curta', [3]);
    expect(lugarDaAula(umModulo, umModulo.modulos![0].aulas[1])).toBe('Aula\u00a02');
  });

  it('dizem quanto dura e o que mais se ouve', () => {
    const de = (minutos: number): Aula => ({ ...aulas[0], minutos });
    expect([0, 4, 60, 65].map((m) => tempoDaAula(de(m)))).toEqual([
      '',
      '4\u00a0min',
      '1h 0min',
      '1h 5min',
    ]);
    expect(falaDaAula(de(1), null, '')).toBe('1 minuto');
    expect(falaDaAula(de(4), 1, '')).toBe('4 minutos, já vista');
    expect(falaDaAula(de(65), 0.3, 'faz parte do Premium')).toBe(
      '1h 5min, você parou aqui, faz parte do Premium',
    );
    expect(falaDaAula(de(0), null, '')).toBe('');
  });

  it('não são cortadas ao meio pelo convite do plano pago', () => {
    expect(ondeVaiOConvite([false, false, false, false])).toBe(2);
    expect(ondeVaiOConvite([false, true, true, true, true, false])).toBe(4);
    expect(ondeVaiOConvite([false, false, true, true])).toBe(3);
    expect(ondeVaiOConvite([false, true, false])).toBe(2);
    expect(ondeVaiOConvite([false])).toBe(0);
  });
});
