/** As datas do sino, sempre pelo horário de Brasília (o mesmo do servidor e do e-mail). */
const FUSO = 'America/Sao_Paulo';
const DIA = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: 'numeric', month: 'long' });
const COMPLETA = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'long', timeStyle: 'short' });
const DIA_EM_MS = 86_400_000;

/** "2026-12-09" em Brasília. */
function diaDe(ms: number): string {
  return DIA.format(ms);
}

/** Quantos dias do calendário de um dia ao outro (AAAA-MM-DD). */
function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / DIA_EM_MS);
}

/** "agora", "há 5 min", "há 2 h", "ontem", "há 3 dias", "há 2 semanas", "em 3 de novembro". */
export function haQuanto(iso: string, agora: number): string {
  const ms = Date.parse(iso);
  const segundos = Math.max(0, (agora - ms) / 1000);
  if (segundos < 60) return 'agora';
  if (segundos < 3600) return `há ${Math.floor(segundos / 60)} min`;
  const dias = diasEntre(diaDe(ms), diaDe(agora));
  if (dias <= 0) return `há ${Math.floor(segundos / 3600)} h`;
  if (dias === 1) return 'ontem';
  if (dias < 7) return `há ${dias} dias`;
  if (dias < 14) return 'há 1 semana';
  if (dias < 31) return `há ${Math.floor(dias / 7)} semanas`;
  return `em ${DIA_E_MES.format(ms)}`;
}

/** "9 de dezembro de 2026 às 07:00" (o título do horário, para quem quer o exato). */
export function dataCompleta(iso: string): string {
  return COMPLETA.format(Date.parse(iso));
}

export type Grupo = 'Hoje' | 'Ontem' | 'Esta semana' | 'Antes';

/** O grupo do aviso na página: hoje, ontem, nesta semana (de segunda a domingo) ou antes. */
export function grupoDe(iso: string, agora: number): Grupo {
  const hoje = diaDe(agora);
  const dias = diasEntre(diaDe(Date.parse(iso)), hoje);
  if (dias <= 0) return 'Hoje';
  if (dias === 1) return 'Ontem';
  const desdeSegunda = (new Date(`${hoje}T12:00:00Z`).getUTCDay() + 6) % 7;
  return dias <= desdeSegunda ? 'Esta semana' : 'Antes';
}
