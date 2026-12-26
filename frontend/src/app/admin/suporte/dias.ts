/** Contas de calendário das telas do Suporte. Um dia é sempre "2026-12-24", sem hora nem fuso. */

const CURTO = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' });
const POR_EXTENSO = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const COM_O_ANO = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' });

const EM_BRASILIA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** O dia de uma hora, em Brasília: é o fuso do Suporte e o das contas do servidor. */
export function diaISO(quando: Date | number): string {
  const [dia, mes, ano] = EM_BRASILIA.format(quando).split('/');
  return `${ano}-${mes}-${dia}`;
}

/** Se o texto é mesmo um dia: o que vem do endereço pode ter sido cortado ou escrito à mão. */
export function ehDia(texto: string | null | undefined): texto is string {
  return !!texto && /^\d{4}-\d{2}-\d{2}$/.test(texto) && !Number.isNaN(Date.parse(texto));
}

export function maisDias(dia: string, quantos: number): string {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + quantos);
  return d.toISOString().slice(0, 10);
}

/** O primeiro dia do mês. */
export function comecoDoMes(dia: string): string {
  return `${dia.slice(0, 7)}-01`;
}

/** Quantos dias o período tem, contando os dois das pontas. */
export function quantosDias(de: string, ate: string): number {
  return Math.round((Date.parse(ate) - Date.parse(de)) / 86_400_000) + 1;
}

/** "24/12/2026". */
export function diaCurto(dia: string): string {
  return CURTO.format(new Date(`${dia}T00:00:00Z`));
}

/** "quinta-feira, 24 de dezembro"; de outro ano, "sexta-feira, 1 de janeiro de 2027". */
export function diaPorExtenso(dia: string): string {
  const deste = dia.startsWith(`${new Date().getFullYear()}-`);
  return (deste ? POR_EXTENSO : COM_O_ANO).format(new Date(`${dia}T00:00:00Z`));
}

/** 0 (segunda) a 6 (domingo), como na tabela da semana. */
export function daSemana(dia: string): number {
  return (new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7;
}

const MES = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });

/** "dezembro", de "2026-12" ou de um dia inteiro. */
export function nomeDoMes(dia: string): string {
  return MES.format(new Date(`${dia.slice(0, 7)}-01T00:00:00Z`));
}
