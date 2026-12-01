import { GeometriaCurva, posicaoNaCurva } from '../../compartilhado/curva-carreira';
import { FaixaTelao, PerguntaTelao, PontoSala } from '../palco-api';

/**
 * As contas do telão, sem Angular: onde cada pessoa cai na curva da sala, os percentuais das
 * faixas e a frase da revelação.
 */

/** Um ponto pronto para desenhar (em unidades do viewBox da curva). */
export interface PontoDesenhado {
  id: string;
  /** O lugar da pessoa na curva: só aparece na revelação. */
  x: number;
  y: number;
  faixa: string;
  /**
   * Variáveis de CSS do ponto: --dx e --dy levam do lugar na curva ao lugar solto da coleta;
   * --fx, --fy, --ciclo e --fase são a flutuação; --viagem é o atraso da ida até a curva e
   * --varredura, o da troca de cor (da esquerda para a direita); --brilho, a opacidade na coleta.
   */
  estilo: string;
}

/** Gerador pseudoaleatório pequeno e estável: o mesmo id cai sempre no mesmo lugar. */
function sorteio(semente: string): () => number {
  let h = 1779033703 ^ semente.length;
  for (let i = 0; i < semente.length; i++) {
    h = Math.imul(h ^ semente.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/**
 * O lugar na curva: com 3 perguntas, as pontuações possíveis são poucas (0, 11, 22…), e sem
 * espalhar todo mundo cairia em 10 pontos empilhados. Cada pessoa anda um pouco na curva (sem sair
 * da faixa dela) e se afasta um pouco do traço, para cima ou para baixo, mais perto dele do que longe.
 *
 * O lugar solto da coleta: sorteado só pelo id da resposta, sem nada do resultado. Assim, enquanto
 * a sala responde, o telão não entrega a faixa de ninguém (nem a da primeira pessoa).
 */
export function desenharPontos(
  pontos: PontoSala[],
  faixas: FaixaTelao[],
  g: GeometriaCurva,
  banda: number,
  raio: number,
): PontoDesenhado[] {
  const limites = new Map(faixas.map((f) => [f.codigo, f]));
  const xMin = g.x(0);
  const xMax = g.x(1);
  return pontos.map((p) => {
    const aleatorio = sorteio(p.id);
    const faixa = limites.get(p.faixa);
    const minimo = faixa ? faixa.minima : 0;
    const maximo = faixa ? faixa.maxima + 0.49 : 100;
    const indice = Math.min(maximo, Math.max(minimo, p.pontuacao + (aleatorio() - 0.5) * 9));
    const t = posicaoNaCurva(indice);
    const base = g.ponto(t);
    // A normal do traço nesse ponto: a nuvem acompanha a inclinação da curva.
    const antes = g.ponto(t - 0.002);
    const depois = g.ponto(t + 0.002);
    const dx = depois.x - antes.x;
    const dy = depois.y - antes.y;
    const tamanho = Math.hypot(dx, dy) || 1;
    const distancia = (aleatorio() + aleatorio() - 1) * banda;
    const x = +(base.x + (-dy / tamanho) * distancia).toFixed(1);
    const y = +Math.min(g.base - raio - 2, base.y + (dx / tamanho) * distancia).toFixed(1);

    // Solto na coleta: em qualquer lugar acima da linha de base, flutuando devagar.
    const soltoX = xMin + 24 + aleatorio() * (xMax - xMin - 48);
    const soltoY = raio + 16 + aleatorio() * (g.base - 2 * raio - 34);
    const sentido = aleatorio() < 0.5 ? -1 : 1;
    const fx = sentido * (6 + aleatorio() * 12);
    const fy = 5 + aleatorio() * 9;
    const ciclo = 7000 + aleatorio() * 7000;
    const fase = aleatorio() * ciclo;
    const viagem = aleatorio() * 700;
    const brilho = 0.55 + aleatorio() * 0.4;
    const varredura = ((x - xMin) / (xMax - xMin)) * 1400;
    const variaveis: [string, number][] = [
      ['dx', soltoX - x],
      ['dy', soltoY - y],
      ['fx', fx],
      ['fy', fy],
      ['ciclo', ciclo],
      ['fase', fase],
      ['viagem', viagem],
      ['varredura', varredura],
      ['brilho', brilho],
    ];
    return {
      id: p.id,
      x,
      y,
      faixa: p.faixa,
      estilo: variaveis.map(([nome, valor]) => `--${nome}:${+valor.toFixed(2)}`).join(';'),
    };
  });
}

/** O tamanho do ponto diminui quando a sala enche (300 pessoas ainda cabem sem virar mancha). */
export function raioDoPonto(total: number): number {
  return Math.min(9, Math.max(4.6, 9.5 - total / 70));
}

/** Reparte `partes` em inteiros proporcionais às quantidades, somando exatamente `partes` (maior resto). */
export function distribuir(quantidades: number[], partes: number): number[] {
  const total = quantidades.reduce((a, b) => a + b, 0);
  if (!total) return quantidades.map(() => 0);
  const exatos = quantidades.map((q) => (q / total) * partes);
  const inteiros = exatos.map(Math.floor);
  let falta = partes - inteiros.reduce((a, b) => a + b, 0);
  const ordem = exatos.map((e, i) => ({ i, resto: e - Math.floor(e) })).sort((a, b) => b.resto - a.resto);
  for (const { i } of ordem) {
    if (falta <= 0) break;
    inteiros[i]++;
    falta--;
  }
  return inteiros;
}

/** Percentuais inteiros que somam 100 (maior resto), na ordem das faixas. */
export function percentuais(quantidades: number[]): number[] {
  return distribuir(quantidades, 100);
}

const NA_FAIXA: Record<string, string> = {
  TRAVADA: 'com a carreira travada',
  PLATO: 'no platô',
  ASCENSAO: 'em ascensão',
};

export interface FaixaNaSala {
  codigo: string;
  titulo: string;
  leitura: string | null;
  quantidade: number;
  percentual: number;
}

/** "A maioria desta sala está no platô", ou "dividida" quando nenhuma faixa domina. */
export function tituloDaSala(faixas: FaixaNaSala[]): string {
  const comGente = faixas.filter((f) => f.quantidade > 0);
  const maior = [...comGente].sort((a, b) => b.quantidade - a.quantidade)[0];
  if (!maior) return 'A curva desta sala';
  const empate = comGente.filter((f) => f.quantidade === maior.quantidade).length > 1;
  if (empate || maior.percentual < 40) return 'Esta sala está dividida entre as faixas';
  const onde = NA_FAIXA[maior.codigo] ?? maior.titulo.toLocaleLowerCase('pt-BR');
  if (maior.percentual === 100) return `Toda esta sala está ${onde}`;
  if (maior.percentual > 50) return `A maioria desta sala está ${onde}`;
  if (maior.percentual === 50) return `Metade desta sala está ${onde}`;
  return `Quase metade desta sala está ${onde}`;
}

/** A faixa que domina a sala (null se nenhuma domina): a legenda da revelação é dela. */
export function faixaQueDomina(faixas: FaixaNaSala[]): FaixaNaSala | null {
  const comGente = faixas.filter((f) => f.quantidade > 0);
  const maior = [...comGente].sort((a, b) => b.quantidade - a.quantidade)[0];
  if (!maior || maior.percentual < 40) return null;
  return comGente.filter((f) => f.quantidade === maior.quantidade).length > 1 ? null : maior;
}

/**
 * O trecho da curva de cada faixa (de t a t), para as faixas da revelação. Ascensão fica na
 * subida, à esquerda; travada, na queda, à direita.
 */
export function trechoDaFaixa(f: { minima: number; maxima: number }): { de: number; ate: number } {
  const a = posicaoNaCurva(Math.min(100, f.maxima + 0.5));
  const b = posicaoNaCurva(Math.max(0, f.minima - 0.5));
  return { de: Math.min(a, b), ate: Math.max(a, b) };
}

// ------------------------------------------------------------------ o fecho: o diagnóstico da sala

/** A sala em 10 pessoas, da esquerda para a direita: primeiro as paradas (travada e platô). */
const ORDEM_DA_SALA = ['TRAVADA', 'PLATO', 'ASCENSAO'] as const;

/** Uma constatação por pergunta: quanto da sala escolheu as respostas que mais travam a carreira. */
export interface ConstatacaoDaSala {
  dimensao: string | null;
  percentual: number;
  /** O que vem depois do percentual: "não investem de forma estruturada no próprio desenvolvimento...". */
  texto: string;
  /** A constatação mais forte: ganha a cor de destaque. */
  maior: boolean;
}

export interface DiagnosticoDaSala {
  total: number;
  /** As 10 pessoas que representam a sala (códigos de faixa), as paradas primeiro. */
  pessoas: string[];
  /** Quantas das 10 estão no veredito: as paradas, ou as em ascensão quando elas são a maioria. */
  emCadaDez: number;
  parada: boolean;
  /** "líderes desta sala estão com a carreira parada." (vem depois de "8 em cada 10"). */
  frase: string;
  complemento: string;
  constatacoes: ConstatacaoDaSala[];
  /** O recado para a empresa (o RH na plateia). */
  custo: { rotulo: string; texto: string; fonte: string | null };
}

/**
 * O fecho do telão: o veredito da sala em 10 pessoas ("8 em cada 10 líderes desta sala estão com
 * a carreira parada", juntando travada e platô), uma constatação por pergunta (as respostas da
 * metade de baixo da escala, com o alerta escrito na pergunta) e o recado para a empresa.
 */
export function diagnosticoDaSala(
  porFaixa: Record<string, number>,
  perguntas: PerguntaTelao[],
  porOpcao: Record<string, number>,
): DiagnosticoDaSala {
  const quantidades = ORDEM_DA_SALA.map((codigo) => porFaixa[codigo] ?? 0);
  const total = quantidades.reduce((a, b) => a + b, 0);
  const dez = distribuir(quantidades, 10);
  const pessoas = ORDEM_DA_SALA.flatMap((codigo, i) => Array.from({ length: dez[i] }, () => codigo as string));
  // Metade ou mais parada já é o veredito: o empate pesa para o lado que pede atenção.
  const parada = (quantidades[0] + quantidades[1]) * 2 >= total;

  const constatacoes = perguntas.map((p) => {
    const contagens = p.opcoes.map((o) => porOpcao[o.id] ?? 0);
    const respostas = contagens.reduce((a, b) => a + b, 0);
    const travam = p.opcoes.reduce((soma, o, i) => soma + (o.nivel < 50 ? contagens[i] : 0), 0);
    return {
      dimensao: p.dimensao,
      percentual: respostas ? Math.round((travam / respostas) * 100) : 0,
      texto:
        p.alerta ??
        `escolheram as respostas que mais travam a carreira${p.dimensao ? ' em ' + p.dimensao.toLocaleLowerCase('pt-BR') : ''}`,
      maior: false,
    };
  });
  // A constatação mais forte ganha destaque (todas, se empatarem).
  const maior = Math.max(0, ...constatacoes.map((c) => c.percentual));
  for (const c of constatacoes) c.maior = maior > 0 && c.percentual === maior;

  return {
    total,
    pessoas,
    emCadaDez: parada ? dez[0] + dez[1] : dez[2],
    parada,
    frase: parada ? 'líderes desta sala estão com a carreira parada.' : 'líderes desta sala estão com a carreira em ascensão.',
    complemento: parada
      ? 'Travada ou no platô. E carreira parada não fica parada: sem uma decisão, ela começa a cair.'
      : 'Carreira em movimento. O desafio agora é sustentar a subida, antes que ela vire platô.',
    constatacoes,
    custo: parada
      ? {
          rotulo: 'O que isso custa para a empresa',
          texto:
            'O líder direto responde por pelo menos 70% da variação no engajamento da equipe. Cada carreira parada leva um time junto.',
          fonte: 'Gallup',
        }
      : {
          rotulo: 'O risco para a empresa',
          texto: 'Líder em ascensão que não enxerga o próximo passo aqui dentro vai buscá-lo no mercado.',
          fonte: null,
        },
  };
}

/** Cor da barra de uma opção: da cor da faixa travada (nível 0) à de ascensão (nível 100). */
export function corDoNivel(nivel: number): string {
  if (nivel <= 50) {
    return `color-mix(in oklch, var(--tl-plato) ${Math.round((nivel / 50) * 100)}%, var(--tl-travada))`;
  }
  return `color-mix(in oklch, var(--tl-ascensao) ${Math.round(((nivel - 50) / 50) * 100)}%, var(--tl-plato))`;
}
