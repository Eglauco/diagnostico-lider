import { AssinaturaNoPainel, dia, FichaDoPlano } from './planos-api';

/** O que o painel diz do plano de uma pessoa, com as mesmas palavras na ficha dela em Planos e ao lado da conversa no Suporte. */

/** Por que ela tem o plano que tem, e até quando. */
export function porqueAssiste(f: Pick<FichaDoPlano, 'motivo' | 'ate'>): string {
  const ate = f.ate ? ` até ${dia(f.ate)}` : '';
  switch (f.motivo) {
    case 'EQUIPE':
      return 'Assiste a tudo porque é da equipe.';
    case 'MENTOR':
      return 'Assiste a tudo porque tem o acesso de mentor.';
    case 'ASSINATURA':
      return `Assiste a tudo pela assinatura${ate}.`;
    case 'CORTESIA':
      return `Assiste a tudo por cortesia${ate}.`;
    case 'GRATUITO':
      return 'Assiste aos conteúdos abertos a todos.';
    default:
      return 'Os exclusivos estão desligados em Ajustes: por enquanto, todos assistem a tudo.';
  }
}

/** Uma assinatura numa frase: quando renova, quando acaba ou o que falta. */
export function quandoVale(
  a: Pick<
    AssinaturaNoPainel,
    'estado' | 'criadaEm' | 'comecouEm' | 'valeAte' | 'encerradaEm' | 'motivo'
  >,
): string {
  const ate = dia(a.valeAte);
  const motivo = a.motivo ? ` Motivo: ${a.motivo}` : '';
  switch (a.estado) {
    case 'PENDENTE':
      return `Abriu o pagamento em ${dia(a.criadaEm)} e ainda não pagou.`;
    case 'ATIVA':
      return `Renova em ${ate}.`;
    case 'ATRASADA':
      return `Venceu em ${ate}. O provedor tenta de novo, e o acesso continua aberto por uns dias.`;
    case 'SUSPENSA':
      return `Venceu em ${ate}. O acesso está fechado até o pagamento passar.`;
    case 'CANCELADA':
      return `Assiste até ${ate} e não é mais cobrada.${motivo}`;
    case 'ENCERRADA':
      return a.comecouEm
        ? `Terminou em ${dia(a.encerradaEm)}.${motivo}`
        : `Abriu o pagamento em ${dia(a.criadaEm)} e não pagou.${motivo}`;
  }
}
