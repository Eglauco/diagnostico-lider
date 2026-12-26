/**
 * Os motivos de uma denúncia, como o servidor os recebe (POST /api/portal/comunidade/denuncias e, nas mensagens, POST
 * /api/portal/mensagens/<codigo>/denuncias) e o painel os mostra. Os graves (criança ou adolescente, conteúdo íntimo, risco
 * de vida e violência contra a mulher) escondem o alvo de todos na hora e têm prazo curto de revisão; os outros, 24 horas, e
 * somem só para quem denunciou. Sem a tela: o painel também lê daqui.
 */
export type MotivoDaDenuncia =
  | 'menor'
  | 'intimo'
  | 'vida'
  | 'mulher'
  | 'investida'
  | 'assedio'
  | 'discriminacao'
  | 'falso'
  | 'venda'
  | 'confidencial'
  | 'outro';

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
    id: 'mulher',
    rotulo: 'Violência ou ódio contra mulheres',
    horas: 6,
    grave: true,
    ajuda: 'Você também pode ligar 180, a Central de Atendimento à Mulher: de graça, 24 horas.',
  },
  {
    id: 'vida',
    rotulo: 'Alguém pode estar correndo risco de vida',
    horas: 2,
    grave: true,
    ajuda: 'Se é urgente, ligue 188 (CVV, de graça, 24 horas) ou 192.',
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
  { id: 'confidencial', rotulo: 'Informação confidencial da empresa', horas: 24 },
  { id: 'outro', rotulo: 'Outro motivo', horas: 24 },
];

/** O motivo de um id que veio do servidor (nulo se ele não conhece). */
export function motivoDe(id: string | null | undefined): Motivo | null {
  return MOTIVOS.find((m) => m.id === id) ?? null;
}
