import { MARCA } from '../compartilhado/nomes';
import { PLANOS_NO_AR } from '../compartilhado/planos';
import { DATA_DOS_TERMOS } from '../compartilhado/termos';

interface Responsavel {
  marca: string;
  razaoSocial: string;
  cnpj: string;
  endereco: string;
  encarregado: string;
}

/**
 * Quem responde pelos dados. A LGPD pede a razão social, o CNPJ e o nome completo do encarregado. O dono informou o CNPJ em 26/12/2026 e
 * aprovou a razão social e o endereço em 29/12/2026, como estão no cadastro do CNPJ: as lojas comparam os dois com o da empresa.
 * O que ainda está vazio não aparece nas páginas: preencha aqui e elas passam a dizer.
 */
export const RESPONSAVEL: Responsavel = {
  marca: MARCA,
  razaoSocial: 'ALE PRATES SOLUCOES EMPRESARIAIS LTDA',
  cnpj: '49.725.747/0001-04',
  endereco:
    'Rua Serra de Botucatu, 878, sala 1604, Vila Gomes Cardim, São Paulo, SP, CEP 03317-000',
  encarregado: '',
};

/**
 * Quem cobra a assinatura feita no site (decisão do dono, 28/12/2026) e onde guarda os dados, como diz a política dele, lida no mesmo dia: a
 * parte 6 admite a guarda em nuvem fora do país. Trocou de provedor? Mude aqui e na lista de quem recebe os dados (textos-da-privacidade.ts).
 */
export const QUEM_COBRA_NO_SITE = {
  nome: 'Asaas',
  onde: 'no Brasil, e uma parte pode ir para servidores em outros países',
};

/** Mudou para que usamos os dados, quem recebe ou por quanto tempo? Versão nova, com a data em que passa a valer, no alto da lista. */
export const VERSOES = [
  ...(PLANOS_NO_AR
    ? [
        {
          numero: '1.5',
          data: DATA_DOS_TERMOS,
          oQueMudou:
            'O plano pago: o que guardamos da assinatura e de cada cobrança, quem cobra e o que fica depois que a conta sai.',
        },
      ]
    : []),
  {
    numero: '1.4',
    data: '30 de dezembro de 2026',
    oQueMudou:
      'O diagnóstico de carreira passou a ser feito só pelo link de uma empresa. Ninguém mais precisa dele, nem do WhatsApp, para criar a conta.',
  },
  {
    numero: '1.3',
    data: '30 de dezembro de 2026',
    oQueMudou:
      'Os vídeos passaram para a Panda Video, que agora guarda e toca as aulas. E os encontros ao vivo da Loja: quem vê o que você escreve para um encontro, e o Zoom, que faz a chamada.',
  },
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
