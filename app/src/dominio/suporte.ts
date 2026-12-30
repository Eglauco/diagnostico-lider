import { aulasDe, qualAula, umVideoSo, type Titulo } from './catalogo';
import { formatarTempo } from './formatos';
import { diaDaConversa, horaDe } from './mensagens';

/*
 * O Suporte como o site o mostra: CÓPIA de frontend/src/app/portal/suporte/{tipos-do-suporte,regras-do-suporte,
 * aula-do-endereco,fio-do-suporte}.ts e de frontend/src/app/compartilhado/{contagem,assuntos-do-suporte}.ts. Mude juntos. No
 * servidor, os tipos estão em SuporteDtos.java, os limites em RegrasDoSuporte.java e os ícones dos assuntos em
 * PainelDosAjustes.java. As frases vêm prontas de lá: o site, o app, o aviso do celular e o e-mail dizem sempre o mesmo.
 */

// ------------------------------------------------------------------ o que o servidor manda

export interface Funcionamento {
  aberto: boolean;
  /** "Atendendo agora", "Fechado agora". */
  titulo: string;
  frase: string;
  volta: string | null;
  fecha: string | null;
  semana: { dias: string; horas: string }[];
}

export interface DaEquipe {
  nome: string;
  foto: string | null;
}

export interface Dica {
  pergunta: string;
  resposta: string;
  link: string | null;
  linkTexto: string | null;
}

export type IconeDoAssunto =
  'conta' | 'video' | 'certificado' | 'plano' | 'loja' | 'conversa' | 'celular' | 'aviso' | 'outro';

export interface Assunto {
  id: number;
  nome: string;
  icone: IconeDoAssunto;
  dicas: Dica[];
}

export interface Contexto {
  onde: string | null;
  conteudo: string | null;
  aula: string | null;
  segundos: number | null;
  app: boolean;
  aparelho: string | null;
  versao: string | null;
}

export interface Fila {
  /** 0: fora do horário. */
  posicao: number;
  naFrente: number;
  titulo: string;
  espera: string;
  demorou: boolean;
  media: string | null;
  atendendo: string | null;
}

/** O que a barra que acompanha a pessoa pelo app diz. chama: é a vez dela. */
export interface Barra {
  texto: string;
  tom: 'fila' | 'conversa' | 'chama';
}

export type Resolveu = 'sim' | 'em-parte' | 'nao';

export interface Avaliacao {
  /** Ainda dá para avaliar (ou mudar a nota). */
  pode: boolean;
  nota: number | null;
  resolveu: Resolveu | null;
  comentario: string | null;
}

export type Situacao = 'fila' | 'conversa' | 'encerrado';
export type Fim = 'resolvido' | 'nao-resolvido' | 'inatividade' | 'desistencia';

export interface Estado {
  id: number;
  protocolo: string;
  situacao: Situacao;
  /** Deixado com a equipe fechada: espera sem relógio. */
  recado: boolean;
  assunto: string | null;
  contexto: Contexto;
  fila: Fila | null;
  atendente: DaEquipe | null;
  lidaPelaEquipe: number;
  lidaPorMim: number;
  ultimaSeq: number;
  versao: number;
  novas: number;
  abertoEm: string;
  encerradoEm: string | null;
  fim: Fim | null;
  fimPorExtenso: string | null;
  /** Até quando dá para continuar a mesma conversa (nulo: não dá). */
  reabreAte: string | null;
  perguntou: boolean;
  /** Quando ela encerra sozinha se a pessoa não responder (nulo: não há prazo). */
  encerraEm: string | null;
  /** Nula enquanto ele não encerra. */
  avaliacao: Avaliacao | null;
  barra: Barra | null;
}

export interface ImagemDaConversa {
  /** Nula: o prazo de guarda acabou, e ela foi apagada. */
  url: string | null;
  largura: number;
  altura: number;
}

export interface Mensagem {
  seq: number;
  chave: string;
  de: 'eu' | 'equipe' | 'sistema';
  nome: string | null;
  foto: string | null;
  tipo: 'texto' | 'imagem' | 'aviso';
  texto: string | null;
  imagem: ImagemDaConversa | null;
  /** O código do aviso do sistema (o texto já vem pronto). */
  aviso: string | null;
  em: string;
}

export interface Conversa {
  estado: Estado;
  mensagens: Mensagem[];
}

/** Uma linha de "Meus atendimentos". */
export interface Resumo {
  id: number;
  protocolo: string;
  situacao: Situacao;
  assunto: string | null;
  comeco: string;
  abertoEm: string;
  ultima: string;
  encerradoEm: string | null;
  fim: Fim | null;
  fimPorExtenso: string | null;
  nota: number | null;
  podeReabrir: boolean;
  novas: number;
}

export interface Lista {
  atendimentos: Resumo[];
  temMais: boolean;
}

export interface Inicio {
  ligado: boolean;
  /** O recado da equipe para todos (uma instabilidade, por exemplo). */
  aviso: string | null;
  funcionamento: Funcionamento;
  equipe: DaEquipe[];
  atendendo: string | null;
  media: string | null;
  assuntos: Assunto[];
  atual: Estado | null;
  ultimos: Resumo[];
  total: number;
  registro: string;
}

/** O que vai junto com a primeira mensagem para a equipe entender onde a pessoa estava. */
export interface ContextoDoPedido {
  onde: string | null;
  conteudo: string | null;
  aula: string | null;
  segundos: number | null;
  aparelho: string | null;
  versao: string | null;
}

/** A primeira mensagem, que abre o atendimento. */
export interface Abrir {
  chave: string;
  assunto: number | null;
  texto: string | null;
  /** Vem uma imagem logo depois. */
  imagem: boolean;
  contexto: ContextoDoPedido | null;
}

/** O que a linha avisa do Suporte. */
export type AvisoDoSuporte =
  | { t: 'suporte'; a: number; e: Estado; m: Mensagem[] }
  | { t: 'suporte-digitando'; a: number }
  | { t: 'suporte-ajustes' };

// ------------------------------------------------------------------ as regras

export const LIMITE_DO_TEXTO = 4_000;
export const LIMITE_DO_COMENTARIO = 1_000;
/** Até aqui a nota é baixa: a tela oferece continuar a conversa. */
export const NOTA_BAIXA = 6;
export const DIGITANDO_NA_TELA = 6_000;
export const DIGITANDO_A_CADA = 3_000;
/** Quantas pessoas a curva da fila mostra na frente: acima disto, o número diz o resto. */
export const NA_CURVA = 5;
/** Mensagens seguidas da mesma pessoa dentro deste tempo ficam juntas (ms). */
const JUNTAS_ATE = 5 * 60_000;

/** Os avisos do sistema que contam uma novidade para quem está em outro lugar. */
export const CHAMAM: ReadonlySet<string> = new Set([
  'entrou',
  'trocou',
  'continuou',
  'perguntou',
  'vai-encerrar',
  'resolvido',
  'nao-resolvido',
  'inatividade',
]);

/** O dia em que ela acaba, "até 31 de dezembro": quanto falta para poder continuar a mesma conversa. */
const DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });
export const ateODia = (iso: string): string => `até ${DIA.format(new Date(iso))}`;

/** A pessoa pode escrever: o atendimento está aberto. */
export const estaAberto = (e: Pick<Estado, 'situacao'> | null | undefined): boolean =>
  !!e && e.situacao !== 'encerrado';

/** A pessoa não ficou bem atendida: a nota foi baixa ou o problema continua, no todo ou em parte. */
export const faltou = (nota: number | null, resolveu: string | null): boolean =>
  (nota ?? 10) <= NOTA_BAIXA || resolveu === 'nao' || resolveu === 'em-parte';

/** A pergunta que combina com a nota. */
export function perguntaDaNota(nota: number): string {
  if (nota <= NOTA_BAIXA) return 'O que mais pesou na sua nota?';
  return nota <= 8 ? 'O que faltou para a nota ser maior?' : 'O que mais ajudou você?';
}

/** Dá para tirar da frente: o convite do fim e o recado de quando a equipe está fechada. */
export const semPressa = (e: Estado | null): boolean =>
  e?.situacao === 'encerrado' || (e?.situacao === 'fila' && e.fila?.posicao === 0);

/** O que a pessoa dispensou: o atendimento e a última mensagem. Só volta se acontecer mais alguma coisa. */
export const ateOnde = (e: Estado): string => `${e.id}:${e.ultimaSeq}`;

/**
 * "às 14:35", "à 01:10". A hora fica presa à palavra de antes: sozinha na linha de baixo, ela se perde. As frases que chegam
 * do servidor já vêm assim.
 */
export const asHoras = (iso: string): string => `${new Date(iso).getHours() < 2 ? 'à' : 'às'}\u00A0${horaDe(iso)}`;

/** Quanto falta, "4:31" ou "1:04:31" (nulo: acabou). */
export function contagem(ate: string, agora: number): string | null {
  const s = Math.ceil((Date.parse(ate) - agora) / 1000);
  if (!(s > 0)) return null;
  const dois = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${dois(m)}:${dois(s % 60)}` : `${m}:${dois(s % 60)}`;
}

/** "Continuar no módulo 1, aula 1", "Continuar na aula 3". */
export const continuarNa = (qual: string): string => `Continuar ${qual.startsWith('módulo') ? 'no' : 'na'} ${qual}`;

// ------------------------------------------------------------------ de onde a pessoa vem

const TELAS: [RegExp, string][] = [
  [/^\/$/, 'Início'],
  [/^\/clipes/, 'Clipes'],
  [/^\/(comunidade|escrever|post|busca-na-comunidade|lider)/, 'Comunidade'],
  [/^\/perfil-na-comunidade/, 'Perfil na comunidade'],
  [/^\/buscar/, 'Buscar'],
  [/^\/jornada/, 'Minha jornada'],
  [/^\/loja/, 'Loja'],
  [/^\/meu-plano/, 'Meu plano'],
  [/^\/(planos|tudo-aberto)/, 'Planos'],
  [/^\/ranking/, 'Ranking'],
  [/^\/certificados/, 'Certificados'],
  [/^\/avalia(coes|cao)/, 'Avaliações'],
  [/^\/avisos-no-celular/, 'Avisos no celular'],
  [/^\/avisos/, 'Avisos'],
  [/^\/meu-perfil/, 'Meu perfil'],
  [/^\/minha-lista/, 'Minha lista'],
  [/^\/categoria/, 'Categorias'],
  [/^\/novidades/, 'Novidades'],
  [/^\/mentores/, 'Página do mentor'],
  [/^\/mentor/, 'Perguntas das aulas'],
  [/^\/(minhas-)?pergunta/, 'Minhas perguntas'],
  [/^\/mensagens/, 'Mensagens'],
  [/^\/excluir-conta/, 'Excluir a conta'],
  [/^\/aceitar-termos/, 'Termos de uso'],
  [/^\/pessoas-bloqueadas/, 'Pessoas bloqueadas'],
];

/** O nome da tela em que a pessoa estava: a equipe entende o pedido sem perguntar (e ela pode tirar). */
export function nomeDaTela(caminho: string | null, titulos: readonly Titulo[]): string | null {
  if (!caminho) return null;
  const [, conteudo] = /^\/(?:conteudo|assistir|perguntas)\/([^/?]+)/.exec(caminho) ?? [];
  if (conteudo) return titulos.find((t) => t.id === conteudo)?.nome ?? null;
  return TELAS.find(([qual]) => qual.test(caminho))?.[1] ?? null;
}

/** O endereço do Suporte para falar de uma aula: quem chega por ele não precisa explicar qual é. */
export const sobreAAula = (conteudo: string, aula: string | null, segundos: number) => ({
  pathname: '/suporte' as const,
  params: {
    sobre: 'video',
    conteudo,
    ...(aula ? { aula } : {}),
    ...(segundos >= 1 ? { em: String(Math.floor(segundos)) } : {}),
  },
});

/** O endereço do Suporte com o assunto do plano já escolhido. */
export const SOBRE_O_PLANO = { pathname: '/suporte' as const, params: { sobre: 'plano' } };

export interface AulaDoPedido {
  conteudo: string;
  aula: string | null;
  segundos: number | null;
  /** "Destrave a sua carreira, aula 3, em 2:14". */
  texto: string;
}

/** A aula que veio no endereço (nula: nenhuma, ou ela saiu do app). */
export function aulaDoPedido(
  veio: { conteudo?: string; aula?: string; em?: string },
  titulos: readonly Titulo[],
): AulaDoPedido | null {
  const t = veio.conteudo ? titulos.find((x) => x.id === veio.conteudo) : undefined;
  if (!t) return null;
  const aula = aulasDe(t).find((a) => a.id === veio.aula);
  const em = Math.floor(Number(veio.em));
  const segundos = aula && em > 0 ? em : null;
  return {
    conteudo: t.id,
    aula: aula?.id ?? null,
    segundos,
    texto:
      t.nome +
      (aula && !umVideoSo(t) ? `, ${qualAula(t, aula)}` : '') +
      (segundos ? `, em ${formatarTempo(segundos)}` : ''),
  };
}

/** O que vem depois do nome do conteúdo: ", módulo 1, aula 3, em 2:14: ". */
const RESTO = /^(, (módulo\s\d+, )?aula\s\d+)?(, em [\d:]*\d)?: ?/;

/** O texto com esta aula na frente. A de um pedido anterior sai: quem volta ao vídeo e pede de novo fala do ponto novo. */
export function comAAula(aula: AulaDoPedido, texto: string, titulos: readonly Titulo[]): string {
  // O nome de um conteúdo pode começar com o de outro: vale o mais comprido.
  const [outra] = titulos.filter((t) => texto.startsWith(t.nome)).sort((x, y) => y.nome.length - x.nome.length);
  const resto = outra ? texto.slice(outra.nome.length) : '';
  return `${aula.texto}: ${RESTO.test(resto) ? resto.replace(RESTO, '') : texto}`;
}

// ------------------------------------------------------------------ o atendimento neste aparelho

/** Uma imagem escolhida, já reduzida e guardada no aparelho. */
export interface ImagemPronta {
  uri: string;
  largura: number;
  altura: number;
}

/** Uma mensagem que o servidor ainda não confirmou. */
export interface Saindo {
  /** A mesma em toda tentativa: repetir não manda duas vezes. */
  chave: string;
  texto: string | null;
  imagem: ImagemPronta | null;
  em: string;
  /** esperando: falta a internet, e ela sai sozinha quando voltar. falhou: a pessoa decide. */
  estado: 'enviando' | 'esperando' | 'falhou';
  /** O que o servidor explicou. */
  falha: string | null;
}

/**
 * Um atendimento neste aparelho: o que o servidor contou e o que ainda está saindo. Nasce sem número (0) quando a pessoa manda
 * a primeira mensagem, e continua o mesmo (a ref) quando o servidor responde com ele.
 */
export interface Atendimento {
  ref: string;
  id: number;
  estado: Estado | null;
  mensagens: readonly Mensagem[];
  saindo: readonly Saindo[];
  /** As mensagens já vieram (a barra só conhece o estado). */
  lido: boolean;
  /** Por que não abriu. */
  falha: string | null;
  /** Não existe, ou é de outra conta. */
  sumiu: boolean;
  /** O que está sendo feito agora: um botão por vez. */
  fazendo: string | null;
}

export const atendimentoNovo = (ref: string, id = 0): Atendimento => ({
  ref,
  id,
  estado: null,
  mensagens: [],
  saindo: [],
  lido: false,
  falha: null,
  sumiu: false,
  fazendo: null,
});

/** Ainda sem resposta do servidor também vale: a pessoa já pode escrever a próxima. */
export const daParaEscrever = (a: Atendimento): boolean => (a.estado ? estaAberto(a.estado) : !a.falha);

/** O número da última mensagem que a tela tem: o servidor manda só as de depois. */
export const ultimaDe = (a: Atendimento): number => a.mensagens.at(-1)?.seq ?? 0;

/** As que já estavam e as novas, sem repetir, na ordem. */
export function juntarMensagens(atuais: readonly Mensagem[], novas: readonly Mensagem[]): readonly Mensagem[] {
  if (!novas.length) return atuais;
  const porSeq = new Map(atuais.map((m) => [m.seq, m]));
  for (const m of novas) porSeq.set(m.seq, m);
  return [...porSeq.values()].sort((a, b) => a.seq - b.seq);
}

// ------------------------------------------------------------------ as linhas da conversa

/** Uma fala na tela: a do servidor ou uma que ainda está saindo. */
export interface Fala {
  chave: string;
  seq: number | null;
  de: 'eu' | 'equipe';
  nome: string | null;
  foto: string | null;
  texto: string | null;
  imagem: { url: string | null; uri: string | null; largura: number; altura: number } | null;
  em: string;
  saindo: Saindo | null;
}

export type LinhaDoFio =
  | { tipo: 'comeco'; chave: 'comeco' }
  | { tipo: 'dia'; chave: string; rotulo: string }
  | { tipo: 'novas'; chave: 'novas'; quantas: number }
  | { tipo: 'mensagem'; chave: string; seq: number | null; f: Fala; primeira: boolean; ultima: boolean }
  /** Os avisos do sistema seguidos ficam num bloco só. */
  | { tipo: 'aviso'; chave: string; seq: number; textos: { chave: string; texto: string; em: string }[] }
  /** O que espera a pessoa no fim: a fila, "Falta a sua resposta" ou a avaliação. */
  | { tipo: 'cartao'; chave: string; qual: 'espera' | 'falta-responder' | 'avaliacao' };

const falaDe = (m: Mensagem): Fala => ({
  chave: m.chave,
  seq: m.seq,
  de: m.de === 'eu' ? 'eu' : 'equipe',
  nome: m.nome,
  foto: m.foto,
  texto: m.texto,
  imagem: m.imagem ? { ...m.imagem, uri: null } : null,
  em: m.em,
  saindo: null,
});

const falaSaindo = (s: Saindo): Fala => ({
  chave: s.chave,
  seq: null,
  de: 'eu',
  nome: null,
  foto: null,
  texto: s.texto,
  imagem: s.imagem ? { url: null, ...s.imagem } : null,
  em: s.em,
  saindo: s,
});

const diaDe = (iso: string): number => {
  const d = new Date(iso);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
};

/** Seguidas da mesma pessoa, no mesmo dia, com menos de 5 minutos entre uma e outra. A que não foi enviada fica só. */
const juntas = (x: Fala, y: Fala): boolean =>
  x.de === y.de &&
  (x.de === 'eu' || x.nome === y.nome) &&
  x.saindo?.estado !== 'falhou' &&
  diaDe(x.em) === diaDe(y.em) &&
  Date.parse(y.em) - Date.parse(x.em) < JUNTAS_ATE;

/** As que a equipe mandou e a pessoa ainda não tinha visto quando abriu a conversa. Uma só não precisa de marca. */
export function novasAoAbrir(a: Atendimento): { depoisDe: number; ate: number } | null {
  if (!a.estado) return null;
  const depoisDe = a.estado.lidaPorMim;
  const novas = a.mensagens.filter((m) => m.de === 'equipe' && m.seq > depoisDe);
  return novas.length >= 2 ? { depoisDe, ate: novas[novas.length - 1].seq } : null;
}

/** A primeira que a equipe mandou e a pessoa ainda não leu: a conversa abre nela. */
export const primeiraNaoLida = ({ estado, mensagens }: Atendimento): Mensagem | undefined =>
  estado ? mensagens.find((m) => m.de === 'equipe' && m.seq > estado.lidaPorMim) : undefined;

/** Qual cartão espera a pessoa no fim da conversa. */
export function cartaoDoFim(e: Estado | null, chegou: boolean): 'espera' | 'falta-responder' | 'avaliacao' | null {
  if (!e) return null;
  if (e.situacao === 'fila' || chegou) return 'espera';
  if (e.situacao === 'conversa') return e.perguntou || e.encerraEm ? 'falta-responder' : null;
  return e.avaliacao?.pode ? 'avaliacao' : null;
}

/**
 * As linhas da conversa: de onde ela começou, os dias, o que a pessoa ainda não tinha lido, as falas em grupos, os avisos do
 * sistema e o cartão do fim. Com "Falta a sua resposta" à vista, o aviso que diz o mesmo sai do fio.
 */
export function linhasDoFio(
  a: Atendimento,
  novas: { depoisDe: number; ate: number } | null,
  cartao: 'espera' | 'falta-responder' | 'avaliacao' | null,
  agora: number,
): LinhaDoFio[] {
  const linhas: LinhaDoFio[] = [{ tipo: 'comeco', chave: 'comeco' }];
  let mensagens = a.mensagens;
  if (cartao === 'falta-responder') {
    let fim = mensagens.length;
    while (fim > 0 && ['perguntou', 'vai-encerrar'].includes(mensagens[fim - 1].aviso ?? '')) fim--;
    mensagens = mensagens.slice(0, fim);
  }
  const naoLidas = novas
    ? mensagens.filter((m) => m.de === 'equipe' && m.seq > novas.depoisDe && m.seq <= novas.ate)
    : [];
  let dia: number | null = null;
  let anterior: Extract<LinhaDoFio, { tipo: 'mensagem' }> | null = null;

  const mudouODia = (em: string) => {
    if (diaDe(em) === dia) return;
    dia = diaDe(em);
    linhas.push({ tipo: 'dia', chave: `dia-${dia}`, rotulo: diaDaConversa(em, agora) });
    anterior = null;
  };
  const por = (f: Fala) => {
    const junto = !!anterior && juntas(anterior.f, f);
    if (junto && anterior) anterior.ultima = false;
    const linha: Extract<LinhaDoFio, { tipo: 'mensagem' }> = {
      tipo: 'mensagem',
      chave: f.chave,
      seq: f.seq,
      f,
      primeira: !junto,
      ultima: true,
    };
    linhas.push(linha);
    anterior = linha;
  };

  for (const m of mensagens) {
    mudouODia(m.em);
    if (naoLidas.length && m.seq === naoLidas[0].seq) {
      linhas.push({ tipo: 'novas', chave: 'novas', quantas: naoLidas.length });
      anterior = null;
    }
    if (m.de === 'sistema') {
      const texto = { chave: m.chave, texto: m.texto ?? '', em: m.em };
      const antes = linhas.at(-1);
      if (antes?.tipo === 'aviso') {
        antes.textos.push(texto);
        antes.seq = m.seq;
      } else linhas.push({ tipo: 'aviso', chave: `aviso-${m.chave}`, seq: m.seq, textos: [texto] });
      anterior = null;
      continue;
    }
    por(falaDe(m));
  }
  // O que espera a internet desde ontem não volta o dia: ele sai agora.
  for (const s of a.saindo) {
    if (dia === null || diaDe(s.em) > dia) mudouODia(s.em);
    por(falaSaindo(s));
  }
  if (cartao) linhas.push({ tipo: 'cartao', chave: `cartao-${cartao}`, qual: cartao });
  return linhas;
}

/** "Enviada" ou "Lida", só embaixo da última linha da conversa, se for minha: nas outras, a resposta já contou. */
export function reciboDe(a: Atendimento): { chave: string; lida: boolean } | null {
  if (a.saindo.length || !a.estado) return null;
  const m = a.mensagens.findLast((x) => x.de !== 'sistema');
  return m?.de === 'eu' ? { chave: m.chave, lida: a.estado.lidaPelaEquipe >= m.seq } : null;
}

/** Como a mensagem é lida em voz alta. */
export const dizerFala = (f: Fala, hora: string): string =>
  [f.de === 'eu' ? 'Você' : `${f.nome ?? 'Equipe'}, do suporte`, f.imagem ? 'uma imagem' : f.texto, hora]
    .filter(Boolean)
    .join('. ');

// ------------------------------------------------------------------ as horas que o servidor escreve

/** O relógio daqui marca outra hora que o de Brasília. Conferido de novo quando ele muda: quem viaja troca de fuso com a tela aberta. */
let conferido: { daqui: number; fora: boolean } | null = null;
function foraDeBrasilia(): boolean {
  const agora = new Date();
  const daqui = agora.getTimezoneOffset();
  if (conferido?.daqui !== daqui) {
    const dita = (timeZone?: string) =>
      new Intl.DateTimeFormat('pt-BR', { timeZone, day: 'numeric', hour: 'numeric', minute: 'numeric' }).format(agora);
    conferido = { daqui, fora: dita('America/Sao_Paulo') !== dita() };
  }
  return conferido.fora;
}

/** "Hoje, até as 18h (horário de Brasília)." */
const comOFuso = (frase: string): string => frase.replace(/\d+h\d*|meia-noite/, '$& (horário de Brasília)');

/** A hora de um momento sai no relógio daqui: em Manaus, "Responda até as 14h35" vira "Responda até as 13h35". */
function noRelogioDaqui(frase: string, quando: string | null): string {
  if (!quando) return frase;
  const d = new Date(quando);
  const [h, min] = [d.getHours(), d.getMinutes()];
  const dita = h || min ? `${h}h${min ? String(min).padStart(2, '0') : ''}` : 'meia-noite';
  return frase.replace(/as?\u00A0(\d+h\d*|meia-noite)/, `${h < 2 ? 'a' : 'as'}\u00A0${dita}`);
}

/* O servidor escreve as frases com a hora de Brasília. Para quem está em outro fuso, elas chegam à tela contando isso. */
export const inicioDaqui = (i: Inicio): Inicio =>
  foraDeBrasilia() ? { ...i, funcionamento: { ...i.funcionamento, frase: comOFuso(i.funcionamento.frase) } } : i;

export function estadoDaqui(e: Estado): Estado {
  if (!foraDeBrasilia()) return e;
  return {
    ...e,
    fila: e.fila && { ...e.fila, espera: comOFuso(e.fila.espera) },
    barra: e.barra && { ...e.barra, texto: noRelogioDaqui(e.barra.texto, e.encerraEm) },
  };
}

export const mensagemDaqui = (m: Mensagem): Mensagem =>
  m.aviso === 'vai-encerrar' && foraDeBrasilia() ? { ...m, texto: comOFuso(m.texto ?? '') } : m;
