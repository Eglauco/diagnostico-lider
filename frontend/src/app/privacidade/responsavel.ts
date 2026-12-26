import { MARCA } from '../compartilhado/nomes';

interface Responsavel {
  marca: string;
  razaoSocial: string;
  cnpj: string;
  endereco: string;
  encarregado: string;
}

/**
 * Quem responde pelos dados. A LGPD pede a razão social, o CNPJ e o nome completo do encarregado: enquanto estiverem vazios, a
 * página mostra só a marca e o e-mail. Preencha aqui e ela passa a dizer (24/12/2026: o dono ainda não informou).
 */
export const RESPONSAVEL: Responsavel = {
  marca: MARCA,
  razaoSocial: '',
  cnpj: '',
  endereco: '',
  encarregado: '',
};

/** Mudou para que usamos os dados, quem recebe ou por quanto tempo? Versão nova, com a data em que passa a valer, no alto da lista. */
export const VERSOES = [
  {
    numero: '1.2',
    data: '27 de dezembro de 2026',
    oQueMudou:
      'Passamos a guardar a versão dos Termos de uso que você aceitou e, se uma conta for suspensa, o motivo e quem decidiu. A equipe passa a ver quem foi bloqueado, sem ver por quem. As perguntas das aulas também podem ser denunciadas, quem denuncia recebe a decisão, e o prazo para contestar passou de 24 horas para 30 dias.',
  },
  {
    numero: '1.1',
    data: '26 de dezembro de 2026',
    oQueMudou:
      'A página inicial, esta política e o e-mail de contato passaram para outra empresa de hospedagem, a Turbo Cloud, no Brasil.',
  },
  { numero: '1.0', data: '26 de dezembro de 2026', oQueMudou: 'Primeira versão.' },
];
