import { PessoaBloqueada } from './dados-do-painel-da-comunidade';
import { bloqueadoPor } from './quem-foi-bloqueado';

describe('Quem foi bloqueado', () => {
  // Meio-dia: três horas antes ainda é o mesmo dia.
  const agora = Date.parse('2026-12-26T15:00:00Z');
  const pessoa = (pessoas: number, horas: number): PessoaBloqueada => ({
    codigo: 'rui-a1b2',
    nome: 'Rui Sampaio',
    pessoas,
    ultimoEm: new Date(agora - horas * 3_600_000).toISOString(),
    novos: 0,
    suspensa: false,
    teste: false,
  });

  it('conta as pessoas e diz quando foi a última', () => {
    expect(bloqueadoPor(pessoa(3, 3), agora)).toBe('Bloqueado por 3 pessoas, a última há 3 h');
    expect(bloqueadoPor(pessoa(1, 3), agora)).toBe('Bloqueado por 1 pessoa, há 3 h');
    expect(bloqueadoPor(pessoa(1204, 24), agora)).toBe(
      'Bloqueado por 1.204 pessoas, a última ontem',
    );
  });
});
