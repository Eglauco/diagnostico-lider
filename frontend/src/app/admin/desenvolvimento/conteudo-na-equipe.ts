import { numero } from '../../compartilhado/formatos';
import { modulosVistos } from '../../portal/aulas-vistas';
import { Aula, aulasDe, Categoria, Titulo, umVideoSo } from '../../portal/catalogo';
import { letraDa, NOTA_DE_APROVACAO, notaDe } from './avaliacoes-do-lider';
import {
  categoriaDoConteudo,
  CategoriaDoConteudo,
  chegouNaAula,
  ConteudoDoLider,
  EvolucaoDoLider,
  soma,
} from './dados-exemplo';
import type { ConteudoNoTime, LiderCompleto } from './dados-time';
import { EstiloSituacao, haQuanto, porcentagem } from './situacoes';
import { blocoDaHora, diaDaSemana, diasAtras, usoDe, UsoDoLider } from './uso-real';

/**
 * O painel de um conteúdo na aba Desenvolvimento: como os líderes (do cargo escolhido) evoluem nele, aula
 * a aula. Junta o que a aba já tem (o andamento de cada líder, a avaliação que deu, as indicações e o tempo
 * dos últimos 91 dias) com o que o servidor manda quando o painel abre: quando cada um começou, o tempo em
 * cada aula desde sempre, as notas das avaliações dos módulos e, só no painel do administrador, as
 * respostas da primeira tentativa. As mesmas contas servem a tela, o PDF e a planilha.
 */

// ---------------------------------------------------------------- o que o servidor manda

/** O que GET .../desenvolvimento/conteudos/{conteudo} entrega. */
export interface ConteudoDoServidor {
  /** Hoje em Brasília (AAAA-MM-DD). */
  hoje: string;
  /** Quem assistiu ao conteúdo ou fez uma avaliação dele. */
  lideres: LiderNoConteudoDoServidor[];
  /** Só no painel do administrador: as perguntas das avaliações como os líderes viram por último, com a certa. */
  perguntas: PerguntaDoServidor[] | null;
}

export interface LiderNoConteudoDoServidor {
  /** O id do líder na participação. */
  lider: number;
  /** A primeira e a última hora em que assistiu (null: só fez avaliação). */
  comecou: string | null;
  ultimaVez: string | null;
  /** O tempo no conteúdo, desde sempre. */
  segundos: number;
  /** Os segundos de cada aula ("a" + id); a aula vazia ("") é o tempo de antes de o portal guardar a aula. */
  aulas: Record<string, number>;
  /** Da mais antiga para a mais nova, só com a nota. */
  tentativas: {
    modulo: number;
    numero: number;
    iniciadaEm: string;
    terminadaEm: string;
    acertos: number;
    total: number;
    aparelho: string;
  }[];
  /** Só no painel do administrador: as respostas da primeira tentativa de cada módulo. */
  respostas:
    | {
        modulo: number;
        pergunta: string;
        marcada: string | null;
        acertou: boolean;
        segundos: number;
      }[]
    | null;
}

export interface PerguntaDoServidor {
  modulo: number;
  id: string;
  enunciado: string;
  alternativas: { id: string; texto: string; certa: boolean }[];
  explicacao: string | null;
}

// ---------------------------------------------------------------- o painel

/** Onde o líder está no conteúdo. Parou: começou, não concluiu e não avança há 14 dias ou mais. */
export type EstadoNoConteudo = 'parou' | 'andamento' | 'concluiu' | 'naoComecou' | 'semAcesso';

/** A ordem da lista (quem precisa de atenção primeiro) e das contagens. */
export const ORDEM_DOS_ESTADOS: EstadoNoConteudo[] = [
  'parou',
  'andamento',
  'concluiu',
  'naoComecou',
  'semAcesso',
];

/** As mesmas famílias de cor das situações: verde concluiu, vermelho parou, cinza o resto. */
export const ESTADOS_NO_CONTEUDO: Record<EstadoNoConteudo, EstiloSituacao & { plural: string }> = {
  parou: {
    rotulo: 'Parou',
    plural: 'Pararam',
    cor: 'var(--color-travada)',
    fundo: '#FDEDEF',
    texto: '#A52B40',
  },
  andamento: {
    rotulo: 'Em andamento',
    plural: 'Em andamento',
    cor: 'var(--color-abeto-2)',
    fundo: 'var(--color-nevoa-2)',
    texto: 'var(--color-abeto)',
  },
  concluiu: {
    rotulo: 'Concluiu',
    plural: 'Concluíram',
    cor: 'var(--color-ascensao)',
    fundo: '#E2F2EA',
    texto: '#17714A',
  },
  naoComecou: {
    rotulo: 'Não começou',
    plural: 'Não começaram',
    cor: 'var(--color-linha)',
    fundo: 'var(--color-nevoa)',
    texto: 'var(--color-abeto-2)',
  },
  semAcesso: {
    rotulo: 'Sem acesso ao portal',
    plural: 'Sem acesso ao portal',
    cor: 'var(--color-nevoa)',
    fundo: 'var(--color-nevoa)',
    texto: 'var(--color-abeto-2)',
  },
};

/** Sem avançar por tantos dias (e sem concluir), o líder parou no conteúdo: a mesma conta dos cartões. */
export const PAROU_HA = 14;

/** Reviu a aula: o tempo nela passou da duração em 15% (e em pelo menos 30 segundos). */
const REVIU = 1.15;

export type Curtida = 'amei' | 'gostei' | 'nao';

export interface AulaNoPainel {
  /** A posição no conteúdo (0: a primeira). */
  indice: number;
  id: string;
  /** "Aula 3" ou, com mais de um módulo, "Módulo 2 · Aula 3". */
  rotulo: string;
  nome: string;
  modulo: number;
  /** A duração, em segundos. */
  duracao: number;
  /** Quantos dos que começaram chegaram a ela. */
  chegaram: number;
  /** Quantos a menos que na aula anterior (0 na primeira). */
  queda: number;
  /** Quem parou nela (14 dias ou mais), com o ponto do vídeo em que parou. */
  parados: ParadoNaAula[];
  /** Quantos estão nela agora, avançando. */
  agora: number;
  /** O tempo assistido nela, desde que o portal guarda a aula (null: ninguém tem tempo guardado nela). */
  segundos: number | null;
  /** Quantos têm tempo guardado nela e quantos passaram da duração (reviram). */
  assistiram: number;
  reviram: number;
}

export interface ParadoNaAula {
  e: EvolucaoDoLider;
  /** Há quantos dias não avança. */
  ha: number;
  /** O ponto do vídeo em que parou e a duração (null: o portal não guardou). */
  segundos: number | null;
  duracao: number | null;
}

export interface LiderNoPainel {
  e: EvolucaoDoLider;
  estado: EstadoNoConteudo;
  /** 0 a 1. */
  progresso: number;
  /** A aula em que está (null nos concluídos e em quem não começou). */
  aula: AulaNoPainel | null;
  /** O ponto do vídeo da aula atual (null: o portal não guardou). */
  noVideo: { segundos: number; duracao: number } | null;
  /** Dias desde a última aula assistida. */
  ultimaHa: number | null;
  /** Dias desde a primeira vez que assistiu (null enquanto o servidor não responde, ou sem tempo guardado). */
  comecouHa: number | null;
  concluidoHa: number | null;
  /** Do primeiro play à conclusão, em dias. */
  diasParaConcluir: number | null;
  /** O tempo no conteúdo: desde sempre pelo servidor, ou dos últimos 91 dias enquanto ele não responde. */
  segundos: number;
  curtida: Curtida | null;
  /** A média dos módulos feitos: a nota da 1ª tentativa e a melhor de cada um. */
  notas: { primeira: number; melhor: number; tentativas: number; modulos: number } | null;
  /** Há quantos dias a equipe indicou este conteúdo (null: não indicou). */
  indicadoHa: number | null;
}

export interface PerguntaNaEquipe {
  id: string;
  /** A posição no módulo (1: a primeira). */
  numero: number;
  enunciado: string;
  explicacao: string | null;
  /** Quantos viram a pergunta na primeira tentativa, quantos acertaram e quantos deixaram em branco. */
  responderam: number;
  acertaram: number;
  emBranco: number;
  /** O tempo médio até confirmar, de quem marcou uma alternativa. */
  segundos: number | null;
  alternativas: { letra: string; texto: string; certa: boolean; vezes: number }[];
  /** A alternativa errada mais marcada (null: ninguém errou marcando uma). */
  erro: { letra: string; texto: string; vezes: number } | null;
}

export interface AvaliacaoNaEquipe {
  modulo: number;
  nome: string;
  /** As perguntas da avaliação, no portal de hoje. */
  perguntas: number;
  /** Quem terminou as aulas do módulo (a avaliação fica liberada) e quantos fizeram. */
  viram: number;
  fizeram: number;
  /** Viram o módulo e ainda não fizeram a avaliação. */
  faltam: EvolucaoDoLider[];
  passaramDePrimeira: number;
  /** Passaram depois de refazer. */
  passaramDepois: number;
  /** A melhor nota ainda abaixo de 7,0. */
  abaixo: EvolucaoDoLider[];
  mediaPrimeira: number | null;
  mediaMelhor: number | null;
  tentativasPorLider: number | null;
  /** A melhor nota de cada um, em faixas: abaixo de 5, de 5 a 6,9, de 7 a 8,9 e de 9 a 10. */
  faixas: number[];
  /** Só no painel do administrador: cada pergunta pela primeira tentativa. */
  detalhe: PerguntaNaEquipe[] | null;
}

export interface ModuloNoPainel {
  numero: number;
  nome: string;
  aulas: AulaNoPainel[];
  avaliacao: AvaliacaoNaEquipe | null;
}

export interface PainelDoConteudo {
  titulo: Titulo;
  categoria: CategoriaDoConteudo;
  umVideo: boolean;
  variosModulos: boolean;
  /** A soma das aulas, em segundos. */
  duracao: number;
  aulas: AulaNoPainel[];
  modulos: ModuloNoPainel[];
  /** Os líderes do cargo escolhido, quem precisa de atenção primeiro. */
  lideres: LiderNoPainel[];
  contagem: Record<EstadoNoConteudo, number>;
  comAcesso: number;
  comecaram: number;
  /** Concluíram, dos que começaram (null: ninguém começou). */
  taxa: number | null;
  /** A mesma conta nos outros conteúdos que o time começou (null: nenhum outro). */
  taxaDoTime: number | null;
  /** A aula com mais gente parada (null: ninguém parou). */
  ondeParam: AulaNoPainel | null;
  /** A aula com a maior queda em relação à anterior (null: nenhuma queda). */
  maiorQueda: AulaNoPainel | null;
  curtidas: { amei: number; gostei: number; nao: number; total: number; parte: number | null };
  /** A parte que gostou nos outros conteúdos que o time avaliou. */
  gostaramDoTime: number | null;
  /** No período escolhido: os minutos assistidos e quantos assistiram. */
  minutosNoPeriodo: number;
  lideresNoPeriodo: number;
  /** A mediana dos dias do primeiro play à conclusão (null: nenhuma conclusão com o começo guardado). */
  diasParaConcluir: number | null;
  /** Indicados pela equipe e, deles, quantos começaram e concluíram. */
  indicacoes: { total: number; comecaram: number; concluiram: number };
  /** As últimas 12 semanas (a última é a atual): minutos, quantos começaram e quantos concluíram. */
  semanas: { minutos: number[]; comecos: number[]; conclusoes: number[] };
  /** Quando assistem no período: minutos por dia da semana (linhas) e bloco do dia (colunas). */
  horarios: {
    celulas: number[][];
    maximo: number;
    minutos: number;
    pico: { dia: number; bloco: number } | null;
    celular: number;
  };
  /** Há tempo guardado por aula (o portal passou a guardar a aula; o tempo de antes conta só no total). */
  comTempoPorAula: boolean;
  /** O tempo de antes de o portal guardar a aula, em segundos. */
  semAula: number;
  avaliacoes: AvaliacaoNaEquipe[];
  frase: string;
}

export interface FontesDoConteudo {
  titulo: Titulo;
  categorias: readonly Categoria[];
  linhas: readonly LiderCompleto[];
  /** O uso que o servidor mandou com a aba, pelo id do líder (o ponto do vídeo em que cada um está). */
  usos: ReadonlyMap<number, UsoDoLider>;
  hoje: string;
  /** O período escolhido na aba, em dias. */
  periodo: number;
  /** null enquanto o servidor não responde. */
  servidor: ConteudoDoServidor | null;
  /** Quando a equipe indicou este conteúdo ao líder (milissegundos; null: não indicou). */
  indicadoEm: (liderId: number) => number | null;
  /** Os conteúdos que o time começou (a comparação). */
  doTime: readonly ConteudoNoTime[];
}

const duracaoDa = (a: Aula) => a.segundos ?? a.minutos * 60;

/** "4:10" ou "1:02:30": o ponto do vídeo. */
export function pontoDoVideo(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** O que o relatório do conteúdo quer dizer com cada coisa: no fim do PDF e da planilha. */
export function comoLerOConteudo(
  periodo: number,
  cargo: string | null,
  conteudo: { umVideo: boolean; comNotas: boolean },
): string[] {
  const { umVideo, comNotas } = conteudo;
  return [
    `Parou: começou, não concluiu e não avança há ${PAROU_HA} dias ou mais. Em andamento: avançou nos últimos ${PAROU_HA} dias.`,
    `Concluir é ver ${umVideo ? 'o vídeo até o fim' : 'todas as aulas'}. Rever depois de concluir não tira a conclusão.`,
    ...(umVideo
      ? []
      : [
          'Chegaram a uma aula: os que já a viram ou estão nela. A queda é quantos a menos que na aula anterior.',
        ]),
    umVideo
      ? 'Reviu: o tempo no vídeo passou da duração dele (assistiu de novo uma parte).'
      : 'Reviu: o tempo na aula passou da duração dela (assistiu de novo uma parte).',
    'Gostaram: de quem avaliou o conteúdo no portal (Amei, Gostei ou Não gostei), a parte que amou ou gostou.',
    'Tempo até concluir: a mediana, do primeiro play à conclusão. Metade dos que concluíram levou até isso.',
    ...(comNotas
      ? [
          `As notas vão de 0 a 10 e passam com ${NOTA_DE_APROVACAO},0. A 1ª tentativa mostra o que o líder já sabia; a melhor, se passou.`,
        ]
      : []),
    `O tempo assistido e os horários cobrem os últimos ${periodo} dias; as semanas, as últimas 12. Datas e horas no horário de Brasília.`,
    ...(cargo ? [`Só os líderes de ${cargo}, o cargo escolhido na aba.`] : []),
  ];
}

/** "Parou na Aula 3, em 4:10 de 12:00 · sem avançar há 3 semanas": onde o líder está no conteúdo (a lista, o PDF e o Excel). */
export function ondeEstaNoConteudo(l: LiderNoPainel, umVideo: boolean): string {
  switch (l.estado) {
    case 'concluiu':
      return `Concluiu ${haQuanto(l.concluidoHa)}${l.diasParaConcluir !== null ? `, ${l.diasParaConcluir <= 1 ? 'em 1 dia' : `em ${l.diasParaConcluir} dias`}` : ''}`;
    case 'parou':
    case 'andamento': {
      // "na Aula 2 do Módulo 1" ou "no vídeo", com o ponto do vídeo em que está.
      const aula = umVideo || !l.aula ? 'no vídeo' : naAula(l.aula.rotulo);
      const video = l.noVideo
        ? `, em ${pontoDoVideo(l.noVideo.segundos)} de ${pontoDoVideo(l.noVideo.duracao)}`
        : '';
      const inicio =
        l.estado === 'parou'
          ? `Parou ${aula}`
          : aula.charAt(0).toLocaleUpperCase('pt-BR') + aula.slice(1);
      return `${inicio}${video} · ${l.estado === 'parou' ? 'sem avançar ' : 'última vez '}${haQuanto(l.ultimaHa)}`;
    }
    case 'naoComecou':
      return l.indicadoHa !== null
        ? `Não começou · indicado ${haQuanto(l.indicadoHa)}`
        : 'Ainda não começou';
    case 'semAcesso':
      return 'Ainda não criou o acesso ao portal';
  }
}

/** "em 4:10 de 12:00 · há 3 semanas": onde um parado parou. */
export function ondeParouNaAula(x: ParadoNaAula): string {
  return `${x.segundos !== null && x.duracao ? `em ${pontoDoVideo(x.segundos)} de ${pontoDoVideo(x.duracao)} · ` : ''}${haQuanto(x.ha)}`;
}

const media = (valores: number[]) => (valores.length ? soma(valores) / valores.length : null);

function mediana(valores: number[]): number | null {
  if (!valores.length) return null;
  const ordem = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordem.length / 2);
  return ordem.length % 2 ? ordem[meio] : Math.round((ordem[meio - 1] + ordem[meio]) / 2);
}

/** A semana (0 a 11; 11 é a atual) de tantos dias atrás, como as semanas da aba (null: antes delas). */
const semanaDe = (dias: number) => (dias >= 0 && dias < 84 ? 11 - Math.floor(dias / 7) : null);

/** O líder no painel, com o andamento dele no conteúdo (nulo: não começou), de onde saem as contas de cada aula. */
type LiderNaConta = LiderNoPainel & { c: ConteudoDoLider | null; indice: number | null };

/** O líder já viu todas as aulas do módulo (ou concluiu o conteúdo): a avaliação é o passo dele. */
const viuOModulo = (c: ConteudoDoLider, modulo: number) =>
  modulosVistos(c.titulo, { vistas: [...c.vistas], concluido: c.concluidoHa !== null }).some(
    (m) => m.numero === modulo,
  );

export function painelDoConteudo(f: FontesDoConteudo): PainelDoConteudo {
  const t = f.titulo;
  const umVideo = umVideoSo(t);
  const variosModulos = (t.modulos?.length ?? 0) > 1;
  const doCatalogo = aulasDe(t);
  const indicePorId = new Map(doCatalogo.map((a, i) => [a.id, i]));
  const doServidor = new Map((f.servidor?.lideres ?? []).map((x) => [x.lider, x]));
  const moduloDaAula = new Map(
    t.modulos?.flatMap((m) => m.aulas.map((a) => [a.id, m.numero] as const)) ?? [],
  );

  // ---------------------------------------------------------------- cada líder
  const lideres = f.linhas.map(({ e }): LiderNaConta => {
    const uso = usoDe(e);
    const p = f.usos.get(e.lider.id)?.progresso?.[t.id] ?? null;
    const c = e.conteudos.find((x) => x.titulo.id === t.id) ?? null;
    const s = doServidor.get(e.lider.id) ?? null;
    const estado: EstadoNoConteudo =
      e.contaHa === null
        ? 'semAcesso'
        : !c
          ? 'naoComecou'
          : c.concluidoHa !== null
            ? 'concluiu'
            : c.ultimaHa >= PAROU_HA
              ? 'parou'
              : 'andamento';
    const indice = c && c.concluidoHa === null ? c.indice : null;
    const noVideo =
      indice !== null && p?.aula === doCatalogo[indice]?.id && p.duracao && p.duracao > 0
        ? { segundos: p.segundos ?? 0, duracao: p.duracao }
        : null;
    const comecouHa = s?.comecou ? diasAtras(s.comecou, f.hoje) : null;
    const concluidoHa = c?.concluidoHa ?? null;
    const noConteudo = (uso?.horas ?? []).filter((h) => h.conteudo === t.id);
    const porModulo = new Map<
      number,
      { primeira: number | null; melhor: number; tentativas: number }
    >();
    for (const x of s?.tentativas ?? []) {
      const nota = notaDe(x.acertos, x.total);
      const atual = porModulo.get(x.modulo) ?? { primeira: null, melhor: 0, tentativas: 0 };
      if (x.numero === 1 || atual.primeira === null) atual.primeira = nota;
      atual.melhor = Math.max(atual.melhor, nota);
      atual.tentativas++;
      porModulo.set(x.modulo, atual);
    }
    const modulos = [...porModulo.values()];
    const curtida = uso?.avaliacoes[t.id];
    const indicadoEm = f.indicadoEm(e.lider.id);
    return {
      e,
      c,
      estado,
      indice,
      progresso: estado === 'concluiu' ? 1 : (c?.progresso ?? 0),
      aula: null,
      noVideo,
      ultimaHa: c?.ultimaHa ?? null,
      comecouHa,
      concluidoHa,
      diasParaConcluir:
        comecouHa !== null && concluidoHa !== null ? Math.max(0, comecouHa - concluidoHa) : null,
      segundos: s ? s.segundos : soma(noConteudo.map((h) => h.segundos)),
      curtida: curtida === 'amei' || curtida === 'gostei' || curtida === 'nao' ? curtida : null,
      notas: modulos.length
        ? {
            primeira:
              Math.round((soma(modulos.map((m) => m.primeira ?? m.melhor)) * 10) / modulos.length) /
              10,
            melhor: Math.round((soma(modulos.map((m) => m.melhor)) * 10) / modulos.length) / 10,
            tentativas: soma(modulos.map((m) => m.tentativas)),
            modulos: modulos.length,
          }
        : null,
      indicadoHa: indicadoEm !== null ? diasAtras(indicadoEm, f.hoje) : null,
    };
  });

  const comecados = lideres.filter(
    (l) => l.estado === 'parou' || l.estado === 'andamento' || l.estado === 'concluiu',
  );

  // ---------------------------------------------------------------- o tempo em cada aula
  const ids = new Set(f.linhas.map((l) => l.e.lider.id));
  const porAula = new Map<string, { segundos: number; assistiram: number; reviram: number }>();
  let semAula = 0;
  for (const s of f.servidor?.lideres ?? []) {
    if (!ids.has(s.lider)) continue;
    for (const [id, segundos] of Object.entries(s.aulas)) {
      if (!id || !indicePorId.has(id)) {
        semAula += segundos;
        continue;
      }
      const duracao = duracaoDa(doCatalogo[indicePorId.get(id)!]);
      const atual = porAula.get(id) ?? { segundos: 0, assistiram: 0, reviram: 0 };
      atual.segundos += segundos;
      if (segundos > 0) atual.assistiram++;
      if (duracao > 0 && segundos > Math.max(duracao * REVIU, duracao + 30)) atual.reviram++;
      porAula.set(id, atual);
    }
  }

  // ---------------------------------------------------------------- aula a aula
  const aulas: AulaNoPainel[] = doCatalogo.map((a, i) => {
    const chegaram = comecados.filter((l) => l.c && chegouNaAula(l.c, i)).length;
    const tempo = porAula.get(a.id);
    const modulo = moduloDaAula.get(a.id) ?? 1;
    return {
      indice: i,
      id: a.id,
      rotulo: umVideo
        ? 'O vídeo'
        : variosModulos
          ? `Módulo ${modulo} · Aula ${a.numero}`
          : `Aula ${a.numero}`,
      nome: a.nome,
      modulo,
      duracao: duracaoDa(a),
      chegaram,
      queda: 0,
      parados: [],
      agora: 0,
      segundos: tempo ? tempo.segundos : null,
      assistiram: tempo?.assistiram ?? 0,
      reviram: tempo?.reviram ?? 0,
    };
  });
  aulas.forEach((a, i) => (a.queda = i > 0 ? Math.max(0, aulas[i - 1].chegaram - a.chegaram) : 0));
  for (const l of lideres) {
    if (l.indice === null) continue;
    const aula = aulas[l.indice];
    if (!aula) continue;
    l.aula = aula;
    if (l.estado === 'parou')
      aula.parados.push({
        e: l.e,
        ha: l.ultimaHa ?? PAROU_HA,
        segundos: l.noVideo?.segundos ?? null,
        duracao: l.noVideo?.duracao ?? null,
      });
    else aula.agora++;
  }
  for (const a of aulas) a.parados.sort((x, y) => (x.segundos ?? 0) - (y.segundos ?? 0));
  const ondeParam = aulas.reduce<AulaNoPainel | null>(
    (melhor, a) =>
      a.parados.length && (!melhor || a.parados.length > melhor.parados.length) ? a : melhor,
    null,
  );
  const maiorQueda = aulas.reduce<AulaNoPainel | null>(
    (melhor, a) => (a.queda > 0 && (!melhor || a.queda > melhor.queda) ? a : melhor),
    null,
  );

  // ---------------------------------------------------------------- as avaliações dos módulos
  const perguntasDoServidor = f.servidor?.perguntas ?? null;
  const avaliacoes: AvaliacaoNaEquipe[] = (t.modulos ?? [])
    .filter(
      (m) =>
        (m.perguntas?.length ?? 0) > 0 ||
        f.servidor?.lideres.some((s) => s.tentativas.some((x) => x.modulo === m.numero)),
    )
    .map((m) => {
      // O catálogo pode vir sem as perguntas: vale o total das tentativas.
      const totais = (f.servidor?.lideres ?? []).flatMap((s) =>
        s.tentativas.filter((x) => x.modulo === m.numero).map((x) => x.total),
      );
      const perguntas = m.perguntas?.length || Math.max(0, ...totais);
      return avaliacaoDoModulo(
        m.numero,
        m.nome,
        perguntas,
        lideres,
        comecados,
        doServidor,
        perguntasDoServidor,
      );
    });
  const avaliacaoPorModulo = new Map(avaliacoes.map((a) => [a.modulo, a]));
  const modulos: ModuloNoPainel[] = (t.modulos ?? []).map((m) => ({
    numero: m.numero,
    nome: m.nome,
    aulas: aulas.filter((a) => a.modulo === m.numero),
    avaliacao: avaliacaoPorModulo.get(m.numero) ?? null,
  }));

  // ---------------------------------------------------------------- o tempo: período, semanas e horários
  const semanas = {
    minutos: Array<number>(12).fill(0),
    comecos: Array<number>(12).fill(0),
    conclusoes: Array<number>(12).fill(0),
  };
  const celulas = Array.from({ length: 7 }, () => Array<number>(7).fill(0));
  let segundosNoPeriodo = 0;
  let noCelular = 0;
  let lideresNoPeriodo = 0;
  for (const l of lideres) {
    let assistiu = false;
    for (const h of usoDe(l.e)?.horas ?? []) {
      if (h.conteudo !== t.id) continue;
      const semana = semanaDe(h.dia);
      if (semana !== null) semanas.minutos[semana] += h.segundos / 60;
      if (h.dia >= f.periodo) continue;
      assistiu = true;
      segundosNoPeriodo += h.segundos;
      if (h.celular) noCelular += h.segundos;
      celulas[diaDaSemana(h.dia, f.hoje)][blocoDaHora(h.hora)] += h.segundos / 60;
    }
    if (assistiu) lideresNoPeriodo++;
    const comeco = l.comecouHa !== null ? semanaDe(l.comecouHa) : null;
    if (comeco !== null) semanas.comecos[comeco]++;
    const conclusao = l.concluidoHa !== null ? semanaDe(l.concluidoHa) : null;
    if (conclusao !== null) semanas.conclusoes[conclusao]++;
  }
  semanas.minutos = semanas.minutos.map(Math.round);
  const redondas = celulas.map((linha) => linha.map((m) => Math.round(m)));
  let pico: { dia: number; bloco: number } | null = null;
  redondas.forEach((linha, d) =>
    linha.forEach(
      (v, b) =>
        v > 0 && (!pico || v > redondas[pico.dia][pico.bloco]) && (pico = { dia: d, bloco: b }),
    ),
  );

  // ---------------------------------------------------------------- as contas do resumo
  const contagem = Object.fromEntries(
    ORDEM_DOS_ESTADOS.map((s) => [s, lideres.filter((l) => l.estado === s).length]),
  ) as Record<EstadoNoConteudo, number>;
  const comAcesso = lideres.length - contagem.semAcesso;
  const taxa = comecados.length ? contagem.concluiu / comecados.length : null;
  const outros = f.doTime.filter((c) => c.titulo.id !== t.id);
  const comecaramOutros = soma(outros.map((c) => c.comecaram));
  const avaliaramOutros = soma(outros.map((c) => c.avaliacoes));
  const curtidas = { amei: 0, gostei: 0, nao: 0 };
  for (const l of lideres) if (l.curtida) curtidas[l.curtida]++;
  const totalDeCurtidas = curtidas.amei + curtidas.gostei + curtidas.nao;
  const indicados = lideres.filter((l) => l.indicadoHa !== null);

  const painel: PainelDoConteudo = {
    titulo: t,
    categoria: categoriaDoConteudo(t, f.categorias),
    umVideo,
    variosModulos,
    duracao: soma(doCatalogo.map(duracaoDa)),
    aulas,
    modulos,
    lideres: ordenar(lideres).map(({ c: _, indice: __, ...l }) => l),
    contagem,
    comAcesso,
    comecaram: comecados.length,
    taxa,
    taxaDoTime: comecaramOutros ? soma(outros.map((c) => c.concluiram)) / comecaramOutros : null,
    ondeParam,
    maiorQueda,
    curtidas: {
      ...curtidas,
      total: totalDeCurtidas,
      parte: totalDeCurtidas ? (curtidas.amei + curtidas.gostei) / totalDeCurtidas : null,
    },
    gostaramDoTime: avaliaramOutros
      ? soma(outros.map((c) => (c.gostaram ?? 0) * c.avaliacoes)) / avaliaramOutros
      : null,
    minutosNoPeriodo: Math.round(segundosNoPeriodo / 60),
    lideresNoPeriodo,
    diasParaConcluir: mediana(
      lideres.flatMap((l) => (l.diasParaConcluir !== null ? [l.diasParaConcluir] : [])),
    ),
    indicacoes: {
      total: indicados.length,
      comecaram: indicados.filter((l) => l.estado !== 'naoComecou' && l.estado !== 'semAcesso')
        .length,
      concluiram: indicados.filter((l) => l.estado === 'concluiu').length,
    },
    semanas,
    horarios: {
      celulas: redondas,
      maximo: Math.max(1, ...redondas.flat()),
      minutos: Math.round(segundosNoPeriodo / 60),
      pico,
      celular: segundosNoPeriodo ? noCelular / segundosNoPeriodo : 0,
    },
    comTempoPorAula: [...porAula.values()].some((x) => x.segundos > 0),
    semAula,
    avaliacoes,
    frase: '',
  };
  painel.frase = fraseDoConteudo(painel);
  return painel;
}

/** Quem precisa de atenção primeiro: os que pararam (há mais tempo primeiro), os que avançam, os que concluíram, o resto. */
function ordenar<T extends LiderNoPainel>(lideres: T[]): T[] {
  return [...lideres].sort(
    (a, b) =>
      ORDEM_DOS_ESTADOS.indexOf(a.estado) - ORDEM_DOS_ESTADOS.indexOf(b.estado) ||
      (a.estado === 'parou' ? (b.ultimaHa ?? 0) - (a.ultimaHa ?? 0) : 0) ||
      (a.estado === 'concluiu'
        ? (a.concluidoHa ?? 0) - (b.concluidoHa ?? 0)
        : b.progresso - a.progresso) ||
      a.e.lider.nome.localeCompare(b.e.lider.nome, 'pt-BR'),
  );
}

function avaliacaoDoModulo(
  numero: number,
  nome: string,
  perguntas: number,
  lideres: LiderNaConta[],
  comecados: LiderNaConta[],
  doServidor: ReadonlyMap<number, LiderNoConteudoDoServidor>,
  perguntasDoServidor: PerguntaDoServidor[] | null,
): AvaliacaoNaEquipe {
  const viram = new Set(
    comecados.filter((l) => l.c && viuOModulo(l.c, numero)).map((l) => l.e.lider.id),
  );
  const primeiras: number[] = [];
  const melhores: number[] = [];
  const tentativas: number[] = [];
  const faixas = [0, 0, 0, 0];
  const abaixo: EvolucaoDoLider[] = [];
  let passaramDePrimeira = 0;
  let passaramDepois = 0;
  const fizeram = new Set<number>();
  for (const l of lideres) {
    const feitas =
      doServidor.get(l.e.lider.id)?.tentativas.filter((x) => x.modulo === numero) ?? [];
    if (!feitas.length) continue;
    fizeram.add(l.e.lider.id);
    const notas = feitas.map((x) => notaDe(x.acertos, x.total));
    const vez = feitas.find((x) => x.numero === 1) ?? feitas[0];
    const primeira = notaDe(vez.acertos, vez.total);
    const melhor = Math.max(...notas);
    primeiras.push(primeira);
    melhores.push(melhor);
    tentativas.push(feitas.length);
    faixas[melhor < 5 ? 0 : melhor < NOTA_DE_APROVACAO ? 1 : melhor < 9 ? 2 : 3]++;
    if (primeira >= NOTA_DE_APROVACAO) passaramDePrimeira++;
    else if (melhor >= NOTA_DE_APROVACAO) passaramDepois++;
    else abaixo.push(l.e);
  }
  const faltam = lideres
    .filter((l) => viram.has(l.e.lider.id) && !fizeram.has(l.e.lider.id))
    .map((l) => l.e);
  return {
    modulo: numero,
    nome,
    perguntas,
    viram: new Set([...viram, ...fizeram]).size,
    fizeram: fizeram.size,
    faltam,
    passaramDePrimeira,
    passaramDepois,
    abaixo,
    mediaPrimeira: media(primeiras),
    mediaMelhor: media(melhores),
    tentativasPorLider: media(tentativas),
    faixas,
    detalhe: perguntasDoServidor
      ? perguntasDoModulo(numero, lideres, doServidor, perguntasDoServidor)
      : null,
  };
}

/** Cada pergunta do módulo pela primeira tentativa de cada líder (só no painel do administrador). */
function perguntasDoModulo(
  modulo: number,
  lideres: LiderNoPainel[],
  doServidor: ReadonlyMap<number, LiderNoConteudoDoServidor>,
  perguntas: PerguntaDoServidor[],
): PerguntaNaEquipe[] {
  const respostas = lideres.flatMap(
    (l) => doServidor.get(l.e.lider.id)?.respostas?.filter((r) => r.modulo === modulo) ?? [],
  );
  return perguntas
    .filter((p) => p.modulo === modulo)
    .map((p, i) => {
      const dela = respostas.filter((r) => r.pergunta === p.id);
      const marcadas = new Map<string, number>();
      for (const r of dela)
        if (r.marcada) marcadas.set(r.marcada, (marcadas.get(r.marcada) ?? 0) + 1);
      const alternativas = p.alternativas.map((a, j) => ({
        letra: letraDa(j),
        texto: a.texto,
        certa: a.certa,
        vezes: marcadas.get(a.id) ?? 0,
      }));
      const erro =
        alternativas.filter((a) => !a.certa && a.vezes > 0).sort((a, b) => b.vezes - a.vezes)[0] ??
        null;
      const comResposta = dela.filter((r) => r.marcada);
      return {
        id: p.id,
        numero: i + 1,
        enunciado: p.enunciado,
        explicacao: p.explicacao,
        responderam: dela.length,
        acertaram: dela.filter((r) => r.acertou).length,
        emBranco: dela.length - comResposta.length,
        segundos: comResposta.length
          ? Math.round(soma(comResposta.map((r) => r.segundos)) / comResposta.length)
          : null,
        alternativas,
        erro: erro ? { letra: erro.letra, texto: erro.texto, vezes: erro.vezes } : null,
      };
    });
}

/** "na Aula 3", "na Aula 2 do Módulo 1" ou "no vídeo": a aula depois da preposição, nas frases. */
export function naAula(rotulo: string): string {
  const m = /^Módulo (\d+) · Aula (\d+)$/.exec(rotulo);
  if (m) return `na Aula ${m[2]} do Módulo ${m[1]}`;
  return rotulo === 'O vídeo' ? 'no vídeo' : `na ${rotulo}`;
}

/** "1 amou, 4 gostaram e 1 não gostou": só o que alguém marcou (no PDF e no Excel). */
export function textoDasCurtidas(c: { amei: number; gostei: number; nao: number }): string {
  const partes = [
    c.amei ? `${numero(c.amei)} ${c.amei === 1 ? 'amou' : 'amaram'}` : '',
    c.gostei ? `${numero(c.gostei)} ${c.gostei === 1 ? 'gostou' : 'gostaram'}` : '',
    c.nao ? `${numero(c.nao)} ${c.nao === 1 ? 'não gostou' : 'não gostaram'}` : '',
  ].filter(Boolean);
  return partes.length > 1
    ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}`
    : (partes[0] ?? '');
}

/** O conteúdo numa frase: quantos concluíram, onde param e quanto gostaram. */
function fraseDoConteudo(p: PainelDoConteudo): string {
  const { contagem: c } = p;
  if (!p.comecaram) {
    if (!p.comAcesso) return 'Ninguém aqui criou o acesso ao portal ainda.';
    const indicados = p.indicacoes.total
      ? ` Foi indicado para ${p.indicacoes.total === 1 ? '1 líder' : `${numero(p.indicacoes.total)} líderes`}.`
      : '';
    return `Ninguém começou este conteúdo ainda.${indicados}`;
  }
  const partes = [
    `${numero(c.concluiu)} de ${numero(p.comecaram)} que começaram ${c.concluiu === 1 ? 'concluiu' : 'concluíram'} (${porcentagem(p.taxa ?? 0)}).`,
  ];
  if (p.ondeParam && !p.umVideo) {
    const quantos = p.ondeParam.parados.length;
    partes.push(
      c.parou === 1
        ? `1 parou ${naAula(p.ondeParam.rotulo)}.`
        : quantos === c.parou
          ? `Os ${numero(c.parou)} que pararam estão ${naAula(p.ondeParam.rotulo)}.`
          : `${numero(c.parou)} pararam, a maior parte ${naAula(p.ondeParam.rotulo)}.`,
    );
  } else if (c.parou) {
    partes.push(
      c.parou === 1 ? '1 parou no meio do vídeo.' : `${numero(c.parou)} pararam no meio do vídeo.`,
    );
  }
  if (p.curtidas.parte !== null)
    partes.push(`${porcentagem(p.curtidas.parte)} de quem avaliou gostou.`);
  return partes.join(' ');
}
