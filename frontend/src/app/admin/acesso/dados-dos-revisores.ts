import { quando } from '../../compartilhado/formatos';
import { asHoras } from '../suporte/contas-do-suporte';

/**
 * As contas com que os revisores da App Store e do Google Play entram no app, como a API as manda (/api/admin/revisores). São três,
 * com a mesma senha. Existem de verdade, no meio das contas de teste.
 */

export type PapelDoRevisor = 'PRINCIPAL' | 'NOVA' | 'MENTOR';

/** VOLTA: o revisor excluiu a conta, e o servidor a faz de novo em `voltaEm`. */
export type SituacaoDaConta = 'PRONTA' | 'VOLTA' | 'NAO_CRIADA';

export interface ContaDoRevisor {
  papel: PapelDoRevisor;
  titulo: string;
  nome: string;
  email: string;
  situacao: SituacaoDaConta;
  voltaEm?: string | null;
  ultimoAcesso?: string | null;
  /** Quando os dados dela foram montados pela última vez. */
  feitaEm?: string | null;
  /** O que há nela, uma linha por item. */
  resumo?: string[];
}

export interface ContasDosRevisores {
  criadas: boolean;
  /** O código combinado que confirma a exclusão de uma destas contas. */
  codigo: string | null;
  contas: ContaDoRevisor[];
  aviso?: string | null;
}

/** Para que serve cada uma. */
export const PARA_QUE_SERVE: Record<PapelDoRevisor, string> = {
  PRINCIPAL: 'Para ver o app inteiro: conteúdos concluídos, conversas e ranking.',
  NOVA: 'Para ver os primeiros passos, como um líder que entra pela primeira vez.',
  MENTOR: 'Para ver a parte do mentor: as perguntas dos líderes e a página dele.',
};

/** O que falta na senha das contas dos revisores (nulo: está boa). A mesma regra do servidor. */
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
export function acessoEDados(c: ContaDoRevisor, agora = new Date()): string[] {
  const dados = c.feitaEm ? [`Dados feitos ${quando(c.feitaEm, agora).toLowerCase()}.`] : [];
  if (c.ultimoAcesso) {
    return [`Último acesso: ${quando(c.ultimoAcesso, agora).toLowerCase()}.`, ...dados];
  }
  return dados.length ? [...dados, 'Ninguém entrou desde então.'] : ['Ninguém entrou ainda.'];
}
