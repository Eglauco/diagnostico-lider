import { ContaDoRevisor, acessoEDados, problemaNaSenha, quandoVolta } from './dados-dos-revisores';
import { gerarSenhaDosRevisores } from './senha-sugerida';

describe('As contas dos revisores das lojas', () => {
  it('a senha tem de 12 a 64 letras e números, os dois, sem espaço, acento nem símbolo', () => {
    expect(problemaNaSenha('')).toBe('Escreva uma senha ou use a sugestão.');
    expect(problemaNaSenha('abc 123')).toContain('sem espaço nem símbolo');
    expect(problemaNaSenha('Revisão2026lojas')).toContain('sem acento');
    expect(problemaNaSenha('a'.repeat(11))).toBe('Use pelo menos 12 letras e números.');
    expect(problemaNaSenha('a'.repeat(65))).toBe('Use até 64 letras e números.');
    expect(problemaNaSenha('a'.repeat(12))).toBe('Misture letras e números.');
    expect(problemaNaSenha('7'.repeat(12))).toBe('Misture letras e números.');
    expect(problemaNaSenha('a'.repeat(11) + '7')).toBeNull();
    expect(problemaNaSenha('A7'.repeat(32))).toBeNull();
  });

  it('a senha sugerida passa na regra e não tem letras que se confundem', () => {
    const sugeridas = Array.from({ length: 300 }, gerarSenhaDosRevisores);
    for (const senha of sugeridas) {
      expect(senha).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[A-Za-z0-9]{14}$/);
      expect(senha).not.toMatch(/[0O1lI]/);
      expect(problemaNaSenha(senha)).toBeNull();
    }
    expect(new Set(sugeridas).size).toBe(sugeridas.length);
  });

  it('diz a hora em que a conta excluída volta', () => {
    const agora = new Date(2026, 11, 26, 18, 5);
    const as = (dia: number, hora: number, minuto: number) =>
      new Date(2026, 11, dia, hora, minuto).toISOString();
    expect(quandoVolta(as(26, 18, 20), agora).replace(/\u00a0/g, ' ')).toBe('às 18h20');
    expect(quandoVolta(as(27, 0, 10), agora).replace(/\u00a0/g, ' ')).toBe('amanhã, à 0h10');
    expect(quandoVolta(as(26, 18, 4), agora)).toBe('em instantes');
    expect(quandoVolta(null, agora)).toBe('em instantes');
  });

  it('diz o último acesso e quando os dados foram feitos', () => {
    const agora = new Date(2026, 11, 26, 18, 5);
    const conta = { papel: 'NOVA', situacao: 'PRONTA' } as ContaDoRevisor;
    const feitaEm = new Date(2026, 11, 26, 14, 0).toISOString();
    const ultimoAcesso = new Date(2026, 11, 26, 16, 32).toISOString();
    expect(acessoEDados(conta, agora)).toEqual(['Ninguém entrou ainda.']);
    expect(acessoEDados({ ...conta, feitaEm }, agora)).toEqual([
      'Dados feitos hoje, 14:00.',
      'Ninguém entrou desde então.',
    ]);
    expect(acessoEDados({ ...conta, feitaEm, ultimoAcesso }, agora)).toEqual([
      'Último acesso: hoje, 16:32.',
      'Dados feitos hoje, 14:00.',
    ]);
  });
});
