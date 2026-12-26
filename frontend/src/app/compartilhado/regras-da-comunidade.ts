/**
 * As regras da comunidade, num texto só: os Termos de uso (/termos#comunidade) e o portal (as boas-vindas, a janela "Regras da
 * comunidade" e o aceite das Mensagens) leem daqui. O servidor tem o mesmo texto (comunidade/RegrasDaComunidade.java) e o manda para o
 * app: mudou aqui, mude lá, e veja se os Termos precisam de versão nova (compartilhado/termos.ts).
 */
export const REGRAS_DA_COMUNIDADE = {
  /** Como a gente conversa aqui. */
  conversa: [
    'Fale da situação, não da pessoa. Não diga quem disse nem de que área é.',
    'Aqui há líderes de várias empresas: salários, reajustes, benefícios e planos da sua empresa ficam fora.',
    'Aqui ninguém vende nada, nem recruta, nem cobra participação.',
    'Viu algo errado? Use o ⋯ para denunciar: some para você na hora, e a equipe revê em até 24 horas.',
  ],
  /** O que não pode. O número de cada uma serve para dizer qual foi descumprida: uma nova entra no fim. */
  proibido: [
    'Assédio, ameaça, humilhação ou perseguição.',
    'Ódio ou discriminação por raça, cor, gênero, orientação sexual, religião, origem, idade ou deficiência.',
    'Conteúdo sexual ou nudez, cantada insistente e imagem íntima de qualquer pessoa.',
    'Qualquer conteúdo que sexualize, exponha ou ponha em risco criança ou adolescente. Sai na hora, a conta é encerrada e as autoridades são avisadas.',
    'Violência, crime, terrorismo, armas ou drogas: mostrar para incentivar, ensinar ou vender.',
    'Incentivo ao suicídio ou à automutilação. Se você está passando por isso, ligue 188 (CVV): é de graça e funciona 24 horas.',
    'Golpe, spam, venda, recrutamento e divulgação de apostas.',
    'Dados pessoais de outra pessoa e informação confidencial de empresa.',
    'Perfil falso ou se passar por outra pessoa.',
    'Textos, imagens e vídeos de outra pessoa sem permissão.',
  ],
  /** O que acontece com quem descumpre. */
  consequencias:
    'Não toleramos conteúdo ofensivo nem quem desrespeita os outros. A equipe revê cada denúncia em até 24 horas (os casos graves, em poucas horas), tira do ar o que descumpre as regras e pode suspender ou encerrar a conta. Quem publicou recebe o motivo e pode pedir a revisão em até 30 dias.',
} as const;

/** Os títulos dos três blocos, na ordem em que aparecem. */
export const TITULOS_DAS_REGRAS = {
  conversa: 'Como a gente conversa aqui',
  proibido: 'O que não pode',
  consequencias: 'O que acontece',
} as const;

/** Os telefones de ajuda, à vista no pé da janela de denúncia, na página /suporte e nos Termos. */
export const PRECISA_DE_AJUDA =
  'Precisa de ajuda agora? Violência contra a mulher: 180. Perigo imediato: 190. Apoio emocional (CVV): 188. É de graça, 24 horas.';
