import { describe, expect, it } from 'vitest';

import { EvolucaoDoLider, SituacaoNoPortal } from './dados-exemplo';
import { fraseDaSituacao } from './situacoes';
import { DIAS_DE_USO, riscoPeloUso, situacaoPeloUso } from './uso-real';

/** Os 91 dias, com os minutos assistidos em cada "dias atrás". */
const dias = (assistidos: Record<number, number> = {}) =>
  Array.from({ length: DIAS_DE_USO }, (_, i) => assistidos[i] ?? 0);

const lider = (situacao: SituacaoNoPortal, contaHa: number | null, ultimoAcessoHa: number | null) =>
  ({
    lider: { nome: 'Rafael Moraes' },
    situacao,
    contaHa,
    ultimoAcessoHa,
    semanas: Array(12).fill(0),
    conteudos: [],
    minutosMes: 0,
    minutosMesAnterior: 0,
  }) as unknown as EvolucaoDoLider;

describe('a situação de cada líder no portal', () => {
  it('quem criou a conta e ainda não assistiu não começou, em vez de ter parado', () => {
    expect(situacaoPeloUso(true, 0, dias())).toBe('NAO_COMECOU');
    expect(fraseDaSituacao(lider('NAO_COMECOU', 0, 0))).toBe(
      'Rafael criou a conta hoje e ainda não assistiu a nenhuma aula. Uma indicação ajuda a começar.',
    );
    // Não há ritmo para perder: nenhum risco de parar, mesmo sem entrar há dias.
    expect(riscoPeloUso(lider('NAO_COMECOU', 40, 40))).toBeNull();
  });

  it('parou é quem assistia e não assiste há 21 dias ou mais', () => {
    expect(situacaoPeloUso(true, 30, dias({ 21: 30 }))).toBe('PAROU');
    expect(situacaoPeloUso(true, 30, dias({ 20: 30 }))).not.toBe('PAROU');
    expect(situacaoPeloUso(true, 30, dias())).toBe('PAROU');
    expect(situacaoPeloUso(false, 0, dias())).toBe('SEM_CONTA');
  });

  it('quem abriu o portal há pouco não "deixou de entrar"', () => {
    expect(fraseDaSituacao(lider('PAROU', 60, 1))).toBe(
      'Rafael esteve no portal ontem, mas não assiste a uma aula há 3 semanas ou mais. Vale um lembrete com o conteúdo em que parou.',
    );
    expect(fraseDaSituacao(lider('PAROU', 60, 30))).toBe(
      'Rafael não entra no portal há 4 semanas. Vale um lembrete com o conteúdo em que parou.',
    );
    expect(fraseDaSituacao(lider('DESACELEROU', 60, 0))).toBe(
      'Rafael esteve no portal hoje, mas o ritmo caiu nas últimas semanas. Um lembrete agora costuma bastar.',
    );
  });
});
