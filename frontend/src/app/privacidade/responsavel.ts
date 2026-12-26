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
    numero: '1.1',
    data: '26 de dezembro de 2026',
    oQueMudou:
      'A página inicial, esta política e o e-mail de contato passaram para outra empresa de hospedagem, a Turbo Cloud, no Brasil.',
  },
  { numero: '1.0', data: '26 de dezembro de 2026', oQueMudou: 'Primeira versão.' },
];
