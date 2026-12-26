/**
 * Os motivos de uma denúncia, como o servidor os recebe (POST /api/portal/comunidade/denuncias e, nas mensagens, POST
 * /api/portal/mensagens/<codigo>/denuncias) e o painel os mostra. Os graves (criança ou adolescente, conteúdo íntimo, risco
 * de vida, violência contra a mulher e crime) escondem o alvo de todos na hora e têm prazo curto de revisão; os outros, 24
 * horas, e somem só para quem denunciou. Sem a tela: o painel também lê daqui.
 */
export type MotivoDaDenuncia =
  | 'menor'
  | 'intimo'
  | 'vida'
  | 'mulher'
  | 'crime'
  | 'investida'
  | 'assedio'
  | 'discriminacao'
  | 'falso'
  | 'venda'
  | 'apostas'
  | 'confidencial'
  | 'autoral'
  | 'outro';

/** O que se denuncia: um post, uma resposta, a pergunta de uma aula ou o perfil de um líder (pelo código). */
export type AlvoDaDenuncia = 'post' | 'resposta' | 'pergunta' | 'perfil';

export interface Motivo {
  id: MotivoDaDenuncia;
  rotulo: string;
  /** O prazo da revisão, em horas. */
  horas: number;
  /** O que aparece quando a pessoa escolhe o motivo (os telefones de ajuda). */
  ajuda?: string;
  /** Os casos graves somem para todos na hora, até alguém rever. */
  grave?: boolean;
  /** Só na denúncia de um perfil. */
  soPerfil?: boolean;
}

/** Na ordem em que aparecem na janela de denunciar. */
export const MOTIVOS: readonly Motivo[] = [
  { id: 'menor', rotulo: 'Envolve criança ou adolescente', horas: 2, grave: true },
  { id: 'intimo', rotulo: 'Conteúdo íntimo ou sexual', horas: 2, grave: true },
  {
    id: 'vida',
    rotulo: 'Alguém pode estar correndo risco de vida',
    horas: 2,
    grave: true,
    ajuda: 'Se é urgente, ligue 188 (CVV, de graça, 24 horas) ou 192.',
  },
  {
    id: 'mulher',
    rotulo: 'Violência ou ódio contra mulheres',
    horas: 6,
    grave: true,
    ajuda: 'Você também pode ligar 180, a Central de Atendimento à Mulher: de graça, 24 horas.',
  },
  {
    id: 'crime',
    rotulo: 'Crime ou conteúdo ilegal',
    horas: 6,
    grave: true,
    ajuda: 'Se alguém está em perigo agora, ligue 190.',
  },
  { id: 'investida', rotulo: 'Cantada ou investida', horas: 24 },
  { id: 'assedio', rotulo: 'Assédio ou ofensa a alguém', horas: 24 },
  { id: 'discriminacao', rotulo: 'Discriminação ou preconceito', horas: 24 },
  {
    id: 'falso',
    rotulo: 'Perfil falso ou se passando por outra pessoa',
    horas: 24,
    soPerfil: true,
  },
  { id: 'venda', rotulo: 'Venda, spam ou golpe', horas: 24 },
  { id: 'apostas', rotulo: 'Divulgação de apostas', horas: 24 },
  { id: 'confidencial', rotulo: 'Informação confidencial da empresa', horas: 24 },
  { id: 'autoral', rotulo: 'Usa uma obra ou imagem minha sem permissão', horas: 24 },
  { id: 'outro', rotulo: 'Outro motivo', horas: 24 },
];

/** O motivo de um id que veio do servidor (nulo se ele não conhece). */
export function motivoDe(id: string | null | undefined): Motivo | null {
  return MOTIVOS.find((m) => m.id === id) ?? null;
}

/** Depois de enviar: o começo é o mesmo em toda denúncia, com a das mensagens. */
export const DENUNCIA_RECEBIDA = 'Recebemos a sua denúncia. O resultado chega no sino.';

/** O que fica no lugar do que você denunciou, com o prazo da revisão. */
export function recadoDaDenuncia(alvo: AlvoDaDenuncia, motivo: string | null | undefined): string {
  const prazo = motivoDe(motivo)?.grave ? 'em poucas horas' : 'em até 24 horas';
  const resto: Record<AlvoDaDenuncia, string> = {
    post: `Este post não aparece mais para você, e a equipe revê ${prazo}.`,
    resposta: `Esta resposta não aparece mais para você, e a equipe revê ${prazo}.`,
    pergunta: `Esta pergunta não aparece mais para você, e a equipe revê ${prazo}.`,
    perfil: `A equipe revê este perfil ${prazo}, e ninguém fica sabendo que foi você.`,
  };
  return `${DENUNCIA_RECEBIDA} ${resto[alvo]}`;
}
