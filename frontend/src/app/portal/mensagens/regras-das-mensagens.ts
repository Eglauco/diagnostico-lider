import { alturaNaCurva } from '../../compartilhado/curva-carreira';
import { numero } from '../../compartilhado/formatos';
import { nomeEmPartes, primeiroNome } from '../catalogo';
import type { Combinado, Item, Trecho } from './tipos-das-mensagens';

/*
 * As regras das Mensagens que a tela também precisa saber: os limites, as reações, os dias e as horas. As mesmas estão em
 * backend/.../mensagens/RegrasDasMensagens.java e em app/src/dominio/mensagens.ts: mude as três juntas.
 */

/** O pedido (a primeira mensagem a quem ainda não conversa com você). */
export const LIMITE_DO_PEDIDO = 300;
export const LIMITE_DA_MENSAGEM = 4_000;
/** Acima disso, a mensagem aparece cortada, com "Ler mais". */
export const CORTE_DA_MENSAGEM = 600;
export const LIMITE_DO_COMBINADO = 140;
export const DIAS_DO_COMBINADO = 60;
/** Por quantos dias o cartão "É hoje" espera você contar como foi (o de quem combinou com você aparece só no dia). */
export const DIAS_DO_CARTAO_HOJE = 7;
export const COMBINADOS_ABERTOS = 3;
export const LIMITE_DO_COMO_FOI = 1_000;
export const LIMITE_DA_PERGUNTA_DOS_OLHARES = 300;
export const LIMITE_DA_RESPOSTA_DOS_OLHARES = 1_000;
export const LIMITE_DA_NOTA_DA_DENUNCIA = 500;
export const MENSAGENS_DA_DENUNCIA = 30;
/** Quantas mensagens a busca devolve, as mais novas primeiro (ACHADAS em RegrasDasMensagens.java). */
export const ACHADAS = 30;
/** Para quantas pessoas uma aula vai de uma vez, no site e no app: é para quem vai gostar dela, não para a lista toda. */
export const PESSOAS_POR_VEZ = 5;
/** Por quanto tempo o "digitando…" fica na tela, e de quanto em quanto ele sai daqui (ms). */
export const DIGITANDO_NA_TELA = 6_000;
export const DIGITANDO_A_CADA = 3_000;
/** Mensagens da mesma pessoa com menos que isso entre elas ficam juntas, com a hora só na última (ms). */
export const JUNTAS_ATE = 5 * 60_000;

/** As seis do alto do menu da mensagem, na ordem. */
export const REACOES_RAPIDAS = ['👏', '❤️', '💡', '😄', '😮', '🙏'] as const;
/** As do "+". */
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

/** O nome de cada reação, para o leitor de tela. */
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
export const nomeDaReacao = (r: string): string => NOMES_DAS_REACOES[r] ?? r;

/** Os do botão de carinhas do campo de escrever, no computador (no celular, o teclado já tem). */
export const CARINHAS = [
  '😀',
  '😄',
  '😂',
  '🙂',
  '😉',
  '😍',
  '🤔',
  '😅',
  '😬',
  '😮',
  '😢',
  '😴',
  '👍',
  '👏',
  '🙌',
  '🙏',
  '💪',
  '🤝',
  '👀',
  '🧠',
  '❤️',
  '🔥',
  '🎉',
  '🚀',
  '✅',
  '💡',
  '📌',
  '📅',
  '⏰',
  '☕',
  '🏗️',
  '📈',
  '🎯',
  '💯',
  '⚠️',
  '✍️',
] as const;

// ——— Os dias e as horas (sempre no fuso do aparelho) ———

const HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const SEMANA = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' });
const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });
const DIA_MES_E_ANO = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const MES = new Intl.DateTimeFormat('pt-BR', { month: 'short' });
const CURTA = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** O dia do calendário, para contar "ontem" pela data (e não por 24 horas). */
function numeroDoDia(d: Date): number {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
}

/** "8 de jan.", com o ano quando não é o de agora. */
function diaCurto(d: Date, agora: Date): string {
  const mes = MES.format(d).replace('.', '');
  const ano =
    d.getFullYear() === agora.getFullYear() || perto(d, agora) ? '' : ` de ${d.getFullYear()}`;
  return `${d.getDate()} de ${mes}.${ano}`;
}

/** Até uns dois meses de distância, o ano só confunde ("8 de jan." em dezembro). */
function perto(d: Date, agora: Date): boolean {
  return Math.abs(numeroDoDia(d) - numeroDoDia(agora)) <= DIAS_DO_COMBINADO + 5;
}

/** "sexta" (sem o "-feira"). */
export function diaDaSemana(d: Date): string {
  return SEMANA.format(d).replace('-feira', '');
}

/** "09:12". */
export function horaDe(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : HORA.format(d);
}

/** "às 09:12" e "à 01:10": só a uma da manhã é no singular. */
export function asHoras(iso: string): string {
  const hora = horaDe(iso);
  return `${crase(new Date(iso))} ${hora}`;
}

function crase(d: Date): string {
  return d.getHours() === 1 ? 'à' : 'às';
}

/** Quando, na linha da lista: "agora", "10:42", "ontem", "seg.", "14 de dez." ou "14/12/2025". */
export function quandoNaLista(iso: string, agora: number): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hoje = new Date(agora);
  if (agora - d.getTime() < 60_000) return 'agora';
  const dias = numeroDoDia(hoje) - numeroDoDia(d);
  if (dias <= 0) return HORA.format(d);
  if (dias === 1) return 'ontem';
  if (dias < 7) return `${diaDaSemana(d).slice(0, 3)}.`;
  return d.getFullYear() === hoje.getFullYear() ? diaCurto(d, hoje) : CURTA.format(d);
}

/** O separador de cada dia da conversa: "Hoje", "Ontem", "Sexta", "14 de dezembro". */
export function diaDaConversa(iso: string, agora: number): string {
  const d = new Date(iso);
  const hoje = new Date(agora);
  const dias = numeroDoDia(hoje) - numeroDoDia(d);
  if (dias <= 0) return 'Hoje';
  if (dias === 1) return 'Ontem';
  if (dias < 7) {
    const semana = diaDaSemana(d);
    return semana.charAt(0).toLocaleUpperCase('pt-BR') + semana.slice(1);
  }
  return d.getFullYear() === hoje.getFullYear() ? DIA_E_MES.format(d) : DIA_MES_E_ANO.format(d);
}

/** Se dois instantes caem no mesmo dia do aparelho. */
export function mesmoDia(a: string, b: string): boolean {
  return numeroDoDia(new Date(a)) === numeroDoDia(new Date(b));
}

/** "hoje às 09:12", "ontem às 18:04", "14 de dezembro às 09:12". */
export function quandoPorExtenso(iso: string, agora: number): string {
  const dia = diaDaConversa(iso, agora);
  const baixa = dia.charAt(0).toLocaleLowerCase('pt-BR') + dia.slice(1);
  return `${baixa} ${asHoras(iso)}`;
}

/** Até quando vai a pausa das mensagens: "até 30 de dezembro, às 14h" (o ano 9999 é "até a equipe liberar"). */
export function fimDaPausa(iso: string, agora: number): string {
  const d = new Date(iso);
  if (d.getFullYear() >= 9000) return 'até a equipe liberar';
  const dia = d.getFullYear() === new Date(agora).getFullYear() ? DIA_E_MES : DIA_MES_E_ANO;
  const minutos = d.getMinutes() ? String(d.getMinutes()).padStart(2, '0') : '';
  return `até ${dia.format(d)}, ${crase(d)} ${d.getHours()}h${minutos}`;
}

/** O dia do aparelho em AAAA-MM-DD, com um deslocamento em dias. */
export function diaLocal(agora: number, somar = 0): string {
  const d = new Date(agora);
  d.setDate(d.getDate() + somar);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** O "2027-01-08" ao meio-dia do aparelho (sem o susto do fuso). */
export function dataDoDia(dia: string): Date {
  const [ano, mes, d] = dia.split('-').map(Number);
  return new Date(ano, mes - 1, d, 12);
}

/** Quantos dias faltam (negativo: já passou). */
export function diasAte(dia: string, agora: number): number {
  return numeroDoDia(dataDoDia(dia)) - numeroDoDia(new Date(agora));
}

/**
 * O dia de um combinado: "hoje", "amanhã", "ontem" ou "sexta, 8 de jan.". Quando a frase segue com dois-pontos, o mês vai por
 * extenso ("sexta, 8 de janeiro: ...", e não "8 de jan.: ...").
 */
export function diaDoCombinado(dia: string, agora: number, porExtenso = false): string {
  const falta = diasAte(dia, agora);
  if (falta === 0) return 'hoje';
  if (falta === 1) return 'amanhã';
  if (falta === -1) return 'ontem';
  const d = dataDoDia(dia);
  return `${diaDaSemana(d)}, ${porExtenso ? DIA_E_MES.format(d) : diaCurto(d, new Date(agora))}`;
}

/** "18 de dezembro". */
export const diaInteiro = (dia: string) => DIA_E_MES.format(dataDoDia(dia));

/** Frases numa linha só, com um ponto entre elas (e nunca dois): "Vou testar amanhã. Deu certo". */
export const emFrases = (...partes: (string | null | undefined)[]) =>
  partes
    .filter((p): p is string => !!p?.trim())
    .reduce((tudo, p) => (tudo ? `${tudo}${/[.?!…]$/.test(tudo) ? '' : '.'} ${p}` : p), '');

/** O dia que a pessoa escolheu no calendário: "Hoje" ou "8 de jan.". */
export function diaEscolhido(dia: string, agora: number): string {
  return diasAte(dia, agora) === 0 ? 'Hoje' : diaCurto(dataDoDia(dia), new Date(agora));
}

/** "até hoje", "até amanhã", "até sexta", "até 8 de jan." (e "era para ontem", se o dia passou). */
export function ateQuando(dia: string, agora: number): string {
  const falta = diasAte(dia, agora);
  const d = dataDoDia(dia);
  if (falta < 0)
    return falta === -1 ? 'era para ontem' : `era para ${diaCurto(d, new Date(agora))}`;
  if (falta === 0) return 'para hoje';
  if (falta === 1) return 'até amanhã';
  return falta < 7 ? `até ${diaDaSemana(d)}` : `até ${diaCurto(d, new Date(agora))}`;
}

/** Se o combinado chegou ao dia e merece o cartão "É hoje" no alto da lista. */
export function pedeOCartaoHoje(c: Combinado, agora: number): boolean {
  if (c.situacao !== 'aberto') return false;
  const falta = diasAte(c.dia, agora);
  return c.meu ? falta <= 0 && falta >= -DIAS_DO_CARTAO_HOJE : falta === 0;
}

/** "na sexta", "no sábado", "amanhã", "hoje", "em 8 de janeiro": para "o portal pergunta a você como foi". */
export function noDia(dia: string, agora: number): string {
  const falta = diasAte(dia, agora);
  if (falta === 0) return 'hoje';
  if (falta === 1) return 'amanhã';
  const d = dataDoDia(dia);
  if (falta > 1 && falta < 7)
    return `${d.getDay() === 0 || d.getDay() === 6 ? 'no' : 'na'} ${diaDaSemana(d)}`;
  return `em ${DIA_E_MES.format(d)}`;
}

/** "18 de dez.": o dia em que algo aconteceu. */
export function diaDe(iso: string, agora: number): string {
  return diaCurto(new Date(iso), new Date(agora));
}

/** O dia de um instante que já passou: "hoje", "ontem" ou "18 de dez.". */
export function quandoFoi(iso: string, agora: number): string {
  const d = new Date(iso);
  const falta = diasAte(`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, agora);
  if (falta === 0) return 'hoje';
  return falta === -1 ? 'ontem' : diaDe(iso, agora);
}

/** "Feito hoje", "Feito ontem" ou "Feito em 18 de dez.": o dia em que a pessoa contou. */
export function feitoQuando(respondidoEm: string | null, agora: number): string {
  if (!respondidoEm) return 'Feito';
  const dia = quandoFoi(respondidoEm, agora);
  return dia === 'hoje' || dia === 'ontem' ? `Feito ${dia}` : `Feito em ${dia}`;
}

/** "4:12" ou "1:04:12". */
export function tempoDoVideo(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const horas = Math.floor(s / 3600);
  const minutos = Math.floor((s % 3600) / 60);
  const resto = String(s % 60).padStart(2, '0');
  return horas ? `${horas}:${String(minutos).padStart(2, '0')}:${resto}` : `${minutos}:${resto}`;
}

/** "4:12", "4 12", "412" (4:12) ou só "4" (4 minutos) em segundos (nulo: não é um tempo). */
export function lerTempo(texto: string): number | null {
  const limpo = texto.trim().replace(/^(\d{1,2})(\d{2})$/, '$1:$2');
  if (/^\d{1,2}$/.test(limpo)) return Number(limpo) * 60;
  const partes = limpo.split(/[:.\s]+/);
  if (partes.length > 3 || partes.some((p) => !/^\d{1,2}$/.test(p))) return null;
  const numeros = partes.map(Number);
  if (numeros.slice(1).some((n) => n > 59)) return null;
  return numeros.reduce((soma, n) => soma * 60 + n, 0);
}

// ——— O texto ———

export { pedacosDoTexto, type PedacoDoTexto } from '../../compartilhado/links-no-texto';

const SO_CARINHAS = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s)+$/u;

/** A mensagem é só de uma a três carinhas: aparece grande, sem a bolha apertada. */
export function soCarinhas(texto: string): boolean {
  const limpo = texto.trim();
  if (!limpo || limpo.length > 24 || !SO_CARINHAS.test(limpo)) return false;
  const partes = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }).segment(
    limpo.replace(/\s+/g, ''),
  );
  return [...partes].length <= 3;
}

/** Um uuid para a mensagem que sai daqui (mandar de novo com a mesma chave não repete a mensagem). */
export function chaveNova(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((n) => n.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** O fuso do aparelho ("America/Sao_Paulo"): o dia de um combinado é o de quem combinou. */
export const fusoDoAparelho = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

// ——— Os nomes ———

/**
 * O nome embaixo de cada rosto: o primeiro. Com dois iguais, também a inicial do último ("Carlos M.", com o espaço que não
 * quebra a linha); se ela empata, o último inteiro ("Carlos Mota"), que ali ocupa duas linhas.
 */
export function nomesCurtos(itens: readonly Pick<Item, 'codigo' | 'nome'>[]): Map<string, string> {
  const nomes = itens.map((i) => {
    const partes = i.nome.trim().split(/\s+/);
    const primeiro = primeiroNome(i.nome);
    const ultimo = partes.length > 1 ? partes[partes.length - 1] : null;
    if (!ultimo) return [primeiro];
    return [primeiro, `${primeiro}\u00a0${ultimo[0]}.`, `${primeiro} ${ultimo}`];
  });
  const soUm = (nome: string, jeito: number) =>
    nomes.filter((n) => (n[jeito] ?? n[0]) === nome).length === 1;
  return new Map(
    itens.map((i, n) => [i.codigo, nomes[n].find(soUm) ?? nomes[n][nomes[n].length - 1]]),
  );
}

/** "Thiago", "Thiago e Vanessa" ou "Thiago, Vanessa e mais 3". */
export function juntarNomes(nomes: readonly string[]): string {
  if (nomes.length <= 2) return nomes.join(' e ');
  return `${nomes[0]}, ${nomes[1]} e mais ${numero(nomes.length - 2)}`;
}

/** O ponto do fim da frase, menos depois de "Carlos M.". */
export const comPonto = (frase: string): string => (frase.endsWith('.') ? frase : `${frase}.`);

// ——— O trecho e o combinado ———

/** A linha de baixo de uma aula: "Conversas difíceis · aula 3". */
export function deOndeEATrecho(
  t: Trecho,
  qual = t.numero ? `aula\u00a0${t.numero}` : null,
): string {
  if (!t.aula) return 'Conteúdo';
  return [nomeEmPartes(t.conteudoNome ?? '')[0], qual].filter(Boolean).join('\u00a0· ');
}

/** Onde a pessoa está na subida, do dia em que combinou (0) ao dia marcado (1). */
export function posicaoDoCombinado(c: Combinado, agora: number): number {
  if (c.situacao === 'feito') return 1;
  const inicio = numeroDoDia(new Date(c.criadoEm));
  const fim = numeroDoDia(dataDoDia(c.dia));
  const hoje = numeroDoDia(new Date(agora));
  const parte = fim > inicio ? (hoje - inicio) / (fim - inicio) : 1;
  // Aberto, nunca encosta nas pontas: um pouco da linha já subiu, e o ponto do dia marcado continua à vista.
  return Math.min(0.94, Math.max(0.14, parte));
}

/** De onde até onde da curva da carreira vai a subida de um combinado (antes do platô). */
const SOBE_DE = 0.02;
const SOBE_ATE = 0.62;

/** O caminho da subida entre dois pontos (0 a 1), numa caixa de largura × altura, e o ponto do fim. */
export function subida(
  de: number,
  ate: number,
  largura: number,
  altura: number,
  folga = 8,
): { caminho: string; x: number; y: number } {
  const base = alturaNaCurva(SOBE_DE);
  const topo = alturaNaCurva(SOBE_ATE);
  const ponto = (u: number) => ({
    x: folga + u * (largura - 2 * folga),
    y:
      altura -
      folga -
      ((alturaNaCurva(SOBE_DE + (SOBE_ATE - SOBE_DE) * u) - base) / (topo - base)) *
        (altura - 2 * folga),
  });
  const caminho = Array.from({ length: 49 }, (_, i) => {
    const p = ponto(de + ((ate - de) * i) / 48);
    return `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  }).join('');
  return { caminho, ...ponto(ate) };
}

/** "3 novas mensagens", "1 nova mensagem". */
export const novasMensagens = (n: number): string =>
  n === 1 ? '1 nova mensagem' : `${n > 99 ? 'Mais de 99' : n} novas mensagens`;
