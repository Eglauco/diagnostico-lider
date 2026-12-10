import { numero } from '../../compartilhado/formatos';
import { aulasDe, Titulo, umVideoSo } from '../../portal/catalogo';
import { primeiroNome } from '../rh-api';
import { EvolucaoDoLider } from './dados-exemplo';
import { emBrasilia } from './relatorio-do-lider';
import { diasAtras, ProgressoNoPortal } from './uso-real';

/**
 * A aba Avaliações do painel do líder: as notas das avaliações dos módulos, tentativa a tentativa. O
 * servidor corrige (o portal não sabe o gabarito) e guarda cada tentativa; aqui elas viram a nota da 1ª
 * tentativa (o que o líder sabia) ao lado da melhor (se passou), a situação de cada módulo, os números e
 * os pontos de atenção. O líder e o gestor veem só as notas; no painel do administrador (o dono da
 * plataforma), o servidor manda também as respostas, e cada módulo ganha o "pergunta a pergunta".
 */

/** A nota para passar no módulo (de 0 a 10), a mesma do portal. */
export const NOTA_DE_APROVACAO = 7;
/** Abaixo de tantos segundos por pergunta, a primeira tentativa foi rápida demais para ler com calma. */
const SEGUNDOS_POR_PERGUNTA = 5;
/** Ficou abaixo de 7,0 e não tentou de novo há pelo menos tantos dias: vale conversar. */
const DIAS_SEM_REFAZER = 7;
/** Tantas tentativas (ou mais) para passar, ou sem passar: vale conversar. */
const MUITAS_TENTATIVAS = 3;

/** O que GET .../desenvolvimento/lideres/{id}/avaliacoes entrega. */
export interface AvaliacoesDoServidor {
  /** Hoje em Brasília (AAAA-MM-DD). */
  hoje: string;
  /** Todas as tentativas, da mais antiga para a mais nova. */
  tentativas: TentativaDoServidor[];
}

export interface TentativaDoServidor {
  conteudo: string;
  modulo: number;
  /** A tentativa no módulo (1: a primeira vez). */
  numero: number;
  iniciadaEm: string;
  terminadaEm: string;
  acertos: number;
  total: number;
  aparelho: 'CELULAR' | 'COMPUTADOR';
  /** Só no painel do administrador: cada resposta, na ordem das perguntas (o Portal do Gestor recebe só a nota). */
  respostas?: RespostaDoServidor[];
}

/** Uma resposta, com a pergunta como o líder viu (só o painel do administrador recebe). */
export interface RespostaDoServidor {
  /** "p12": o mesmo em todas as tentativas do módulo. */
  pergunta: string;
  /** Null (e sem alternativas): a pergunta saiu do conteúdo antes de o servidor guardar o texto junto. */
  enunciado: string | null;
  /** Na ordem do portal: A, B, C... */
  alternativas: string[];
  /** A posição da marcada e da certa nas alternativas (null: não marcou, ou não se sabe mais). */
  marcada: number | null;
  certa: number | null;
  /** Marcou uma alternativa da pergunta (não marcar conta como erro). */
  respondeu: boolean;
  /** A correção daquela hora. */
  acertou: boolean;
  /** Até confirmar a resposta. */
  segundos: number;
  explicacao: string | null;
}

/** Passou de primeira, passou depois de refazer, ainda abaixo de 7,0 ou assistiu e não fez. */
export type SituacaoDaAvaliacao = 'de-primeira' | 'depois' | 'abaixo' | 'nao-feita';

export const SITUACOES_DA_AVALIACAO: Record<SituacaoDaAvaliacao, { rotulo: string; tom: 'bom' | 'atencao' | 'alerta' | 'neutro' }> = {
  'de-primeira': { rotulo: 'Passou de primeira', tom: 'bom' },
  depois: { rotulo: 'Passou depois de refazer', tom: 'bom' },
  abaixo: { rotulo: 'Abaixo de 7,0', tom: 'alerta' },
  'nao-feita': { rotulo: 'Não fez a avaliação', tom: 'atencao' },
};

export interface Tentativa {
  numero: number;
  /** De 0 a 10, com uma casa. */
  nota: number;
  acertos: number;
  total: number;
  passou: boolean;
  /** Quando terminou (ISO) e o mesmo em Brasília (AAAA-MM-DDTHH:mm). */
  em: string;
  emBrasilia: string;
  /** Dias desde que terminou. */
  ha: number;
  /** Segundos do começo ao fim. */
  duracao: number;
  celular: boolean;
  /** As respostas, só no painel do administrador (null: o servidor mandou só a nota). */
  respostas: RespostaDoServidor[] | null;
}

/** O que o líder marcou numa pergunta, numa tentativa. */
export interface RespostaNaTentativa {
  /** O número da tentativa no módulo. */
  tentativa: number;
  acertou: boolean;
  respondeu: boolean;
  /** A letra e o texto da marcada (null: não marcou). A letra é a da lista da pergunta, quando a alternativa está nela. */
  letra: string | null;
  texto: string | null;
  /** A marcada não está mais na lista da pergunta (o texto mudou depois). */
  foraDaLista: boolean;
  segundos: number;
}

/** Uma alternativa da pergunta, com as tentativas em que o líder marcou. */
export interface AlternativaNoDetalhe {
  letra: string;
  texto: string;
  certa: boolean;
  /** Os números das tentativas em que marcou esta. */
  marcadaEm: number[];
}

/** Uma pergunta do módulo, pergunta a pergunta (só o painel do administrador). */
export interface PerguntaNoDetalhe {
  /** "p12". */
  id: string;
  /** 1, 2, 3: a ordem da tentativa mais recente (as que saíram do conteúdo vêm no fim). */
  numero: number;
  /** Null: a pergunta saiu do conteúdo antes de o servidor guardar o texto junto. */
  enunciado: string | null;
  alternativas: AlternativaNoDetalhe[];
  explicacao: string | null;
  /** Uma por tentativa do módulo, na ordem das tentativas (null: a pergunta não estava nela). */
  respostas: (RespostaNaTentativa | null)[];
  /** As tentativas em que errou (não responder conta como erro). */
  erros: number;
}

export interface AvaliacaoDoModulo {
  /** "conteúdo:número do módulo". */
  chave: string;
  conteudo: string;
  nomeDoConteudo: string;
  categoria: string;
  modulo: number;
  /** "Módulo 2" ou, no conteúdo de um módulo só (ou de um vídeo só), "Avaliação". */
  rotulo: string;
  nomeDoModulo: string | null;
  /** As perguntas de agora (0: o módulo saiu do conteúdo ou ficou sem avaliação). */
  perguntas: number;
  situacao: SituacaoDaAvaliacao;
  /** Da primeira para a última. */
  tentativas: Tentativa[];
  primeira: Tentativa | null;
  melhor: Tentativa | null;
  ultima: Tentativa | null;
  /** A tentativa em que passou pela primeira vez (null: ainda não passou). */
  passouNa: number | null;
  /** Pergunta a pergunta, só no painel do administrador (null: sem as respostas ou sem tentativas). */
  perguntasNoDetalhe: PerguntaNoDetalhe[] | null;
}

export interface AvaliacoesDoConteudo {
  id: string;
  nome: string;
  categoria: string;
  modulos: AvaliacaoDoModulo[];
  /** Os módulos com avaliação no conteúdo, hoje, e quantos deles o líder já passou. */
  comAvaliacao: number;
  aprovados: number;
  /** Dias desde a última tentativa (ou desde a última aula, se só falta fazer). */
  ultimaHa: number;
}

/**
 * O que pede conversa num módulo (no máximo um tipo por módulo, o mais importante): abaixo de 7,0 e sem
 * refazer, muitas tentativas sem passar, assistiu e não fez, muitas tentativas para passar e respondeu
 * rápido demais.
 */
export type TipoDoPonto = 'abaixo' | 'tentativas' | 'sem-avaliacao' | 'custou' | 'rapida';

/** Os tipos na ordem em que aparecem: o que ainda está em aberto antes do que já passou. */
export const ORDEM_DOS_PONTOS: TipoDoPonto[] = ['abaixo', 'tentativas', 'sem-avaliacao', 'custou', 'rapida'];

/** O título de cada tipo e a ideia para a conversa, a mesma para todos os módulos dele. */
export const DESCRICAO_DO_PONTO: Record<TipoDoPonto, { titulo: string; conversa: string }> = {
  abaixo: {
    titulo: 'Abaixo de 7,0 e sem refazer',
    conversa: 'Pergunte o que ficou difícil e combine rever as aulas antes de tentar de novo.',
  },
  tentativas: {
    titulo: `${MUITAS_TENTATIVAS} tentativas ou mais e ainda abaixo de 7,0`,
    conversa: 'Vale entender o que está travando: o conteúdo, as aulas ou o tempo para estudar.',
  },
  'sem-avaliacao': {
    titulo: 'Assistiu às aulas e não fez a avaliação',
    conversa: 'Lembre que a avaliação fecha o módulo e leva poucos minutos.',
  },
  custou: {
    titulo: `Precisou de ${MUITAS_TENTATIVAS} tentativas ou mais para passar`,
    conversa: 'Pergunte o que mudou entre a primeira e a última: o que ajudou a fixar?',
  },
  rapida: {
    titulo: 'Respondeu rápido demais na 1ª tentativa',
    conversa: 'Pode ter respondido sem ler com calma: pergunte como foi.',
  },
};

/** Um módulo dentro de um ponto de atenção. */
export interface PontoDeAtencao {
  tipo: TipoDoPonto;
  chave: string;
  /** O conteúdo e o módulo. */
  onde: string;
  /** O que houve, numa frase: "Tirou 3,3 na única tentativa, há 235 dias." */
  texto: string;
  /** Dias desde o que gerou o ponto (null: não se sabe): ordena do mais recente ao mais antigo. */
  ha: number | null;
}

/** Os módulos de um mesmo tipo de ponto, com o título e a ideia para a conversa do tipo. */
export interface GrupoDePontos {
  tipo: TipoDoPonto;
  titulo: string;
  conversa: string;
  pontos: PontoDeAtencao[];
}

export interface NumerosDasAvaliacoes {
  /** Avaliações (módulos) com pelo menos uma tentativa. */
  feitas: number;
  dePrimeira: number;
  depois: number;
  abaixo: number;
  /** Módulos assistidos sem a avaliação feita. */
  pendentes: number;
  /** A média das notas da 1ª tentativa e da melhor (null: nenhuma feita). */
  mediaDaPrimeira: number | null;
  mediaDaMelhor: number | null;
  tentativas: number;
  /** Segundos, em média, numa tentativa (null: nenhuma). */
  tempoMedio: number | null;
  /** As tentativas feitas no celular. */
  noCelular: number;
}

export interface AvaliacoesDoLider {
  /** Hoje em Brasília (AAAA-MM-DD). */
  hoje: string;
  empresa: string;
  lider: { id: number; nome: string; primeiroNome: string; cargo: string | null; email: string };
  temConta: boolean;
  numeros: NumerosDasAvaliacoes;
  frase: string;
  /** Os pontos de atenção por tipo (na ordem de ORDEM_DOS_PONTOS, só os que têm módulos). */
  grupos: GrupoDePontos[];
  /** Quantos módulos, somando os grupos. */
  totalDePontos: number;
  /** A atividade mais recente primeiro. */
  conteudos: AvaliacoesDoConteudo[];
  /** Todas as tentativas, a mais recente primeiro. */
  historico: { tentativa: Tentativa; avaliacao: AvaliacaoDoModulo }[];
  /** No painel do administrador: as respostas aparecem, pergunta a pergunta (no PDF e no Excel também). */
  comRespostas: boolean;
}

export interface ContextoDasAvaliacoes {
  empresa: string;
  /** Quem abre é o painel do administrador (o servidor manda as respostas). */
  comRespostas: boolean;
  tituloPorId: (id: string) => Titulo | null;
  categoriaDe: (t: Titulo) => string;
  /** Onde o líder parou em cada conteúdo (o formato do portal). */
  progresso: Record<string, ProgressoNoPortal>;
}

/** O "Como ler" da aba, do PDF e do Excel; no painel do administrador, com as respostas. */
export function comoLerAsAvaliacoes(comRespostas: boolean): string[] {
  return [
    'Cada módulo de um conteúdo pode ter uma avaliação. A nota vai de 0 a 10 e passa com 7,0 ou mais.',
    'A 1ª tentativa mostra o que o líder sabia ao terminar as aulas; a melhor diz se ele passou. O líder pode refazer quando quiser.',
    comRespostas
      ? 'O servidor corrige cada tentativa. O líder vê só a nota no fim, sem saber quais acertou ou errou, e o gestor vê só as notas: as respostas, pergunta a pergunta, aparecem só aqui, no painel do administrador.'
      : 'O servidor corrige cada tentativa. O líder vê só a nota no fim, sem saber quais acertou ou errou, e aqui também aparecem só as notas.',
    ...(comRespostas
      ? ['Em "Pergunta a pergunta", cada pergunta aparece como o líder viu na hora, com a alternativa certa, a que ele marcou em cada tentativa e o tempo até responder.']
      : []),
    'Os pontos de atenção são convites para conversar, nunca um rótulo: nota de avaliação mede o que ficou do conteúdo, não a competência da pessoa.',
    '"Assistiu e não fez a avaliação" conta pelo ponto em que o líder parou nas aulas.',
  ];
}

/** O aviso do PDF e do Excel do painel do administrador: o arquivo tem o gabarito. */
export const AVISO_DO_GABARITO =
  'Tem o gabarito: só o painel do administrador vê as respostas. Não compartilhe com os líderes, para a avaliação continuar valendo.';

const NOTA = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const DATA_E_HORA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const DATA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'short', year: 'numeric' });
const DIA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'short' });

/** A nota de 0 a 10 com uma casa (a mesma conta do portal). */
export function notaDe(acertos: number, total: number): number {
  return total > 0 ? Math.round((Math.min(acertos, total) * 100) / total) / 10 : 0;
}

/** "7,5". */
export function textoDaNota(nota: number | null): string {
  return nota === null ? '—' : NOTA.format(nota);
}

const ANO = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', year: 'numeric' });
const doAnoDeAgora = (d: Date, agora: Date) => ANO.format(d) === ANO.format(agora);

/** "7 de dez., 20:14" no ano corrente e "7 de dez. de 2025" nos outros, como no resto do app (Brasília). */
export function quandoFoi(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  return doAnoDeAgora(d, agora) ? DATA_E_HORA.format(d) : DATA.format(d);
}

/** "7 de dez." no ano corrente e "7 de dez. de 2025" nos outros (Brasília). */
export function diaDa(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  return doAnoDeAgora(d, agora) ? DIA.format(d) : DATA.format(d);
}

/** "38 s", "4 min", "1 h 5 min". */
export function duracaoDe(segundos: number): string {
  if (segundos < 60) return `${Math.max(0, Math.round(segundos))} s`;
  const minutos = Math.round(segundos / 60);
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "1ª", "2ª". */
export const ordinal = (n: number) => `${n}ª`;

const LETRAS = 'ABCDEFGHIJ';

/** A letra da alternativa, como no portal: 0 → "A". */
export const letraDa = (i: number) => LETRAS[i] ?? String(i + 1);

/** "a 1ª", "a 1ª e a 3ª": as tentativas pelo número. */
export function asTentativas(numeros: number[], artigo: 'a' | 'na'): string {
  const lista = numeros.map((n) => `${artigo} ${ordinal(n)}`);
  return lista.length > 1 ? `${lista.slice(0, -1).join(', ')} e ${lista.at(-1)}` : (lista[0] ?? '');
}

/**
 * Pergunta a pergunta: cada pergunta do módulo (na ordem da tentativa mais recente; as que saíram do
 * conteúdo, no fim), com o texto e as alternativas como o líder viu por último e o que ele marcou em cada
 * tentativa. Null: o servidor mandou só as notas.
 */
function perguntasDoModulo(tentativas: Tentativa[]): PerguntaNoDetalhe[] | null {
  const comRespostas = tentativas.filter((t) => t.respostas?.length);
  if (!comRespostas.length) return null;
  const ordem: string[] = [];
  const comoViu = new Map<string, RespostaDoServidor>();
  for (const t of [...comRespostas].reverse()) {
    for (const r of t.respostas!) {
      const atual = comoViu.get(r.pergunta);
      if (!atual) ordem.push(r.pergunta);
      if (!atual || (atual.enunciado === null && r.enunciado !== null)) comoViu.set(r.pergunta, r);
    }
  }
  return ordem.map((id, i) => {
    const base = comoViu.get(id)!;
    const alternativas: AlternativaNoDetalhe[] = base.alternativas.map((texto, j) => ({ letra: letraDa(j), texto, certa: base.certa === j, marcadaEm: [] }));
    const respostas = tentativas.map((t): RespostaNaTentativa | null => {
      const r = t.respostas?.find((x) => x.pergunta === id);
      if (!r) return null;
      const texto = r.marcada === null ? null : (r.alternativas[r.marcada] ?? null);
      // A marcada na lista da pergunta: a mesma posição, se o texto não mudou; senão, pelo texto.
      const naLista = texto === null ? -1 : base.alternativas[r.marcada!] === texto ? r.marcada! : base.alternativas.indexOf(texto);
      if (naLista >= 0) alternativas[naLista].marcadaEm.push(t.numero);
      return {
        tentativa: t.numero,
        acertou: r.acertou,
        respondeu: r.respondeu,
        letra: texto === null ? null : letraDa(naLista >= 0 ? naLista : r.marcada!),
        texto,
        foraDaLista: texto !== null && naLista < 0,
        segundos: r.segundos,
      };
    });
    return {
      id,
      numero: i + 1,
      enunciado: base.enunciado,
      alternativas,
      explicacao: base.explicacao,
      respostas,
      erros: respostas.filter((r) => r && !r.acertou).length,
    };
  });
}

/** O resumo do pergunta a pergunta: "errou a 2 e a 5", "na última, acertou todas", "errou 6 de 10". */
export function resumoDasRespostas(m: AvaliacaoDoModulo): string {
  const perguntas = m.perguntasNoDetalhe;
  if (!perguntas?.length) return '';
  const ultima = m.tentativas.length - 1;
  const respondidas = perguntas.flatMap((p) => (p.respostas[ultima] ? [{ p, r: p.respostas[ultima]! }] : []));
  if (!respondidas.length) return '';
  const erradas = respondidas.filter((x) => !x.r.acertou).map((x) => x.p.numero);
  const antes = m.tentativas.length > 1 ? 'na última, ' : '';
  if (!erradas.length) return `${antes}acertou todas`;
  if (erradas.length > 3) return `${antes}errou ${numero(erradas.length)} de ${numero(respondidas.length)}`;
  const lista = erradas.map((n) => `a ${n}`);
  return `${antes}errou ${lista.length > 1 ? `${lista.slice(0, -1).join(', ')} e ${lista.at(-1)}` : lista[0]}`;
}

const plural = (n: number, um: string, varios: string) => `${numero(n)} ${n === 1 ? um : varios}`;

/** Os módulos cujas aulas o líder já passou (pelo onde parou: as anteriores contam como vistas, como no resto do painel). */
function modulosAssistidos(t: Titulo, p: ProgressoNoPortal | undefined): Set<number> {
  const vistos = new Set<number>();
  if (!p) return vistos;
  const modulos = t.modulos ?? [];
  if (p.concluido) {
    modulos.forEach((m) => vistos.add(m.numero));
    return vistos;
  }
  const aulas = aulasDe(t);
  const atual = aulas.findIndex((a) => a.id === p.aula);
  if (atual < 0) return vistos;
  const naAtual = p.duracao && p.duracao > 0 ? (p.segundos ?? 0) / p.duracao : 0;
  for (const m of modulos) {
    const ultima = m.aulas.at(-1);
    const indice = ultima ? aulas.indexOf(ultima) : -1;
    if (indice >= 0 && (indice < atual || (indice === atual && naAtual >= 0.9))) vistos.add(m.numero);
  }
  return vistos;
}

function tentativaDe(t: TentativaDoServidor, hoje: string): Tentativa {
  const nota = notaDe(t.acertos, t.total);
  const inicio = Date.parse(t.iniciadaEm);
  const fim = Date.parse(t.terminadaEm);
  return {
    numero: t.numero,
    nota,
    acertos: t.acertos,
    total: t.total,
    passou: nota >= NOTA_DE_APROVACAO,
    em: t.terminadaEm,
    emBrasilia: emBrasilia(new Date(fim)),
    ha: diasAtras(t.terminadaEm, hoje),
    duracao: Number.isFinite(inicio) && Number.isFinite(fim) ? Math.max(0, Math.round((fim - inicio) / 1000)) : 0,
    celular: t.aparelho === 'CELULAR',
    respostas: t.respostas ?? null,
  };
}

function avaliacaoDoModulo(conteudo: string, modulo: number, t: Titulo | null, categoria: string, tentativas: Tentativa[]): AvaliacaoDoModulo {
  const m = t?.modulos?.find((x) => x.numero === modulo) ?? null;
  const umModulo = !t || umVideoSo(t) || (t.modulos?.length ?? 0) <= 1;
  const passouNa = tentativas.find((x) => x.passou)?.numero ?? null;
  const melhor = tentativas.reduce<Tentativa | null>((a, b) => (!a || b.nota > a.nota ? b : a), null);
  return {
    chave: `${conteudo}:${modulo}`,
    conteudo,
    nomeDoConteudo: t?.nome ?? 'Conteúdo que saiu do portal',
    categoria,
    modulo,
    rotulo: umModulo ? 'Avaliação' : `Módulo ${modulo}`,
    nomeDoModulo: umModulo ? null : (m?.nome ?? null),
    perguntas: m?.perguntas?.length ?? 0,
    situacao: !tentativas.length ? 'nao-feita' : passouNa === 1 ? 'de-primeira' : passouNa ? 'depois' : 'abaixo',
    tentativas,
    primeira: tentativas[0] ?? null,
    melhor,
    ultima: tentativas.at(-1) ?? null,
    passouNa,
    perguntasNoDetalhe: perguntasDoModulo(tentativas),
  };
}

/** "Passou de primeira", "Passou na 3ª", "Abaixo de 7,0", "Não fez". */
export function rotuloDaSituacao(m: AvaliacaoDoModulo): string {
  if (m.situacao === 'depois') return `Passou na ${ordinal(m.passouNa ?? 2)}`;
  if (m.situacao === 'nao-feita') return 'Não fez';
  return SITUACOES_DA_AVALIACAO[m.situacao].rotulo;
}

/** "Conversas difíceis · Módulo 2". */
export const ondeE = (a: AvaliacaoDoModulo) => `${a.nomeDoConteudo} · ${a.rotulo}`;

/** "hoje", "ontem", "há 12 dias". */
const haTanto = (dias: number) => (dias === 0 ? 'hoje' : dias === 1 ? 'ontem' : `há ${numero(dias)} dias`);

/** "Tirou 3,3 na única tentativa", "Começou com 3,3 e chegou a 6,7 em 3 tentativas", "Tirou no máximo 6,7 em 2 tentativas". */
function caminhoDas(a: AvaliacaoDoModulo, primeira: Tentativa, melhor: Tentativa): string {
  const n = a.tentativas.length;
  if (n === 1) return `Tirou ${textoDaNota(primeira.nota)} na única tentativa`;
  if (melhor.nota > primeira.nota) return `Começou com ${textoDaNota(primeira.nota)} e chegou a ${textoDaNota(melhor.nota)} em ${numero(n)} tentativas`;
  return `Tirou no máximo ${textoDaNota(melhor.nota)} em ${numero(n)} tentativas`;
}

/** No máximo um ponto por módulo, o mais importante, com o que houve numa frase. */
function pontoDoModulo(a: AvaliacaoDoModulo, ultimaAulaHa: number | null): PontoDeAtencao | null {
  const base = { chave: a.chave, onde: ondeE(a) };
  if (a.situacao === 'nao-feita') {
    const perguntas = a.perguntas ? `a avaliação tem ${plural(a.perguntas, 'pergunta', 'perguntas')}` : '';
    const aula = ultimaAulaHa === null ? '' : `A última aula foi ${haTanto(ultimaAulaHa)}`;
    const texto = aula && perguntas ? `${aula}; ${perguntas}.` : aula ? `${aula}.` : perguntas ? `${perguntas.charAt(0).toLocaleUpperCase('pt-BR')}${perguntas.slice(1)}.` : 'Ainda não fez a avaliação.';
    return { ...base, tipo: 'sem-avaliacao', texto, ha: ultimaAulaHa };
  }
  const { primeira, melhor, ultima } = a;
  if (!primeira || !melhor || !ultima) return null;
  const caminho = caminhoDas(a, primeira, melhor);
  const quando = a.tentativas.length === 1 ? `, ${haTanto(ultima.ha)}.` : `; a última foi ${haTanto(ultima.ha)}.`;
  if (a.situacao === 'abaixo' && ultima.ha >= DIAS_SEM_REFAZER) {
    return { ...base, tipo: 'abaixo', texto: caminho + quando, ha: ultima.ha };
  }
  if (a.situacao === 'abaixo' && a.tentativas.length >= MUITAS_TENTATIVAS) {
    return { ...base, tipo: 'tentativas', texto: caminho + quando, ha: ultima.ha };
  }
  if (a.passouNa !== null && a.passouNa >= MUITAS_TENTATIVAS) {
    const passou = a.tentativas[a.passouNa - 1] ?? melhor;
    const texto = `Começou com ${textoDaNota(primeira.nota)} e passou com ${textoDaNota(passou.nota)} na ${ordinal(a.passouNa)} tentativa, ${haTanto(passou.ha)}.`;
    return { ...base, tipo: 'custou', texto, ha: passou.ha };
  }
  if (primeira.total > 0 && primeira.duracao > 0 && primeira.duracao < primeira.total * SEGUNDOS_POR_PERGUNTA) {
    const texto = `Respondeu ${plural(primeira.total, 'pergunta', 'perguntas')} em ${duracaoDe(primeira.duracao)} e tirou ${textoDaNota(primeira.nota)}, ${haTanto(primeira.ha)}.`;
    return { ...base, tipo: 'rapida', texto, ha: primeira.ha };
  }
  return null;
}

function media(notas: number[]): number | null {
  return notas.length ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10 : null;
}

function fraseDas(n: NumerosDasAvaliacoes, nome: string): string {
  if (!n.feitas) {
    return n.pendentes
      ? `${nome} ainda não fez nenhuma avaliação: ${plural(n.pendentes, 'módulo assistido espera', 'módulos assistidos esperam')} a avaliação.`
      : `${nome} ainda não fez nenhuma avaliação dos módulos.`;
  }
  // Sem nenhuma de primeira, a frase não começa por "passou de primeira em 0".
  const partes: string[] = [];
  if (n.dePrimeira) partes.push(`passou de primeira em ${numero(n.dePrimeira)}`);
  if (n.depois) partes.push(`${n.dePrimeira ? '' : 'passou '}depois de refazer em ${numero(n.depois)}`);
  if (n.abaixo) partes.push(`está abaixo de 7,0 em ${numero(n.abaixo)}`);
  if (!partes.length) partes.push('ainda sem nota de aprovação');
  const juntas = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes[0];
  const pendentes = n.pendentes ? ` ${plural(n.pendentes, 'módulo assistido ainda espera', 'módulos assistidos ainda esperam')} a avaliação.` : '';
  return `Fez ${plural(n.feitas, 'avaliação', 'avaliações')}: ${juntas}.${pendentes}`;
}

/** As avaliações de um líder, a partir das tentativas do servidor e de onde ele parou em cada conteúdo. */
export function montarAvaliacoes(s: AvaliacoesDoServidor, e: EvolucaoDoLider, c: ContextoDasAvaliacoes): AvaliacoesDoLider {
  const hoje = s.hoje;
  const porModulo = new Map<string, TentativaDoServidor[]>();
  for (const t of s.tentativas) {
    const chave = `${t.conteudo}:${t.modulo}`;
    porModulo.set(chave, [...(porModulo.get(chave) ?? []), t]);
  }

  const porConteudo = new Map<string, AvaliacaoDoModulo[]>();
  const juntar = (a: AvaliacaoDoModulo) => porConteudo.set(a.conteudo, [...(porConteudo.get(a.conteudo) ?? []), a]);
  for (const lista of porModulo.values()) {
    const { conteudo, modulo } = lista[0];
    const t = c.tituloPorId(conteudo);
    const tentativas = [...lista].sort((a, b) => a.numero - b.numero).map((x) => tentativaDe(x, hoje));
    juntar(avaliacaoDoModulo(conteudo, modulo, t, t ? c.categoriaDe(t) : '', tentativas));
  }
  // Os módulos com avaliação que o líder já assistiu e não fez.
  const ultimaAula = new Map<string, number>();
  for (const [id, p] of Object.entries(c.progresso)) {
    const t = c.tituloPorId(id);
    if (!t || !p) continue;
    if (p.quando) ultimaAula.set(id, diasAtras(p.quando, hoje));
    for (const numeroDoModulo of modulosAssistidos(t, p)) {
      const m = t.modulos?.find((x) => x.numero === numeroDoModulo);
      if (!m?.perguntas?.length || porModulo.has(`${id}:${numeroDoModulo}`)) continue;
      juntar(avaliacaoDoModulo(id, numeroDoModulo, t, c.categoriaDe(t), []));
    }
  }

  const conteudos: AvaliacoesDoConteudo[] = [...porConteudo.entries()].map(([id, modulos]) => {
    const t = c.tituloPorId(id);
    modulos.sort((a, b) => a.modulo - b.modulo);
    const feitas = modulos.flatMap((m) => m.tentativas);
    const ultimaHa = feitas.length ? Math.min(...feitas.map((x) => x.ha)) : (ultimaAula.get(id) ?? 0);
    return {
      id,
      nome: modulos[0].nomeDoConteudo,
      categoria: modulos[0].categoria,
      modulos,
      // Os módulos com avaliação hoje, mais os que tiveram tentativa e mudaram depois (para nunca passar de "3 de 2").
      comAvaliacao: new Set([...(t?.modulos ?? []).filter((m) => m.perguntas?.length).map((m) => m.numero), ...modulos.map((m) => m.modulo)]).size,
      aprovados: modulos.filter((m) => m.passouNa !== null).length,
      ultimaHa,
    };
  });
  conteudos.sort((a, b) => a.ultimaHa - b.ultimaHa || a.nome.localeCompare(b.nome, 'pt-BR'));

  const avaliacoes = conteudos.flatMap((x) => x.modulos);
  const feitas = avaliacoes.filter((a) => a.tentativas.length);
  const todas = feitas.flatMap((a) => a.tentativas);
  const numeros: NumerosDasAvaliacoes = {
    feitas: feitas.length,
    dePrimeira: feitas.filter((a) => a.situacao === 'de-primeira').length,
    depois: feitas.filter((a) => a.situacao === 'depois').length,
    abaixo: feitas.filter((a) => a.situacao === 'abaixo').length,
    pendentes: avaliacoes.length - feitas.length,
    mediaDaPrimeira: media(feitas.map((a) => a.primeira!.nota)),
    mediaDaMelhor: media(feitas.map((a) => a.melhor!.nota)),
    tentativas: todas.length,
    tempoMedio: todas.length ? Math.round(todas.reduce((x, t) => x + t.duracao, 0) / todas.length) : null,
    noCelular: todas.filter((t) => t.celular).length,
  };

  // Por tipo e, dentro do tipo, do mais recente para o mais antigo (cada frase diz "há N dias").
  const pontos = conteudos
    .flatMap((x) => x.modulos.map((a) => pontoDoModulo(a, ultimaAula.get(a.conteudo) ?? null)))
    .filter((p): p is PontoDeAtencao => !!p);
  const recente = (p: PontoDeAtencao) => p.ha ?? Number.MAX_SAFE_INTEGER;
  const grupos = ORDEM_DOS_PONTOS.map((tipo) => ({
    tipo,
    ...DESCRICAO_DO_PONTO[tipo],
    pontos: pontos.filter((p) => p.tipo === tipo).sort((x, y) => recente(x) - recente(y)),
  })).filter((g) => g.pontos.length);

  const historico = feitas
    .flatMap((avaliacao) => avaliacao.tentativas.map((tentativa) => ({ tentativa, avaliacao })))
    .sort((a, b) => b.tentativa.em.localeCompare(a.tentativa.em));

  const nome = primeiroNome(e.lider.nome);
  return {
    hoje,
    empresa: c.empresa,
    lider: { id: e.lider.id, nome: e.lider.nome, primeiroNome: nome, cargo: e.lider.cargo, email: e.lider.email },
    temConta: e.contaHa !== null,
    numeros,
    frase: fraseDas(numeros, nome),
    grupos,
    totalDePontos: pontos.length,
    conteudos,
    historico,
    comRespostas: c.comRespostas,
  };
}

/** "avaliacoes-raquel-siqueira-2026-12-08.pdf". */
export function nomeDoArquivoDasAvaliacoes(a: AvaliacoesDoLider, extensao: 'pdf' | 'xlsx'): string {
  const base = a.lider.nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return `avaliacoes-${base || 'lider'}-${a.hoje}.${extensao}`;
}
