import { quando } from '../../compartilhado/formatos';
import { asHoras } from '../suporte/contas-do-suporte';

/**
 * A conta com que os revisores da App Store e do Google Play entram no app, como a API a manda (/api/admin/revisores). É uma só, completa:
 * a de um líder que também é mentor. Existe de verdade, no meio das contas de teste.
 */

/** VOLTA: o revisor excluiu a conta, e o servidor a faz de novo em `voltaEm`. */
export type SituacaoDaConta = 'PRONTA' | 'VOLTA' | 'NAO_CRIADA';

export interface ContaDosRevisores {
  situacao: SituacaoDaConta;
  nome: string;
  email: string;
  /** O código combinado que confirma a exclusão da conta (nulo antes de criar). */
  codigo?: string | null;
  voltaEm?: string | null;
  ultimoAcesso?: string | null;
  /** Quando os dados dela foram montados pela última vez. */
  feitaEm?: string | null;
  /** O que há nela, uma linha por item. */
  resumo?: string[];
  /** O que a equipe precisa saber (a virada do ranking). */
  aviso?: string | null;
}

/** O que falta na senha da conta dos revisores (nulo: está boa). A mesma regra do servidor. */
export function problemaNaSenha(senha: string): string | null {
  if (!senha) return 'Escreva uma senha ou use a sugestão.';
  if (!/^[A-Za-z0-9]*$/.test(senha)) {
    return 'Use só letras sem acento e números, sem espaço nem símbolo.';
  }
  if (senha.length < 12) return 'Use pelo menos 12 letras e números.';
  if (senha.length > 64) return 'Use até 64 letras e números.';
  return /[A-Za-z]/.test(senha) && /[0-9]/.test(senha) ? null : 'Misture letras e números.';
}

/** "às 18h20", "amanhã, à 0h10" ou, quando a hora já passou, "em instantes". */
export function quandoVolta(voltaEm: string | null | undefined, agora = new Date()): string {
  const volta = voltaEm ? new Date(voltaEm) : null;
  if (!volta || !(volta > agora)) return 'em instantes';
  return volta.toDateString() === agora.toDateString()
    ? asHoras(volta.getTime())
    : `amanhã, ${asHoras(volta.getTime())}`;
}

/**
 * "Último acesso: hoje, 16:32." e "Dados feitos hoje, 14:00.". Sem acesso, "Ninguém entrou desde então.": refazer os dados começa a
 * conta de novo, e os acessos de antes não contam.
 */
export function acessoEDados(c: ContaDosRevisores, agora = new Date()): string[] {
  const dados = c.feitaEm ? [`Dados feitos ${quando(c.feitaEm, agora).toLowerCase()}.`] : [];
  if (c.ultimoAcesso) {
    return [`Último acesso: ${quando(c.ultimoAcesso, agora).toLowerCase()}.`, ...dados];
  }
  return dados.length ? [...dados, 'Ninguém entrou desde então.'] : ['Ninguém entrou ainda.'];
}
