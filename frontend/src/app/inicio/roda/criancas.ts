/**
 * As nove crianças da Liderança Adulta. São comportamentos, nunca pessoas: o texto diz "a criança do sanduíche",
 * jamais "o líder infantil". Cada uma tem um objeto na roda (objetos.ts) e a atitude adulta que entra no lugar dela.
 */
export type IdDaCrianca =
  | 'deixa-que-eu-faco'
  | 'sanduiche'
  | 'quer-ser-amada'
  | 'fiz-o-meu-melhor'
  | 'vou-falar-com-o-rh'
  | 'espera-permissao'
  | 'familia-feliz'
  | 'meta-elastica'
  | 'incoerente';

export type Atitude = 'verdade' | 'cobranca' | 'confianca';

export interface Crianca {
  id: IdDaCrianca;
  nome: string;
  descricao: string;
  /** O que entra no lugar dela. */
  adulto: string;
  atitude: Atitude;
}

export interface GrupoDeCriancas {
  de: string;
  criancas: readonly Crianca[];
}

/** As três atitudes adultas, na ordem da tese. */
export const ATITUDES: Record<Atitude, { nome: string; oQueE: string }> = {
  verdade: {
    nome: 'Verdade',
    oQueE: 'Dizer o que precisa ser dito, na ordem em que precisa ser ouvido.',
  },
  cobranca: {
    nome: 'Cobrança',
    oQueE: 'Cobrar com critério é respeito. O que machuca é a injustiça.',
  },
  confianca: {
    nome: 'Confiança',
    oQueE: 'Pressupor que o outro fez a parte dele, e agir como se fosse verdade.',
  },
};

export const GRUPOS: readonly GrupoDeCriancas[] = [
  {
    de: 'Do líder',
    criancas: [
      {
        id: 'deixa-que-eu-faco',
        nome: 'A do “deixa que eu faço”',
        descricao: 'Resolve tudo, responde tudo, vira gargalo e chama isso de cuidado.',
        adulto: 'Devolva o problema com uma pergunta: “O que nós podemos fazer?”',
        atitude: 'confianca',
      },
      {
        id: 'sanduiche',
        nome: 'A do sanduíche',
        descricao: 'Tem medo de magoar e embrulha a verdade em dois elogios.',
        adulto: 'Diga o fato, o impacto e o que você espera. Nessa ordem.',
        atitude: 'verdade',
      },
      {
        id: 'quer-ser-amada',
        nome: 'A que quer ser amada',
        descricao: 'Precisa ser “gente boa”, foge do conflito e gosta de ser bajulada.',
        adulto:
          'Troque agradar por ser justo. As pessoas não se importam com cobrança: elas não suportam injustiça.',
        atitude: 'cobranca',
      },
    ],
  },
  {
    de: 'Do time',
    criancas: [
      {
        id: 'fiz-o-meu-melhor',
        nome: 'A do “fiz o meu melhor”',
        descricao: 'Troca o que precisava ser feito pelo esforço que fez.',
        adulto: 'Combine antes o que precisa ser feito. Fazer o melhor possível não é meta.',
        atitude: 'cobranca',
      },
      {
        id: 'vou-falar-com-o-rh',
        nome: 'A do “vou falar com o RH”',
        descricao: 'Recebe feedback como ofensa e se defende antes de ouvir.',
        adulto: 'Fale do que aconteceu, nunca de quem a pessoa é. Use “está”, jamais “é”.',
        atitude: 'verdade',
      },
      {
        id: 'espera-permissao',
        nome: 'A que espera permissão',
        descricao: 'Espera a empresa engajar, promover e cuidar da carreira dela.',
        adulto: 'Pergunte: “De quem depende essa mudança?” E espere a resposta.',
        atitude: 'confianca',
      },
    ],
  },
  {
    de: 'Da empresa',
    criancas: [
      {
        id: 'familia-feliz',
        nome: 'A da família feliz',
        descricao: 'Mantém o clima “harmônico”: ninguém discorda e todo problema é adiado.',
        adulto: 'Ponha o problema na mesa, com dono e com data.',
        atitude: 'verdade',
      },
      {
        id: 'meta-elastica',
        nome: 'A da meta elástica',
        descricao: 'Muda a régua para ninguém se frustrar.',
        adulto: 'Mantenha a meta e ajude o time a chegar nela.',
        atitude: 'cobranca',
      },
      {
        id: 'incoerente',
        nome: 'A incoerente',
        descricao: 'Pede inovação e pune o erro. Pede autonomia e decide tudo lá em cima.',
        adulto: 'Pressuponha que o outro fez a parte dele, e deixe a decisão com ele.',
        atitude: 'confianca',
      },
    ],
  },
];

export const CRIANCAS: readonly Crianca[] = GRUPOS.flatMap((g) => g.criancas);

export const NENHUMA: ReadonlySet<IdDaCrianca> = new Set();
