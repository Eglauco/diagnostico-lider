import type { Estado, Inicio, Mensagem } from './tipos-do-suporte';

/* As contas da tela do Suporte. As mesmas do app (app/src/dominio/suporte.ts) e do servidor (RegrasDoSuporte.java). */

export const LIMITE_DO_TEXTO = 4_000;
export const LIMITE_DO_COMENTARIO = 1_000;
/** Até aqui a nota é baixa: a tela oferece continuar a conversa. */
export const NOTA_BAIXA = 6;
/** Mensagens seguidas da mesma pessoa dentro deste tempo ficam juntas (ms). */
export const JUNTAS_ATE = 5 * 60_000;
export const DIGITANDO_NA_TELA = 6_000;
export const DIGITANDO_A_CADA = 3_000;
/** Quantas pessoas a curva da fila mostra na frente: acima disto, o número diz o resto. */
export const NA_CURVA = 5;

/** O dia em que ela acaba, "até 31 de dezembro": quanto falta para poder continuar a mesma conversa. */
const DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' });
export const ateODia = (iso: string): string => `até ${DIA.format(new Date(iso))}`;

/** A pessoa pode escrever: o atendimento está aberto. */
export const aberto = (e: Estado | null | undefined): boolean => !!e && e.situacao !== 'encerrado';

/** Os avisos do sistema que contam uma novidade para quem está em outro lugar (os mesmos do app). */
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

/** A pessoa não ficou bem atendida: a nota foi baixa ou o problema continua, no todo ou em parte. */
export const faltou = (nota: number | null, resolveu: string | null): boolean =>
  (nota ?? 10) <= NOTA_BAIXA || resolveu === 'nao' || resolveu === 'em-parte';

/** A pergunta que combina com a nota. */
export function perguntaDaNota(nota: number): string {
  if (nota <= NOTA_BAIXA) return 'O que mais pesou na sua nota?';
  return nota <= 8 ? 'O que faltou para a nota ser maior?' : 'O que mais ajudou você?';
}

/** "Chrome no Windows", "Safari no iPhone": o que ajuda a equipe a entender o problema, e nada além disso. */
export function aparelho(n: Navigator): string {
  const ua = n.userAgent;
  const nome = NAVEGADORES.find(([como]) => como.test(ua))?.[1] ?? 'Navegador';
  // O iPad se apresenta como um Mac, mas com toque.
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && n.maxTouchPoints > 1);
  const onde = iPad ? 'no iPad' : (SISTEMAS.find(([como]) => como.test(ua))?.[1] ?? '');
  return `${nome} ${onde}`.trim();
}
const NAVEGADORES: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|OPT\/|Opera/, 'Opera'],
  [/SamsungBrowser/, 'Samsung Internet'],
  [/Firefox|FxiOS/, 'Firefox'],
  [/Chrome|CriOS/, 'Chrome'],
  [/Safari/, 'Safari'],
];
const SISTEMAS: [RegExp, string][] = [
  [/iPhone/, 'no iPhone'],
  [/Android/, 'no Android'],
  [/Windows/, 'no Windows'],
  [/Mac OS X/, 'no Mac'],
  [/CrOS/, 'no Chromebook'],
  [/Linux/, 'no Linux'],
];

// ——— As horas que o servidor escreve ———

/** O relógio daqui marca outra hora que o de Brasília. Conferido de novo quando ele muda: quem viaja troca de fuso com a tela aberta. */
let conferido: { daqui: number; fora: boolean } | null = null;
function foraDeBrasilia(): boolean {
  const agora = new Date();
  const daqui = agora.getTimezoneOffset();
  if (conferido?.daqui !== daqui) {
    const dita = (timeZone?: string) =>
      new Intl.DateTimeFormat('pt-BR', {
        timeZone,
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      }).format(agora);
    conferido = { daqui, fora: dita('America/Sao_Paulo') !== dita() };
  }
  return conferido.fora;
}

/** "Hoje, até as 18h (horário de Brasília)." */
const comOFuso = (frase: string): string =>
  frase.replace(/\d+h\d*|meia-noite/, '$& (horário de Brasília)');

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
  foraDeBrasilia()
    ? { ...i, funcionamento: { ...i.funcionamento, frase: comOFuso(i.funcionamento.frase) } }
    : i;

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
