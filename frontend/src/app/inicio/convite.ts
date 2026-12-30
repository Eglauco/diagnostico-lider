import { SISTEMA } from '../compartilhado/enderecos';
import { CRIAR_CONTA, DIAGNOSTICO, DIAGNOSTICO_INDIVIDUAL } from '../compartilhado/nomes';

/**
 * O convite da página, da abertura ao rodapé: para onde ele leva e o que diz. Com o diagnóstico individual desligado
 * (compartilhado/nomes.ts), é criar a conta do portal. Ligado, é fazer o diagnóstico, por onde a pessoa chegava à conta.
 */
export const CONVITE = DIAGNOSTICO_INDIVIDUAL
  ? {
      para: SISTEMA + DIAGNOSTICO,
      botao: 'Fazer meu diagnóstico',
      embaixo: '3 perguntas sobre a sua carreira. É\u00a0grátis.',
    }
  : {
      para: SISTEMA + CRIAR_CONTA,
      botao: 'Criar minha conta',
      embaixo: 'A conta é grátis, e a gente não pede cartão.',
    };
