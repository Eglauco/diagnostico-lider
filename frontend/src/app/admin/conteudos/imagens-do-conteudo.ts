/**
 * As imagens de um conteúdo: uma para cada lugar em que ele aparece no portal e no app, no tamanho exato desse lugar. É a medida que o
 * designer recebe ("Copiar as medidas", no painel). O servidor repete as medidas em LugarDaImagem.java, e o ImagensDoConteudoTest compara:
 * mude nos dois. As áreas foram medidas nas telas de verdade, do celular de 360 px ao computador de 2.560: mudou o desenho de um cartão ou
 * do destaque, meça de novo.
 */

export type LugarDaImagem = 'cartao' | 'poster' | 'destaque-largo' | 'destaque-em-pe';

/** Um retângulo da imagem, em % da largura e da altura dela. */
export interface Area {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

export interface MedidaDaImagem {
  lugar: LugarDaImagem;
  nome: string;
  /** O tamanho exato, em pixels. */
  largura: number;
  altura: number;
  /** As larguras guardadas na S3: cada tela baixa a que basta para ela. */
  larguras: readonly number[];
  /** Abaixo desta largura, a imagem fica borrada até no celular. */
  minima: number;
  onde: string;
  /** Onde o rosto (ou o que importa) fica sempre à vista. */
  rosto: Area;
  /** O que o nome, o texto e os botões cobrem. */
  texto: Area;
  /** Onde entra um selo ou um botão por cima. */
  selos: readonly Area[];
  /** O quanto de cada borda some em alguma tela. */
  corte: { cima: number; direita: number; baixo: number; esquerda: number };
  /** Como compor a imagem, para o designer. */
  composicao: string;
}

const SEM_CORTE = { cima: 0, direita: 0, baixo: 0, esquerda: 0 };

export const IMAGENS_DO_CONTEUDO: readonly MedidaDaImagem[] = [
  {
    lugar: 'cartao',
    nome: 'Cartão',
    largura: 1920,
    altura: 1080,
    larguras: [640, 1280, 1920],
    minima: 1280,
    onde: 'Nas fileiras do portal, no alto da página do conteúdo e nas listas (busca, avisos, mensagens e comunidade).',
    rosto: { x: 58, y: 17, largura: 27, altura: 37 },
    texto: { x: 0, y: 54, largura: 100, altura: 46 },
    // O selo no canto e, no centro, o botão de tocar da página do conteúdo no aplicativo.
    selos: [
      { x: 72, y: 0, largura: 28, altura: 20 },
      { x: 42, y: 36, largura: 16, altura: 28 },
    ],
    corte: { cima: 7, direita: 8, baixo: 21, esquerda: 18 },
    composicao:
      'A pessoa na metade direita, com o rosto acima do meio. O lado esquerdo é só fundo, e o centro recebe o botão de tocar.',
  },
  {
    lugar: 'poster',
    nome: 'Pôster',
    largura: 1000,
    altura: 1400,
    larguras: [480, 1000],
    minima: 480,
    onde: 'Em todas as fileiras do aplicativo e na fileira numerada do portal.',
    rosto: { x: 14, y: 13, largura: 72, altura: 40 },
    texto: { x: 0, y: 54, largura: 100, altura: 46 },
    selos: [
      { x: 0, y: 0, largura: 21, altura: 13 },
      { x: 60, y: 0, largura: 40, altura: 13 },
    ],
    corte: SEM_CORTE,
    composicao:
      'A pessoa no centro, com o rosto na metade de cima e os olhos até 350 pixels do alto. Embaixo, o corpo ou o fundo.',
  },
  {
    lugar: 'destaque-largo',
    nome: 'Destaque no computador',
    largura: 2560,
    altura: 1080,
    larguras: [1280, 1920, 2560],
    minima: 1280,
    onde: 'No alto do Início, no computador e no tablet, e nas faixas largas da comunidade.',
    rosto: { x: 55, y: 9, largura: 33, altura: 56 },
    texto: { x: 0, y: 0, largura: 54, altura: 100 },
    selos: [{ x: 90, y: 0, largura: 10, altura: 20 }],
    corte: { cima: 8, direita: 12, baixo: 33, esquerda: 12 },
    composicao:
      'A pessoa na direita, sem encostar na borda. A metade esquerda é só fundo, de preferência escuro e sem detalhe.',
  },
  {
    lugar: 'destaque-em-pe',
    nome: 'Destaque no celular',
    largura: 1080,
    altura: 1350,
    larguras: [750, 1080],
    minima: 720,
    onde: 'No alto do Início, no celular: no aplicativo e no portal.',
    rosto: { x: 18, y: 14, largura: 64, altura: 31 },
    texto: { x: 0, y: 46, largura: 100, altura: 54 },
    selos: [
      { x: 0, y: 0, largura: 62, altura: 13 },
      { x: 82, y: 0, largura: 18, altura: 17 },
    ],
    corte: { ...SEM_CORTE, baixo: 21 },
    composicao:
      'A pessoa no centro, com o rosto na metade de cima e um respiro acima da cabeça. A metade de baixo fica atrás do texto.',
  },
];

export const medidaDe = (lugar: LugarDaImagem): MedidaDaImagem =>
  IMAGENS_DO_CONTEUDO.find((m) => m.lugar === lugar)!;

/** "1920 × 1080 pixels". */
export const tamanhoEmPixels = (i: { largura: number; altura: number }): string =>
  `${i.largura} × ${i.altura} pixels`;

/** O quanto a proporção de um arquivo pode fugir da de um lugar para ser o dele (a folga de um corte feito à mão). */
const FOLGA = 0.03;

const diferenca = (m: MedidaDaImagem, largura: number, altura: number): number =>
  Math.abs((largura * m.altura) / (altura * m.largura) - 1);

/** O lugar de um arquivo, pela proporção dele (nulo: nenhum). */
export function lugarDoTamanho(largura: number, altura: number): MedidaDaImagem | null {
  return IMAGENS_DO_CONTEUDO.find((m) => diferenca(m, largura, altura) <= FOLGA) ?? null;
}

/** As medidas e os cuidados de cada imagem, para colar numa conversa com o designer. */
export function textoParaODesigner(nome: string): string {
  const px = (parte: number, todo: number) => Math.round((parte / 100) * todo);
  const partes = IMAGENS_DO_CONTEUDO.map((m, i) => {
    const de = (a: Area) =>
      `da esquerda, de ${px(a.x, m.largura)} a ${px(a.x + a.largura, m.largura)}; do alto, de ${px(a.y, m.altura)} a ${px(a.y + a.altura, m.altura)}`;
    const { cima, direita, baixo, esquerda } = m.corte;
    const dosLados =
      esquerda === direita
        ? [esquerda && `${px(esquerda, m.largura)} pixels de cada lado`]
        : [`${px(esquerda, m.largura)} pixels na esquerda`, `${px(direita, m.largura)} na direita`];
    const cortes = [
      ...dosLados,
      cima && `${px(cima, m.altura)} em cima`,
      baixo && `${px(baixo, m.altura)}${esquerda ? '' : ' pixels'} embaixo`,
    ].filter((c): c is string => !!c);
    return [
      `${i + 1}. ${m.nome.toUpperCase()}: ${tamanhoEmPixels(m)}`,
      `Onde aparece: ${minuscula(m.onde)}`,
      `Composição: ${minuscula(m.composicao)}`,
      `Rosto e o que importa, em pixels: ${de(m.rosto)}.`,
      `Atrás do nome e dos botões, em pixels: ${de(m.texto)}. Ali, nada que precise ser visto.`,
      cortes.length
        ? `Algumas telas cortam até ${juntar(cortes)}: não deixe nada importante nessas bordas.`
        : 'A imagem aparece inteira, sem corte.',
    ].join('\n');
  });
  return [
    `Imagens do conteúdo "${nome}"`,
    '',
    'São 4 imagens, uma para cada lugar do portal e do aplicativo, cada uma no tamanho exato abaixo.',
    'Arquivo JPG ou PNG, em RGB (sRGB), sem transparência, com até 25 MB.',
    'Sem texto, sem logotipo, sem moldura e sem cantos arredondados: o nome do conteúdo, os selos e os botões entram por cima, sozinhos.',
    'Os cantos de cima também recebem selos e botões: nada importante neles.',
    '',
    partes.join('\n\n'),
  ].join('\n');
}

const minuscula = (frase: string): string => frase[0].toLowerCase() + frase.slice(1);

const juntar = (itens: string[]): string =>
  itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}` : itens[0];
