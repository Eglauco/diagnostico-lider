import type { Membro, Momento, Pessoa } from '@/api/tipos';
import type { NomeDoIcone } from '@/ui/icones';

import { aulasDe, nomeEmPartes, type Aula, type Titulo } from './catalogo';
import { primeiroNomeDe } from './comunidade';
import { diaUtil } from './feriados';
import { formatarTempo } from './formatos';
import { podePerguntar } from './perguntas';

/*
 * As mensagens entre líderes, sem a rede: os tipos de /api/portal/mensagens, os limites e as contas das telas (o dia, os
 * grupos, a prévia da lista, o combinado). Os limites, as reações e as contas se repetem em
 * frontend/src/app/portal/mensagens/regras-das-mensagens.ts e em backend/.../mensagens/RegrasDasMensagens.java: mude juntos.
 */

// ------------------------------------------------------------------ os tipos

/** A outra pessoa da conversa: os mesmos campos de um líder na comunidade. */
export type PessoaDaConversa = Omit<Membro, 'linha' | 'momento'> & { linha: string | null; momento: Momento | null };

/**
 * nova: ainda não há conversa (o que a pessoa escrever vira um pedido). Quem teve o pedido recusado continua vendo
 * 'pedido-enviado': a recusa nunca aparece.
 */
export type SituacaoDaConversa = 'nova' | 'pedido-enviado' | 'pedido-recebido' | 'aceita';

/** Por que não dá para escrever agora. A frase para mostrar vem pronta do servidor. */
export type Impedimento =
  | 'regras'
  | 'ativar'
  | 'desligadas'
  | 'suspensa'
  | 'esperando'
  | 'bloqueada'
  | 'indisponivel'
  | 'pausadas'
  | 'so-conhecidos'
  | 'cota';

/** O número do ícone. disponivel: falso esconde o ícone e todas as entradas (a equipe desligou as mensagens). */
export interface ContadorDeMensagens {
  conversas: number;
  pedidos: number;
  total: number;
  disponivel: boolean;
}

export interface AjustesDasMensagens {
  /** Nulo: a pessoa ainda não escolheu entre "Ativar mensagens" e "Agora não". */
  ligadas: boolean | null;
  mostrarLeitura: boolean;
  textoNoAviso: boolean;
  porEmail: boolean;
  aceitouRegras: boolean;
  suspensaAte: string | null;
  /** O número da decisão da equipe (a página dela fica no site). */
  decisao: string | null;
}

/** De onde veio o pedido: o tema do perfil em que a pessoa tocou ou a conversa do mural. */
export interface SobreOPedido {
  tipo: 'tema' | 'post';
  texto: string;
  post: string | null;
}

export type TipoDaMensagem = 'texto' | 'trecho' | 'combinado' | 'como-foi' | 'olhares';

export interface UltimaMensagem {
  seq: number;
  minha: boolean;
  tipo: TipoDaMensagem;
  /** Pronto para a lista (sem "Você:" e sem o ícone). */
  resumo: string;
  em: string;
  apagada: boolean;
  /** Nulo: um dos dois não mostra a leitura. */
  lida: boolean | null;
}

/** Uma linha da lista de conversas. */
export interface ItemDaLista {
  codigo: string;
  /** Nulo: a conta foi excluída (o nome diz isso). */
  pessoa: PessoaDaConversa | null;
  nome: string;
  situacao: SituacaoDaConversa;
  sobre: SobreOPedido | null;
  ultima: UltimaMensagem | null;
  /** 'aceitou': aceitou o meu pedido e ainda não escreveu. 'olhares': as duas respostas abriram. */
  novidade: 'aceitou' | 'olhares' | null;
  naoLidas: number;
  marcadaNaoLida: boolean;
  silenciada: boolean;
  fixada: boolean;
  arquivada: boolean;
  rascunho: string | null;
  combinadosAbertos: number;
  em: string;
  versao: number;
  /** Eu bloqueei esta pessoa. */
  bloqueada: boolean;
}

/** O cartão "É hoje": chegou o dia de um combinado. */
export interface CombinadoDeHoje {
  codigo: string;
  pessoa: PessoaDaConversa | null;
  nome: string;
  combinado: Combinado;
}

export interface InicioDasMensagens {
  eu: { codigo: string; nome: string; mentor: boolean };
  ajustes: AjustesDasMensagens;
  contador: ContadorDeMensagens;
  conversas: ItemDaLista[];
  hoje: CombinadoDeHoje[];
}

/** Um ponto de uma aula. nome nulo: saiu do ar; segundos nulo: a aula toda; aula nula: o conteúdo inteiro. */
export interface Trecho {
  conteudo: string;
  conteudoNome: string | null;
  aula: string | null;
  numero: number | null;
  nome: string | null;
  segundos: number | null;
}

export interface Combinado {
  id: string;
  meu: boolean;
  texto: string;
  /** AAAA-MM-DD, no calendário de quem combinou. */
  dia: string;
  criadoEm: string;
  trecho: Trecho | null;
  situacao: 'aberto' | 'feito' | 'ainda-nao' | 'desfeito';
  /** O outro tocou em "Estou junto". */
  junto: boolean;
  remarcado: number;
  respondidoEm: string | null;
  /** O número da mensagem em que ele foi combinado. */
  seq: number;
}

export type ComoFoiO = 'feito' | 'ainda-nao' | 'remarcado' | 'desfeito';

/** O que a pessoa contou naquele momento (fica na mensagem, mesmo que o combinado mude depois). */
export interface ComoFoi {
  como: ComoFoiO;
  aconteceu: string | null;
  diferente: string | null;
  dia: string | null;
}

export interface Olhares {
  id: string;
  meu: boolean;
  pergunta: string;
  trecho: Trecho;
  /** Quando as duas respostas abriram juntas. */
  abertoEm: string | null;
  minhaResposta: { texto: string; em: string } | null;
  /** texto nulo: a outra pessoa já respondeu, e abre quando eu responder. */
  outraResposta: { texto: string | null; em: string } | null;
}

export type Alerta = 'link' | 'pix' | 'fora' | 'ofensa';

export interface Mensagem {
  seq: number;
  /** O código que o aparelho deu a ela: não muda quando o servidor confirma. */
  chave: string;
  minha: boolean;
  tipo: TipoDaMensagem;
  texto: string | null;
  em: string;
  editada: boolean;
  apagada: boolean;
  contaExcluida: boolean;
  /** Apagada há pouco: o texto não aparece, mas ainda entra numa denúncia. */
  guardada: boolean;
  editavelAte: string | null;
  responde: { seq: number; minha: boolean; tipo: TipoDaMensagem; resumo: string; apagada: boolean } | null;
  reacoes: { reacao: string; minha: boolean }[];
  trecho: Trecho | null;
  combinado: Combinado | null;
  comoFoi: ComoFoi | null;
  olhares: Olhares | null;
  alerta: Alerta | null;
  /** Só neste aparelho: quem lê já tocou em "Ver" na mensagem que pode ofender. */
  vista?: boolean;
}

export interface Conversa {
  codigo: string;
  pessoa: PessoaDaConversa | null;
  nome: string;
  situacao: SituacaoDaConversa;
  sobre: SobreOPedido | null;
  impedimento: Impedimento | null;
  frase: string | null;
  recebe: boolean;
  versao: number;
  /** Da mais antiga para a mais nova, sempre até o fim da conversa. */
  mensagens: Mensagem[];
  temAntes: boolean;
  /** Até onde eu tinha lido. */
  lidaAte: number;
  /** Nulo: um dos dois não mostra a leitura. */
  lidaPelaOutra: number | null;
  silenciada: boolean;
  fixada: boolean;
  arquivada: boolean;
  rascunho: string | null;
  bloqueada: boolean;
  combinados: Combinado[];
  aulas: Trecho[];
  temas: string[];
  emComum: {
    temas: string[];
    conteudos: { slug: string; nome: string }[];
    momento: string | null;
    conversaramNoMural: boolean;
  } | null;
  naComunidadeDesde: string | null;
  ajudou: number;
}

/** A resposta de tudo o que grava numa conversa. */
export interface Gravada {
  versao: number;
  situacao: SituacaoDaConversa;
  mensagem: Mensagem;
  /** Nulo: a conversa saiu da lista (apagou o próprio pedido, por exemplo). */
  item: ItemDaLista | null;
}

export interface SituacaoComAlguem {
  situacao: SituacaoDaConversa;
  impedimento: Impedimento | null;
  frase: string | null;
  /**
   * A outra pessoa está recebendo mensagens, mesmo que o impedimento seja meu. Falso: o perfil dela não se abre pela
   * conversa, qualquer que seja o motivo (abrir ou não abrir contaria qual é).
   */
  recebe: boolean;
}

/** De quem não está recebendo, a frase é sempre esta: o motivo nunca aparece. */
export const naoEstaRecebendo = (nome: string) => `${nome} não está recebendo mensagens.`;

export interface MudancasDaConversa extends SituacaoComAlguem {
  versao: number;
  recarregar: boolean;
  lidaPelaOutra: number | null;
  mensagens: Mensagem[];
}

export interface PaginaDaConversa {
  mensagens: Mensagem[];
  temAntes: boolean;
}

/** O corpo de uma mensagem nova. */
export interface Escrever {
  chave: string;
  tipo: 'texto' | 'trecho' | 'combinado' | 'olhares';
  texto?: string;
  respondeA?: number;
  tema?: string;
  post?: string;
  conteudo?: string;
  aula?: string;
  segundos?: number;
  dia?: string;
  fuso?: string;
  resposta?: string;
}

export interface Alguem {
  pessoa: PessoaDaConversa;
  motivo: string | null;
  situacao: SituacaoDaConversa;
}

export interface ParaQuem {
  /** Não dá para começar uma conversa agora (ou só com quem já conhece), e a frase que explica. Nulo: dá. */
  impedimento: Impedimento | null;
  frase: string | null;
  temas: { nome: string; lideres: number }[];
  tema: string | null;
  doTema: Alguem[];
  jaConversaram: Alguem[];
  achadas: Alguem[];
}

export interface MensagemAchada {
  codigo: string;
  pessoa: PessoaDaConversa | null;
  nome: string;
  seq: number;
  minha: boolean;
  /** O pedaço em volta do que a busca achou. */
  texto: string;
  em: string;
}

export interface BuscaNasMensagens {
  pessoas: ItemDaLista[];
  mensagens: MensagemAchada[];
}

// ------------------------------------------------------------------ os limites

export const LIMITE_DO_PEDIDO = 300;
export const LIMITE_DA_MENSAGEM = 4000;
/** Acima disto, a mensagem aparece cortada, com "Ler mais". */
export const TEXTO_LONGO = 600;
export const LIMITE_DO_COMBINADO = 140;
export const DIAS_DO_COMBINADO = 60;
/** Por quantos dias o cartão "É hoje" continua esperando a resposta de quem combinou. */
export const DIAS_DO_CARTAO_HOJE = 7;
/** Quantos combinados abertos cada pessoa tem numa conversa. */
export const COMBINADOS_ABERTOS = 3;
export const LIMITE_DO_COMO_FOI = 1000;
export const LIMITE_DA_PERGUNTA_DOS_OLHARES = 300;
export const LIMITE_DA_RESPOSTA_DOS_OLHARES = 1000;
export const LIMITE_DA_NOTA = 500;
export const MENSAGENS_NA_DENUNCIA = 30;
/** Quantas mensagens a busca devolve, das mais novas para trás. */
export const ACHADAS = 30;
/** Para quantas pessoas uma aula vai de uma vez, só no app: é para quem vai gostar dela, não para a lista toda. */
export const PESSOAS_POR_VEZ = 5;

/** Por quanto tempo aparece "digitando…" e de quanto em quanto tempo o app avisa que a pessoa escreve. */
export const DIGITANDO_POR = 6_000;
export const DIGITANDO_A_CADA = 3_000;

/** Uma reação por pessoa em cada mensagem: as seis que aparecem primeiro e as do "+". */
export const REACOES = ['👏', '❤️', '💡', '😄', '😮', '🙏'] as const;
export const MAIS_REACOES = [
  '👍',
  '🎉',
  '🔥',
  '💪',
  '🤝',
  '✅',
  '👀',
  '🤔',
  '😅',
  '😢',
  '🙌',
  '🚀',
  '☕',
  '📌',
  '🧠',
  '😍',
  '😬',
  '💯',
] as const;

/** O nome de cada reação, para quem usa o leitor de tela. */
const NOMES_DAS_REACOES: Record<string, string> = {
  '👏': 'palmas',
  '❤️': 'coração',
  '💡': 'boa ideia',
  '😄': 'sorriso',
  '😮': 'surpresa',
  '🙏': 'gratidão',
  '👍': 'joinha',
  '🎉': 'comemoração',
  '🔥': 'fogo',
  '💪': 'força',
  '🤝': 'aperto de mãos',
  '✅': 'feito',
  '👀': 'de olho',
  '🤔': 'pensando',
  '😅': 'alívio',
  '😢': 'triste',
  '🙌': 'mãos para o alto',
  '🚀': 'foguete',
  '☕': 'café',
  '📌': 'anotado',
  '🧠': 'cérebro',
  '😍': 'encanto',
  '😬': 'aperto',
  '💯': 'cem por cento',
};

export const nomeDaReacao = (reacao: string) => NOMES_DAS_REACOES[reacao] ?? reacao;

/** A conversa entre líderes é dos líderes e dos mentores: a equipe do painel não tem mensagens. */
export const usaMensagens = (pessoa: Pick<Pessoa, 'papeis' | 'mentor'> | null | undefined) => podePerguntar(pessoa);

/** Dá para começar uma conversa: as mensagens ligadas e sem uma pausa da equipe. */
export const podeComecar = (a: AjustesDasMensagens, agora: number): boolean =>
  a.ligadas !== false && !(a.suspensaAte && Date.parse(a.suspensaAte) > agora);

/** Não dá para começar com ninguém agora: a equipe pausou as novas conversas, ou o limite do dia acabou. */
export const ninguemAgora = (p: Pick<ParaQuem, 'impedimento'> | undefined): boolean =>
  !!p?.impedimento && p.impedimento !== 'so-conhecidos';

// ------------------------------------------------------------------ o tempo

const DIA = 86_400_000;
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const DIAS_SEM_FEIRA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DIAS_CURTOS = ['dom.', 'seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.'];
const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const MESES_CURTOS = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];

const dois = (n: number) => String(n).padStart(2, '0');
const primeiraMaiuscula = (t: string) => t.charAt(0).toLocaleUpperCase('pt-BR') + t.slice(1);
const diaDoCalendario = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DIA;

/** "09:12", na hora do aparelho. */
export function horaDe(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${dois(d.getHours())}:${dois(d.getMinutes())}`;
}

/** O tempo na linha da lista: "agora", "10:42", "ontem", "seg." (até 6 dias), "14 de dez." ou "14/12/2025". */
export function quandoNaLista(iso: string, agora: number): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (Math.abs(agora - d.getTime()) < 60_000) return 'agora';
  const hoje = new Date(agora);
  const dias = diaDoCalendario(hoje) - diaDoCalendario(d);
  if (dias <= 0) return horaDe(iso);
  if (dias === 1) return 'ontem';
  if (dias <= 6) return DIAS_CURTOS[d.getDay()];
  return d.getFullYear() === hoje.getFullYear()
    ? `${d.getDate()} de ${MESES_CURTOS[d.getMonth()]}`
    : `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** A pílula do dia dentro da conversa: "Hoje", "Ontem", "Sexta" ou "14 de dezembro". */
export function diaDaConversa(iso: string, agora: number): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hoje = new Date(agora);
  const dias = diaDoCalendario(hoje) - diaDoCalendario(d);
  if (dias <= 0) return 'Hoje';
  if (dias === 1) return 'Ontem';
  if (dias <= 6) return primeiraMaiuscula(DIAS_SEM_FEIRA[d.getDay()]);
  const diaEMes = `${d.getDate()} de ${MESES[d.getMonth()]}`;
  return d.getFullYear() === hoje.getFullYear() ? diaEMes : `${diaEMes} de ${d.getFullYear()}`;
}

/** O fim de uma pausa da equipe: "até 30 de dezembro, às 14h". Sem prazo, o servidor manda o ano 9999. */
export function ateQuando(iso: string, agora: number): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getFullYear() >= 9000) return 'até a equipe liberar';
  const ano = d.getFullYear() === new Date(agora).getFullYear() ? '' : ` de ${d.getFullYear()}`;
  const minutos = d.getMinutes() ? dois(d.getMinutes()) : '';
  return `até ${d.getDate()} de ${MESES[d.getMonth()]}${ano}, ${d.getHours() === 1 ? 'à' : 'às'} ${d.getHours()}h${minutos}`;
}

/** O fuso do aparelho (a pergunta "Como foi?" chega na hora de onde a pessoa está). */
export function fusoDoAparelho(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo';
  } catch {
    return 'America/Sao_Paulo';
  }
}

// ------------------------------------------------------------------ o dia de um combinado (AAAA-MM-DD)

const emDias = (dia: string) =>
  Math.round(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10))) / DIA);
const diaDaSemana = (dia: string) => new Date(emDias(dia) * DIA).getUTCDay();

/** O dia do calendário do aparelho: "2027-01-08". */
export function diaLocal(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

export const somarDias = (dia: string, quantos: number) =>
  new Date((emDias(dia) + quantos) * DIA).toISOString().slice(0, 10);

/** Quantos dias faltam (negativo: já passou). */
export const diasAte = (dia: string, agora: number) => emDias(dia) - emDias(diaLocal(agora));

/** "8 de jan.", com o ano só quando não é o de agora e está longe (em dezembro, "8 de jan." já se entende). */
function diaEMesCurto(dia: string, agora: number): string {
  const curto = `${Number(dia.slice(8, 10))} de ${MESES_CURTOS[Number(dia.slice(5, 7)) - 1]}`;
  const perto = Math.abs(diasAte(dia, agora)) <= DIAS_DO_COMBINADO + 5;
  return perto || dia.slice(0, 4) === diaLocal(agora).slice(0, 4) ? curto : `${curto} de ${dia.slice(0, 4)}`;
}
/** "sexta-feira, 8 de janeiro", para o leitor de tela no calendário. */
export const diaPorExtenso = (dia: string) => `${DIAS[diaDaSemana(dia)]}, ${diaEMesInteiro(dia)}`;
export const diaEMesInteiro = (dia: string) => `${Number(dia.slice(8, 10))} de ${MESES[Number(dia.slice(5, 7)) - 1]}`;

/** Embaixo da curva: "hoje", "amanhã" ou "sexta, 8 de jan.". */
export function nomeDoDia(dia: string, agora: number): string {
  const faltam = diasAte(dia, agora);
  if (faltam === 0) return 'hoje';
  if (faltam === 1) return 'amanhã';
  if (faltam === -1) return 'ontem';
  return `${DIAS_SEM_FEIRA[diaDaSemana(dia)]}, ${diaEMesCurto(dia, agora)}`;
}

/** O mês por extenso, para a voz e antes de dois-pontos (nunca "26 de dez.:"): "amanhã" ou "sábado, 26 de dezembro". */
export function diaInteiro(dia: string, agora: number): string {
  return Math.abs(diasAte(dia, agora)) <= 1
    ? nomeDoDia(dia, agora)
    : `${DIAS_SEM_FEIRA[diaDaSemana(dia)]}, ${diaEMesInteiro(dia)}`;
}

/** O dia em que foi combinado, curto: "hoje", "ontem", "segunda" (até 6 dias) ou "2 de jan.". */
export function desdeODia(iso: string, agora: number): string {
  const dia = diaLocal(Date.parse(iso));
  const faz = -diasAte(dia, agora);
  if (faz <= 0) return 'hoje';
  if (faz === 1) return 'ontem';
  if (faz <= 6) return DIAS_SEM_FEIRA[diaDaSemana(dia)];
  return diaEMesCurto(dia, agora);
}

/** "Feito hoje", "Feito ontem" ou "Feito em 18 de dez.": o dia em que a pessoa contou. */
export function feitoQuando(c: Pick<Combinado, 'respondidoEm'>, agora: number): string {
  if (!c.respondidoEm) return 'Feito';
  const dia = diaLocal(Date.parse(c.respondidoEm));
  const faz = -diasAte(dia, agora);
  return faz <= 0 ? 'Feito hoje' : faz === 1 ? 'Feito ontem' : `Feito em ${diaEMesCurto(dia, agora)}`;
}

/** "para hoje", "até amanhã", "até sexta", "até 8 de jan."; depois do dia, "era para ontem" e "era para 8 de jan.". */
export function ateODia(dia: string, agora: number): string {
  const faltam = diasAte(dia, agora);
  if (faltam === 0) return 'para hoje';
  if (faltam === 1) return 'até amanhã';
  if (faltam === -1) return 'era para ontem';
  if (faltam < 0) return `era para ${diaEMesCurto(dia, agora)}`;
  return `até ${faltam <= 6 ? DIAS_SEM_FEIRA[diaDaSemana(dia)] : diaEMesCurto(dia, agora)}`;
}

/** No começo de uma frase: "Na sexta", "No sábado", "Amanhã", "Hoje", "Em 8 de janeiro". */
export function noDia(dia: string, agora: number): string {
  const faltam = diasAte(dia, agora);
  if (faltam <= 0) return 'Hoje';
  if (faltam === 1) return 'Amanhã';
  if (faltam > 6) return `Em ${diaEMesInteiro(dia)}`;
  const semana = diaDaSemana(dia);
  return `${semana === 0 || semana === 6 ? 'No' : 'Na'} ${DIAS_SEM_FEIRA[semana]}`;
}

export interface OpcaoDeDia {
  dia: string;
  rotulo: string;
}

/**
 * Os três dias do combinado que aparecem prontos, na ordem do calendário: amanhã, a próxima sexta e a próxima segunda. Quando
 * uma delas é feriado, vale o dia útil seguinte (ninguém combina uma coisa do trabalho para o Natal).
 */
export function diasProntos(agora: number): OpcaoDeDia[] {
  const amanha = somarDias(diaLocal(agora), 1);
  const dias = [amanha];
  for (const semana of [5, 1]) {
    let dia = somarDias(amanha, (semana - diaDaSemana(amanha) + 7) % 7 || 7);
    while (dias.includes(dia) || !diaUtil(dia)) dia = somarDias(dia, 1);
    dias.push(dia);
  }
  return dias.sort().map((dia) => ({
    dia,
    rotulo:
      dia === amanha ? 'Amanhã' : primeiraMaiuscula(`${DIAS_SEM_FEIRA[diaDaSemana(dia)]}, ${Number(dia.slice(8, 10))}`),
  }));
}

/** O botão de um dia que não está entre os prontos: "Hoje", "Quarta, 20" ou "8 de fev.". */
export function rotuloDoDia(dia: string, agora: number): string {
  const faltam = diasAte(dia, agora);
  if (faltam === 0) return 'Hoje';
  return faltam <= 13
    ? primeiraMaiuscula(`${DIAS_SEM_FEIRA[diaDaSemana(dia)]}, ${Number(dia.slice(8, 10))}`)
    : diaEMesCurto(dia, agora);
}

export interface MesDoCalendario {
  chave: string;
  nome: string;
  /** Começa no domingo; nulo: o lugar vazio antes do dia 1. */
  dias: (string | null)[];
}

/** Os meses do "Outro dia", da semana de hoje até o mês do último dia que vale. */
export function mesesPara(agora: number, ate = DIAS_DO_COMBINADO): MesDoCalendario[] {
  const hoje = diaLocal(agora);
  const fim = somarDias(hoje, ate);
  const meses: MesDoCalendario[] = [];
  let ano = Number(hoje.slice(0, 4));
  let mes = Number(hoje.slice(5, 7));
  while (`${ano}-${dois(mes)}` <= fim.slice(0, 7)) {
    const primeiro = `${ano}-${dois(mes)}-01`;
    const quantos = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    const dias = [
      ...Array.from({ length: diaDaSemana(primeiro) }, () => null),
      ...Array.from({ length: quantos }, (_, i) => `${ano}-${dois(mes)}-${dois(i + 1)}`),
    ];
    // As semanas que já passaram só empurrariam para baixo os dias que valem.
    const deHoje = dias.indexOf(hoje);
    meses.push({
      chave: primeiro,
      nome: `${primeiraMaiuscula(MESES[mes - 1])} de ${ano}`,
      dias: deHoje < 0 ? dias : dias.slice(deHoje - (deHoje % 7)),
    });
    if (mes === 12) {
      ano++;
      mes = 1;
    } else mes++;
  }
  return meses;
}

/** Os dias que valem para um combinado: de hoje a 60 dias. */
export const diaVale = (dia: string, agora: number) => {
  const faltam = diasAte(dia, agora);
  return faltam >= 0 && faltam <= DIAS_DO_COMBINADO;
};

/** Quanto da curva já foi andado, do dia em que combinaram (0) ao dia combinado (1). */
export function caminhoDoCombinado(c: Pick<Combinado, 'criadoEm' | 'dia' | 'situacao'>, agora: number): number {
  if (c.situacao === 'feito') return 1;
  const inicio = emDias(diaLocal(Date.parse(c.criadoEm)));
  const fim = emDias(c.dia);
  const parou = c.situacao === 'aberto' ? emDias(diaLocal(agora)) : Math.min(fim, emDias(diaLocal(agora))) - 0.5;
  if (parou >= fim) return 1;
  return Math.max(0, Math.min(1, (parou - inicio) / Math.max(1, fim - inicio)));
}

/** Ainda dá para contar como foi: está aberto, ou a pessoa disse "Ainda não" e depois fez (ou marcou outro dia). */
export const daParaContar = (c: Pick<Combinado, 'meu' | 'situacao'>) =>
  c.meu && (c.situacao === 'aberto' || c.situacao === 'ainda-nao');

/**
 * A mensagem em que a conversa abre, quando a busca, um aviso ou um combinado pediu uma. O combinado que espera o meu "Como
 * foi?" não conta: ele abre por cima da conversa, que fica onde ficaria.
 */
export function mensagemPedida(c: Conversa, mensagem?: string, combinado?: string): number | null {
  if (mensagem) return Number(mensagem) || null;
  const x = combinado ? c.combinados.find((k) => k.id === combinado) : undefined;
  return x && !daParaContar(x) ? x.seq : null;
}

/** Ela é mais antiga do que as que estão no aparelho? Então as de antes precisam vir. */
export const ehDeAntes = (c: Conversa, seq: number | null) =>
  seq !== null && c.temAntes && (c.mensagens[0]?.seq ?? 0) > seq;

/** O combinado merece o cartão "É hoje" no alto da lista: o meu, do dia em diante; o de um colega, só no dia. */
export function pedeOCartaoDeHoje(c: Combinado, agora: number): boolean {
  if (c.situacao !== 'aberto') return false;
  const faltam = diasAte(c.dia, agora);
  return c.meu ? faltam <= 0 && faltam >= -DIAS_DO_CARTAO_HOJE : faltam === 0;
}

/** Chegou o dia (ou passou) e a pessoa ainda não contou como foi. */
export const esperaResposta = (c: Combinado, agora: number) => c.situacao === 'aberto' && diasAte(c.dia, agora) <= 0;

/** O combinado aberto que aparece embaixo do nome na conversa: o de dia mais perto, os meus antes no mesmo dia. */
export function combinadoEmAberto(combinados: readonly Combinado[]): Combinado | null {
  return (
    combinados
      .filter((c) => c.situacao === 'aberto')
      .sort((a, b) => a.dia.localeCompare(b.dia) || Number(b.meu) - Number(a.meu))[0] ?? null
  );
}

/** O nome que o servidor dá a quem excluiu a conta. */
const CONTA_EXCLUIDA = 'Conta excluída';

/** A outra pessoa numa frase: o primeiro nome ou, sem a conta, "quem saiu" (com maiúscula no começo). */
export const comoChamar = (nome: string, noComeco = false) =>
  nome !== CONTA_EXCLUIDA ? primeiroNomeDe(nome) : noComeco ? 'Quem saiu' : 'quem saiu';

/** "Combinado de Tatiane" ou "Seu combinado". */
export const deQuemE = (c: Pick<Combinado, 'meu'>, nome: string) =>
  c.meu ? 'Seu combinado' : `Combinado de ${comoChamar(nome)}`;

// ------------------------------------------------------------------ os trechos de aula

export const SEM_AULA = 'Esta aula não está mais no ar';

/**
 * Uma aula (ou, sem ela, o conteúdo inteiro) como o servidor a devolve no cartão: o número conta o conteúdo todo, não o
 * módulo (num curso de módulos com 4 aulas, a 3ª do módulo 2 é a "aula 7").
 */
export function trechoDe(t: Titulo, aula: Aula | null | undefined, segundos: number | null): Trecho {
  const onde = aula ? aulasDe(t).findIndex((a) => a.id === aula.id) : -1;
  return {
    conteudo: t.id,
    conteudoNome: t.nome,
    aula: aula?.id ?? null,
    numero: onde < 0 ? null : onde + 1,
    nome: aula?.nome ?? null,
    segundos: aula && segundos ? segundos : null,
  };
}

/** O nome no cartão: o da aula, o do conteúdo inteiro ou o aviso de que ela saiu. */
export const nomeDoTrecho = (t: Trecho) => t.nome ?? (t.aula ? SEM_AULA : (t.conteudoNome ?? SEM_AULA));

/** "Conversas difíceis · aula 3" (com o catálogo na mão, "módulo 2, aula 1": veja useDeOndeE). */
export function deOndeE(t: Trecho, qual = t.numero ? `aula\u00a0${t.numero}` : null): string {
  if (!t.conteudoNome) return '';
  if (!t.aula) return 'Conteúdo';
  return [nomeEmPartes(t.conteudoNome)[0], qual].filter(Boolean).join('\u00a0· ');
}

export const aPartirDe = (segundos: number | null) => (segundos ? `a partir de ${formatarTempo(segundos)}` : null);

/** O trecho no corpo de uma mensagem (a aula e o minuto só vão quando existem). */
export const corpoDoTrecho = (t: Trecho): Pick<Escrever, 'conteudo' | 'aula' | 'segundos'> => ({
  conteudo: t.conteudo,
  ...(t.aula ? { aula: t.aula } : {}),
  ...(t.aula && t.segundos ? { segundos: t.segundos } : {}),
});

/** Saiu do ar: não abre mais nada. */
export const trechoNoAr = (t: Trecho) => (t.aula ? !!t.nome : !!t.conteudoNome);

const mesmoTrecho = (a: Trecho, b: Trecho) => a.conteudo === b.conteudo && a.aula === b.aula;

// ------------------------------------------------------------------ a lista

export type FiltroDaLista = 'todas' | 'nao-lidas' | 'combinados';

export const naoLida = (i: Pick<ItemDaLista, 'naoLidas' | 'marcadaNaoLida'>) => i.naoLidas > 0 || i.marcadaNaoLida;

/** As fixadas em cima e, em cada grupo, as mais recentes antes. */
export const naOrdemDaLista = (itens: readonly ItemDaLista[]): ItemDaLista[] =>
  [...itens].sort((a, b) => Number(b.fixada) - Number(a.fixada) || b.em.localeCompare(a.em));

/** A lista principal: sem os pedidos (no cartão de cima) e sem as arquivadas (no fim). */
export const conversasDaLista = (itens: readonly ItemDaLista[]) =>
  naOrdemDaLista(itens.filter((i) => !i.arquivada && i.situacao !== 'pedido-recebido'));

/** As conversas em que dá para mandar uma aula: as que já existem. O primeiro contato é um pedido, só com texto. */
export const comQuemDividir = (itens: readonly ItemDaLista[]) =>
  naOrdemDaLista(itens.filter((i) => i.situacao === 'aceita' && !!i.pessoa && !i.bloqueada));

/**
 * O nome embaixo de cada rosto: o primeiro. Com dois iguais, também a inicial do último ("Carlos M.", com o espaço que não
 * quebra a linha); se ela empata, o último inteiro ("Carlos Mota"), que ali ocupa duas linhas.
 */
export function nomesCurtos(itens: readonly Pick<ItemDaLista, 'codigo' | 'nome'>[]): Map<string, string> {
  const nomes = itens.map((i) => {
    const partes = i.nome.trim().split(/\s+/);
    const primeiro = primeiroNomeDe(i.nome);
    const ultimo = partes.length > 1 ? partes[partes.length - 1] : null;
    if (!ultimo) return [primeiro];
    return [primeiro, `${primeiro}\u00a0${ultimo[0]}.`, `${primeiro} ${ultimo}`];
  });
  const soUm = (nome: string, jeito: number) => nomes.filter((n) => (n[jeito] ?? n[0]) === nome).length === 1;
  return new Map(itens.map((i, n) => [i.codigo, nomes[n].find(soUm) ?? nomes[n][nomes[n].length - 1]]));
}

/** Fecha a frase sem dobrar o ponto de uma inicial ("Aula enviada para Carlos M."). */
export const comPonto = (frase: string) => (frase.endsWith('.') ? frase : `${frase}.`);

/** Já há conversa de verdade: o pedido que alguém apagou (e que fica uns dias para uma denúncia) não conta. */
export const temConversa = (itens: readonly ItemDaLista[]) => itens.some((i) => i.situacao !== 'nova');

export const pedidosRecebidos = (itens: readonly ItemDaLista[]) =>
  itens.filter((i) => i.situacao === 'pedido-recebido').sort((a, b) => b.em.localeCompare(a.em));

export const arquivadas = (itens: readonly ItemDaLista[]) =>
  naOrdemDaLista(itens.filter((i) => i.arquivada && i.situacao !== 'pedido-recebido'));

export const passaNoFiltro = (i: ItemDaLista, filtro: FiltroDaLista) =>
  filtro === 'todas' || (filtro === 'nao-lidas' ? naoLida(i) : i.combinadosAbertos > 0);

/** "Thiago", "Thiago e Vanessa" ou "Thiago, Vanessa e mais 3" (só os primeiros nomes). */
export function juntarNomes(nomes: readonly string[]): string {
  const curtos = nomes.map(primeiroNomeDe);
  if (curtos.length <= 1) return curtos[0] ?? '';
  if (curtos.length === 2) return `${curtos[0]} e ${curtos[1]}`;
  return `${curtos[0]}, ${curtos[1]} e mais ${curtos.length - 2}`;
}

/** A segunda linha de uma conversa na lista. */
export interface Previa {
  prefixo: string | null;
  icone: NomeDoIcone | null;
  texto: string;
  tom: 'comum' | 'nova' | 'rascunho' | 'digitando' | 'erro';
}

const ICONE_DO_TIPO: Record<TipoDaMensagem, NomeDoIcone | null> = {
  texto: null,
  trecho: 'play',
  combinado: 'combinado',
  'como-foi': 'combinado',
  olhares: 'olhares',
};

export const iconeDoTipo = (tipo: TipoDaMensagem): NomeDoIcone | null => ICONE_DO_TIPO[tipo] ?? null;

/**
 * O que a linha mostra: "digitando…" ganha de tudo; o que não foi enviado, do rascunho; o rascunho, da última mensagem
 * (menos quando há mensagem nova para ler).
 */
export function previaDe(
  i: ItemDaLista,
  extra: { digitando?: boolean; naoEnviada?: boolean; rascunhoDaqui?: string } = {},
): Previa {
  const nova = naoLida(i);
  if (extra.digitando) return { prefixo: null, icone: null, texto: 'digitando…', tom: 'digitando' };
  if (extra.naoEnviada) return { prefixo: null, icone: 'alerta', texto: 'Uma mensagem não foi enviada', tom: 'erro' };
  const rascunho = (extra.rascunhoDaqui ?? i.rascunho ?? '').trim();
  if (rascunho && !i.naoLidas) return { prefixo: 'Rascunho:', icone: null, texto: rascunho, tom: 'rascunho' };
  const tom = nova ? 'nova' : 'comum';
  if (i.novidade === 'aceitou') return { prefixo: null, icone: null, texto: 'Aceitou o seu pedido', tom };
  if (i.novidade === 'olhares') return { prefixo: null, icone: 'olhares', texto: 'As duas respostas abriram', tom };
  const u = i.ultima;
  if (!u) return { prefixo: null, icone: null, texto: i.situacao === 'aceita' ? 'Conversa aberta' : '', tom };
  if (u.apagada) return { prefixo: null, icone: null, texto: 'Mensagem apagada', tom };
  const prefixo = i.situacao === 'pedido-enviado' ? 'Pedido enviado:' : u.minha ? 'Você:' : null;
  return { prefixo, icone: iconeDoTipo(u.tipo), texto: u.resumo, tom };
}

// ------------------------------------------------------------------ as linhas de uma conversa

/** O que ainda não chegou ao servidor (a caixa de saída do aparelho). */
export interface Saida {
  situacao: 'enviando' | 'esperando' | 'falhou';
  erro: string | null;
}

/** Uma mensagem na tela: a do servidor ou uma que ainda está saindo deste aparelho. */
export type MensagemNaTela = Mensagem & { saida?: Saida };

export type LinhaDaConversa =
  | { tipo: 'dia'; chave: string; rotulo: string }
  | { tipo: 'novas'; chave: string; quantas: number }
  | {
      tipo: 'mensagem';
      chave: string;
      m: MensagemNaTela;
      /** A primeira e a última do grupo: a mesma pessoa, no mesmo dia, com menos de 5 minutos entre uma e outra. */
      primeira: boolean;
      ultima: boolean;
      /** Ela, ou a de antes no mesmo grupo, é um cartão: as duas ficam mais afastadas do que duas falas. */
      comCartao: boolean;
    };

const JUNTAS = 5 * 60_000;

const ehCartao = (m: Mensagem) => m.tipo !== 'texto' && !m.apagada;

/** As que a pessoa ainda não tinha lido quando abriu a conversa: depois de uma e até a outra. */
export interface Novas {
  depoisDe: number;
  ate: number;
}

const ehNova = (m: MensagemNaTela, depoisDe: number) => !m.minha && !m.saida && !m.apagada && m.seq > depoisDe;

/** O que há de novo ao abrir (nulo: nada). Fica assim até a pessoa sair ou responder. */
export function novasDe(c: Pick<Conversa, 'mensagens' | 'lidaAte'>): Novas | null {
  const ate = c.mensagens.findLast((m) => ehNova(m, c.lidaAte))?.seq;
  return ate === undefined ? null : { depoisDe: c.lidaAte, ate };
}

/** A primeira que a linha "novas" separa. */
export const primeiraDasNovas = (mensagens: readonly MensagemNaTela[], novas: Novas) =>
  mensagens.find((m) => ehNova(m, novas.depoisDe) && m.seq <= novas.ate);

/** Quantas chegaram e a pessoa ainda não viu (o botão que leva ao fim da conversa). */
export const quantasNovas = (c: Pick<Conversa, 'mensagens' | 'lidaAte'>) =>
  c.mensagens.filter((m) => ehNova(m, c.lidaAte)).length;

/** "1 nova mensagem", "12 novas mensagens", "Mais de 99 novas mensagens". */
export const novasMensagens = (n: number) =>
  n === 1 ? '1 nova mensagem' : `${n > 99 ? 'Mais de 99' : n} novas mensagens`;

/**
 * As mensagens com as pílulas dos dias, a linha "novas" antes da primeira que a pessoa ainda não leu e os grupos.
 * temAntes: ainda há mais antigas para buscar, e a pílula do dia da primeira espera por elas (o dia pode ter começado
 * antes; e, sem a pílula, é a mensagem que segura o lugar da tela quando as antigas chegam).
 * de e ate: só estas mensagens viram linhas (o pedaço que a tela monta).
 */
export function linhasDaConversa(
  mensagens: readonly MensagemNaTela[],
  novas: Novas | null,
  temAntes: boolean,
  agora: number,
  [de, ate]: readonly [number, number] = [0, mensagens.length],
): LinhaDaConversa[] {
  const naoLidas = novas ? mensagens.filter((m) => ehNova(m, novas.depoisDe) && m.seq <= novas.ate) : [];
  const primeiraNova = naoLidas[0]?.seq;
  const linhas: LinhaDaConversa[] = [];
  let anterior: { m: MensagemNaTela; ms: number; linha: Extract<LinhaDaConversa, { tipo: 'mensagem' }> } | null = null;
  let diaAnterior: number | null = null;
  for (const m of mensagens.slice(de, ate)) {
    const data = new Date(m.em);
    // A que espera a internet desde ontem fica no fim, depois das de hoje: ela não volta o dia.
    const dia: number = m.saida ? Math.max(diaAnterior ?? 0, diaDoCalendario(data)) : diaDoCalendario(data);
    let junto = !!anterior && anterior.m.minha === m.minha && data.getTime() - anterior.ms < JUNTAS;
    if (dia !== diaAnterior) {
      if (diaAnterior !== null || (!temAntes && de === 0))
        linhas.push({ tipo: 'dia', chave: `dia-${dia}`, rotulo: diaDaConversa(m.em, agora) });
      diaAnterior = dia;
      junto = false;
    }
    if (m.seq === primeiraNova && !m.saida) {
      linhas.push({ tipo: 'novas', chave: 'novas', quantas: naoLidas.length });
      junto = false;
    }
    if (junto && anterior) anterior.linha.ultima = false;
    const linha: Extract<LinhaDaConversa, { tipo: 'mensagem' }> = {
      tipo: 'mensagem',
      chave: m.chave,
      m,
      primeira: !junto,
      ultima: true,
      comCartao: junto && (ehCartao(m) || (!!anterior && ehCartao(anterior.m))),
    };
    linhas.push(linha);
    anterior = { m, ms: data.getTime(), linha };
  }
  return linhas;
}

/** A situação do que eu mandei (onde ela aparece: ultimaMinha). */
export type EstadoDoEnvio = 'enviando' | 'esperando' | 'falhou' | 'enviada' | 'lida';

export function estadoDoEnvio(m: MensagemNaTela, lidaPelaOutra: number | null): EstadoDoEnvio {
  if (m.saida) return m.saida.situacao;
  return lidaPelaOutra !== null && m.seq <= lidaPelaOutra ? 'lida' : 'enviada';
}

export const NOME_DO_ESTADO: Record<EstadoDoEnvio, string> = {
  enviando: 'Enviando…',
  esperando: 'Esperando a internet',
  falhou: 'Não foi enviada',
  enviada: 'Enviada',
  lida: 'Lida',
};

/** "Enviada" e "Lida" só na última da conversa, se for minha: nas outras, a resposta já contou. */
export function ultimaMinha(mensagens: readonly MensagemNaTela[]): string | null {
  const ultima = mensagens.at(-1);
  return ultima?.minha && !ultima.apagada ? ultima.chave : null;
}

/** O que uma mensagem apagada diz. Nunca quem apagou: pode ter sido a equipe, numa denúncia. */
export const textoDaApagada = (m: Pick<Mensagem, 'contaExcluida'>) =>
  m.contaExcluida ? 'Mensagem apagada: conta excluída' : 'Mensagem apagada';

const COMO_FOI: Record<ComoFoiO, (quem: string) => string> = {
  feito: (quem) => `${quem} fez`,
  'ainda-nao': () => 'Ainda não deu',
  remarcado: (quem) => `${quem} remarcou`,
  desfeito: (quem) => `${quem} desfez o combinado`,
};

/** "Tatiane fez", "Você remarcou", "Ainda não deu": o alto do cartão de "Como foi?". */
export const quemContou = (como: ComoFoiO, minha: boolean, nome: string) =>
  (COMO_FOI[como] ?? COMO_FOI.feito)(minha ? 'Você' : comoChamar(nome, true));

/** O que alguém combinou, no meio de uma frase que tem o próprio ponto. */
export const semPontoFinal = (texto: string) => texto.trim().replace(/[.!]+$/, '');

/** O texto de uma mensagem para copiar, editar e ler em voz alta. */
export function textoDe(m: Pick<Mensagem, 'tipo' | 'texto' | 'trecho' | 'combinado' | 'comoFoi' | 'olhares'>): string {
  switch (m.tipo) {
    case 'trecho': {
      if (!m.trecho) return m.texto ?? '';
      const ponto = aPartirDe(m.trecho.segundos);
      const aula = `${nomeDoTrecho(m.trecho)}${ponto ? ` ${ponto}` : ''}`;
      return m.texto ? `${aula}. ${m.texto}` : aula;
    }
    case 'combinado':
      return m.combinado?.texto ?? m.texto ?? '';
    case 'como-foi':
      return [m.comoFoi?.aconteceu, m.comoFoi?.diferente].filter(Boolean).join(' ') || (m.combinado?.texto ?? '');
    case 'olhares':
      return m.olhares?.pergunta ?? m.texto ?? '';
    default:
      return m.texto ?? '';
  }
}

/** A mensagem que pode ofender chega coberta: o texto só aparece depois do "Ver". */
export const coberta = (m: Mensagem) => m.alerta === 'ofensa' && !m.vista && !m.apagada;

/** Uma linha do que a mensagem diz, para a citação e para a denúncia: igual ao resumo que o servidor escreve. */
export function resumoDe(m: Mensagem): string {
  if (m.apagada) return 'Mensagem apagada';
  if (coberta(m)) return 'Mensagem que pode ofender';
  if (m.tipo === 'trecho') return m.texto || m.trecho?.nome || m.trecho?.conteudoNome || 'Uma aula';
  if (m.tipo !== 'como-foi') return textoDe(m);
  const f = m.comoFoi;
  const contou = f?.aconteceu ? `: ${f.aconteceu}` : '';
  switch (f?.como) {
    case 'feito':
      return `Combinado feito${contou}`;
    case 'ainda-nao':
      return `Ainda não deu${contou}`;
    case 'remarcado':
      return f.dia ? `Combinado remarcado para ${diaEMesInteiro(f.dia)}` : 'Combinado remarcado';
    case 'desfeito':
      return 'Combinado desfeito';
    default:
      return 'Contou como foi';
  }
}

/** O "Como foi?" em voz alta: quem contou já foi dito. */
const CONTOU: Record<ComoFoiO, string> = {
  feito: 'Fez',
  'ainda-nao': 'Ainda não deu',
  remarcado: 'Remarcou',
  desfeito: 'Desfez o combinado',
};

/** O começo do que o leitor de tela diz de cada tipo, logo depois de quem escreveu e da hora. */
function antesDoTexto(m: Mensagem, agora: number): string {
  switch (m.tipo) {
    case 'trecho':
      return 'Mandou uma aula: ';
    case 'combinado':
      return m.combinado ? `Combinado para ${diaInteiro(m.combinado.dia, agora)}: ` : 'Combinado: ';
    case 'como-foi': {
      const novo = m.comoFoi?.como === 'remarcado' ? m.comoFoi.dia : null;
      return `${CONTOU[m.comoFoi?.como ?? 'feito'] ?? CONTOU.feito}${novo ? ` para ${diaInteiro(novo, agora)}` : ''}: `;
    }
    case 'olhares':
      return 'Mesma aula, dois olhares: ';
    default:
      return '';
  }
}

/** Uma mensagem inteira para o leitor de tela: quem, quando, o que diz, a situação e a reação. */
export function dizerMensagem(m: MensagemNaTela, nome: string, estado: EstadoDoEnvio | null, agora: number): string {
  const quem = m.minha ? 'Você' : comoChamar(nome, true);
  if (m.apagada) return `${quem}, ${horaDe(m.em)}. ${textoDaApagada(m)}`;
  if (coberta(m)) return `${quem}, ${horaDe(m.em)}. Esta mensagem pode ofender. Toque para ver`;
  const partes = [`${quem}, ${horaDe(m.em)}. ${antesDoTexto(m, agora)}${textoDe(m)}`];
  if (m.responde)
    partes.push(
      `Em resposta a ${m.responde.minha ? 'você' : comoChamar(nome)}: ${m.responde.apagada ? 'mensagem apagada' : m.responde.resumo}`,
    );
  if (m.editada) partes.push('Editada');
  if (estado) partes.push(NOME_DO_ESTADO[estado]);
  for (const r of m.reacoes)
    partes.push(`${r.minha ? 'Você' : comoChamar(nome, true)} reagiu: ${nomeDaReacao(r.reacao)}`);
  return partes.map((p) => (/[.!?…]$/.test(p) ? p : `${p}.`)).join(' ');
}

/** Os avisos de um contato novo. O texto fala da mensagem, nunca da pessoa. */
export const TEXTO_DO_ALERTA: Record<Exclude<Alerta, 'ofensa'>, string> = {
  link: 'Confira o endereço antes de abrir. Num link que chegou por mensagem, não digite a sua senha.',
  pix: 'Esta mensagem fala de pagamento. A plataforma nunca pede dinheiro por aqui.',
  fora: 'Esta mensagem chama você para conversar em outro lugar. Fora da plataforma, não conseguimos ajudar se algo der errado.',
};

/** Dá para editar: é minha, de texto, já chegou e está nos 15 minutos. */
export const podeEditar = (m: MensagemNaTela, agora: number) =>
  m.minha && m.tipo === 'texto' && !m.saida && !m.apagada && !!m.editavelAte && Date.parse(m.editavelAte) > agora;

// ------------------------------------------------------------------ juntar o que chega

/** Põe as mensagens novas no lugar delas (pelo número): as que já estavam são trocadas, sem repetir. */
export function juntarMensagens(atuais: readonly Mensagem[], novas: readonly Mensagem[]): Mensagem[] {
  if (!novas.length) return atuais as Mensagem[];
  const porSeq = new Map(atuais.map((m) => [m.seq, m]));
  for (const m of novas) porSeq.set(m.seq, porSeq.get(m.seq)?.vista ? { ...m, vista: true } : m);
  return [...porSeq.values()].sort((a, b) => a.seq - b.seq);
}

/**
 * Um combinado e os dois olhares moram numa mensagem e aparecem em outras ("Como foi?"): a novidade de um chega a todas
 * as mensagens dele que estão na tela. E quem citou uma mensagem que foi apagada deixa de mostrar o que ela dizia.
 */
function espalhar(mensagens: Mensagem[], novas: readonly Mensagem[]): Mensagem[] {
  const combinados = new Map(novas.flatMap((m) => (m.combinado ? [[m.combinado.id, m.combinado] as const] : [])));
  const olhares = new Map(novas.flatMap((m) => (m.olhares ? [[m.olhares.id, m.olhares] as const] : [])));
  const apagadas = new Set(novas.flatMap((m) => (m.apagada ? [m.seq] : [])));
  if (!combinados.size && !olhares.size && !apagadas.size) return mensagens;
  return mensagens.map((m) => {
    const c = m.combinado && combinados.get(m.combinado.id);
    const o = m.olhares && olhares.get(m.olhares.id);
    const r = m.responde && !m.responde.apagada && apagadas.has(m.responde.seq) ? m.responde : null;
    if (!c && !o && !r) return m;
    return {
      ...m,
      combinado: c ?? m.combinado,
      olhares: o ?? m.olhares,
      responde: r ? { ...r, apagada: true } : m.responde,
    };
  });
}

const AULAS_NA_FICHA = 6;

/** A aula de uma mensagem, mesmo de uma que acabou de ser apagada. */
const aulaQueLevava = (m: Mensagem | undefined): Trecho | null =>
  m?.trecho ?? m?.olhares?.trecho ?? (m?.tipo === 'combinado' ? (m.combinado?.trecho ?? null) : null);
/** A aula que uma mensagem leva (nula: não leva, ou foi apagada). */
const aulaDe = (m: Mensagem): Trecho | null => (m.apagada ? null : aulaQueLevava(m));

/** Apagaram uma mensagem que podia ter uma aula e que não está na tela: só o servidor sabe quais aulas sobraram. */
export const apagouAulaForaDaTela = (c: Pick<Conversa, 'mensagens'>, m: Mensagem): boolean =>
  m.apagada && (m.tipo === 'trecho' || m.tipo === 'olhares') && !c.mensagens.some((x) => x.seq === m.seq);

/** A conversa com as mensagens que chegaram: a lista, os combinados e as aulas trocadas. */
export function comMensagens(c: Conversa, chegaram: readonly Mensagem[]): Conversa {
  if (!chegaram.length) return c;
  // Uma mudança numa mensagem mais antiga que a primeira da tela não entra: abriria um buraco entre as duas. Ela vem, já
  // mudada, quando a pessoa puxar o passado.
  const primeira = c.temAntes ? (c.mensagens[0]?.seq ?? 0) : 0;
  const ultima = c.mensagens.at(-1)?.seq ?? 0;
  const mensagens = espalhar(
    juntarMensagens(
      c.mensagens,
      chegaram.filter((m) => m.seq >= primeira),
    ),
    chegaram,
  );
  let { combinados, aulas } = c;
  for (const m of chegaram) {
    if (m.apagada) {
      // O cartão apagado leva o combinado dele e, se nenhuma outra mensagem tem a mesma aula, a aula.
      combinados = combinados.filter((x) => x.seq !== m.seq);
      const saiu = aulaQueLevava(c.mensagens.find((x) => x.seq === m.seq));
      const emOutra = mensagens.some((x) => {
        const aula = saiu && aulaDe(x);
        return !!aula && mesmoTrecho(aula, saiu);
      });
      if (saiu && !emOutra) aulas = aulas.filter((a) => !mesmoTrecho(a, saiu));
      continue;
    }
    const novo = m.combinado;
    if (novo) {
      const i = combinados.findIndex((x) => x.id === novo.id);
      combinados = i < 0 ? [novo, ...combinados] : combinados.map((x) => (x.id === novo.id ? novo : x));
    }
    // Só a que acabou de chegar vem para a frente: uma reação numa aula antiga não muda a ordem.
    const aula = m.seq > ultima ? aulaDe(m) : null;
    if (aula?.nome && !(aulas[0] && mesmoTrecho(aulas[0], aula)))
      aulas = [aula, ...aulas.filter((a) => !mesmoTrecho(a, aula))].slice(0, AULAS_NA_FICHA);
  }
  return { ...c, mensagens, combinados, aulas };
}

/**
 * As mudanças desde a versão que o aparelho tinha. Se um aviso mais novo passou na frente desta resposta, dela só entram as
 * mensagens que ainda faltavam.
 */
export function comMudancas(c: Conversa, m: MudancasDaConversa): Conversa {
  const novas =
    m.versao < c.versao ? m.mensagens.filter((n) => !c.mensagens.some((x) => x.seq === n.seq)) : m.mensagens;
  return {
    ...comMensagens(c, novas),
    versao: Math.max(c.versao, m.versao),
    situacao: m.situacao,
    impedimento: m.impedimento,
    frase: m.frase,
    recebe: m.recebe,
    lidaPelaOutra: m.lidaPelaOutra,
  };
}

/** Uma página do passado, antes das que já estão na tela. */
export const comAntigas = (c: Conversa, pagina: PaginaDaConversa): Conversa => ({
  ...c,
  // As da tela ganham das que vieram agora: já podem ter uma mudança mais nova.
  mensagens: juntarMensagens(pagina.mensagens, c.mensagens),
  temAntes: pagina.temAntes,
});

/**
 * A conversa lida de novo, sem perder o passado que a pessoa já tinha puxado: só continua se emenda com o que veio (se a
 * conversa foi limpa em outro aparelho, o passado sai daqui também). O passado que fica ainda é o da versão de antes, e a
 * conversa inteira volta a ela: quem lê pede em seguida o que mudou desde então.
 */
export function costurar(antes: Conversa | undefined, nova: Conversa): Conversa {
  const primeira = nova.mensagens[0]?.seq;
  if (!antes || primeira === undefined) return nova;
  const jaVistas = new Set(antes.mensagens.flatMap((m) => (m.vista ? [m.seq] : [])));
  const mensagens = nova.mensagens.map((m) => (jaVistas.has(m.seq) ? { ...m, vista: true } : m));
  const velhas = antes.mensagens.filter((m) => m.seq < primeira);
  const emenda = antes.mensagens.some((m) => m.seq === primeira || m.seq === primeira - 1);
  if (!nova.temAntes || !velhas.length || !emenda) return { ...nova, mensagens };
  return {
    ...nova,
    mensagens: [...velhas, ...mensagens],
    temAntes: antes.temAntes,
    versao: Math.min(antes.versao, nova.versao),
  };
}

/** Quantas mensagens antigas o aparelho guarda de uma conversa que a pessoa fechou. */
const GUARDADAS = 60;

/** Ao sair, a conversa fica só com o fim: abrir de novo é leve, e o passado volta a pedido. */
export const encurtar = (c: Conversa): Conversa =>
  c.mensagens.length > GUARDADAS + 20 ? { ...c, mensagens: c.mensagens.slice(-GUARDADAS), temAntes: true } : c;

/** A linha da conversa trocada (ou posta) na lista. */
export const comItem = (itens: readonly ItemDaLista[], novo: ItemDaLista): ItemDaLista[] => [
  novo,
  ...itens.filter((i) => i.codigo !== novo.codigo),
];
