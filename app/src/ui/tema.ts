/**
 * O tema do app Liderança Adulta: o uso de um app de vídeo (fundo escuro, cartazes, fileiras), com a marca da casa.
 * O fundo é o abeto levado quase ao preto; o texto é a névoa; a brasa fica só na curva da carreira (regra do
 * projeto); o destaque (progresso, aba ativa, selos) é a lagoa, um tom novo que não se confunde com as faixas. O dourado do plano pago
 * (plano, planoClaro, planoEscuro) só existe no que leva a ele: o cadeado, o selo e o botão de desbloquear. É o mesmo do site
 * (--pl-ouro, em frontend/src/app/portal/portal-base.css).
 */
export const cor = {
  /** O fundo de tudo: o abeto quase preto. */
  fundo: '#050E0B',
  /** Folhas, cartões e o fundo da barra de abas. */
  camada: '#0B1A16',
  /** Campos, chips e botões secundários. */
  camada2: '#12261F',
  /** O que está pressionado. */
  camada3: '#1B332B',
  linha: 'rgba(237, 242, 239, 0.12)',
  linhaForte: 'rgba(237, 242, 239, 0.24)',
  texto: '#EDF2EF',
  texto2: '#B4C4BD',
  texto3: '#86998F',
  abeto: '#0F2B26',
  destaque: '#3FD0C9',
  /** O texto sobre o destaque. */
  sobreDestaque: '#04201D',
  brasa: '#FF5B37',
  /** O A da marca (a luz sobre a cadeira). Só na marca. */
  luz: '#F2A65A',
  travada: '#C2364B',
  plato: '#A86A00',
  ascensao: '#1F8A5B',
  /** O erro em texto sobre o fundo escuro (o vermelho da faixa travada não tem contraste ali). */
  erro: '#FF8A95',
  sucesso: '#5BE3A0',
  /** As medalhas do ranking e os degraus alcançados na escada da Loja. */
  ouro: '#F2C14E',
  prata: '#C9D3CF',
  bronze: '#D9925F',
  /** O plano pago: o cadeado e o selo. */
  plano: '#F2A65A',
  planoClaro: '#FFD7A6',
  planoEscuro: '#E4913F',
  /** O texto sobre o dourado dele. */
  sobrePlano: '#1C1207',
  /** O véu sobre as imagens (degradês) e atrás das folhas. */
  veu: 'rgba(5, 14, 11, 0.72)',
} as const;

/** As famílias carregadas no _layout (cada peso é uma família no Android). */
export const fonte = {
  display: 'BricolageGrotesque_800ExtraBold',
  titulo: 'BricolageGrotesque_700Bold',
  texto: 'InstrumentSans_400Regular',
  textoMedio: 'InstrumentSans_500Medium',
  textoForte: 'InstrumentSans_600SemiBold',
  textoNegrito: 'InstrumentSans_700Bold',
} as const;

/** Os estilos de texto, do maior ao menor. */
export const tipo = {
  display: { fontFamily: fonte.display, fontSize: 32, lineHeight: 36, letterSpacing: -0.6, color: cor.texto },
  titulo: { fontFamily: fonte.titulo, fontSize: 24, lineHeight: 28, letterSpacing: -0.3, color: cor.texto },
  subtitulo: { fontFamily: fonte.titulo, fontSize: 19, lineHeight: 24, letterSpacing: -0.2, color: cor.texto },
  fileira: { fontFamily: fonte.titulo, fontSize: 18, lineHeight: 22, letterSpacing: -0.2, color: cor.texto },
  corpo: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  corpoForte: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 22, color: cor.texto },
  botao: { fontFamily: fonte.textoNegrito, fontSize: 16, lineHeight: 20, color: cor.texto },
  legenda: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  mini: { fontFamily: fonte.textoNegrito, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, color: cor.texto2 },
} as const;

/** Espaços na grade de 4. */
export const esp = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
/**
 * O espaço embaixo do que fica preso no pé da tela. A barra de três botões do Android (48) leva o respiro por cima dela; a
 * faixa do iPhone (34) e a dos gestos do Android (24) já são o respiro.
 */
export const noPeDaTela = (barra: number, respiro: number) => (barra > 40 ? barra + respiro : Math.max(barra, respiro));

export const raio = { cartaz: 6, botao: 6, campo: 8, folha: 16, pilula: 999 } as const;

/** A margem lateral das telas. */
export const MARGEM = esp.sm;

/** O alvo mínimo de toque (48 dp, Android; 44 pt no iOS). */
export const ALVO = 48;

/** A faixa do diagnóstico em cor e em nome (as cores da curva da carreira). */
export const CORES_DAS_FAIXAS = { TRAVADA: cor.travada, PLATO: cor.plato, ASCENSAO: cor.ascensao } as const;
