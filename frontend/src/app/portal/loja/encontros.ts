/*
 * Os encontros ao vivo da Loja: a data em palavras e quanto falta. O servidor decide as vagas e os prazos; aqui fica só
 * o que depende da hora de agora. Tudo no horário de Brasília, como o servidor escreve. A cópia do app é
 * app/src/dominio/encontros.ts.
 */
import { ItemDaLoja, Opcao } from './dados-da-loja';

const BRASILIA = 'America/Sao_Paulo';
const HORA = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: BRASILIA,
});
const DIA = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', timeZone: BRASILIA });
const MES = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: BRASILIA });
const MES_CURTO = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: BRASILIA });
const SEMANA = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: BRASILIA });
const SEMANA_CURTA = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: BRASILIA });
/** O dia em números, sempre "2027-01-14", para contar os dias do calendário. */
const DATA = new Intl.DateTimeFormat('sv-SE', { timeZone: BRASILIA });

const MINUTO = 60_000;
const UM_DIA = 86_400_000;

/** O item é um encontro ao vivo: você escolhe a data. */
export function ehEncontro(i: ItemDaLoja): boolean {
  return i.escolha === 'turma';
}

/** Os encontros com data vêm primeiro, do mais perto para o mais longe; as turmas cheias, depois deles. */
export function porData(a: ItemDaLoja, b: ItemDaLoja): number {
  const vez = (i: ItemDaLoja) => (i.minhaVaga || i.opcoes.length ? 0 : i.esgotadas.length ? 1 : 2);
  const dia = (i: ItemDaLoja) =>
    (i.minhaVaga ?? i.opcoes[0]?.inicio ?? i.esgotadas[0]?.inicio)?.getTime() ?? 0;
  return vez(a) - vez(b) || dia(a) - dia(b) || a.preco - b.preco;
}

function horaDe(d: Date): { h: number; texto: string } {
  const [h, m] = HORA.format(d).split(':');
  return { h: +h, texto: m === '00' ? `${+h}h` : `${+h}h${m}` };
}

/** "das 19h às 20h", "da 1h às 2h30", "das 23h à meia-noite". */
export function faixa(inicio: Date, fim: Date): string {
  const a = horaDe(inicio);
  const b = horaDe(fim);
  const de = a.texto === '0h' ? 'da meia-noite' : `${a.h === 1 ? 'da' : 'das'} ${a.texto}`;
  const ate = b.texto === '0h' ? 'à meia-noite' : `${b.h < 2 ? 'à' : 'às'} ${b.texto}`;
  return `${de} ${ate}`;
}

/** "quinta, 14 de janeiro" (e "sexta, 1º de janeiro"). */
export function diaPorExtenso(d: Date): string {
  const dia = DIA.format(d);
  return `${SEMANA.format(d).replace('-feira', '')}, ${dia === '1' ? '1º' : dia} de ${MES.format(d)}`;
}

/** O que a folha do calendário mostra: "jan", "14" e "qui". */
export function folhaDe(d: Date): { mes: string; dia: string; semana: string } {
  return {
    mes: MES_CURTO.format(d).replace('.', ''),
    dia: DIA.format(d),
    semana: SEMANA_CURTA.format(d).replace('.', ''),
  };
}

/** "45 minutos", "1 hora", "2 horas", "1 h 30 min". */
export function duracao(minutos: number): string {
  if (minutos < 60) return `${minutos} minutos`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (m) return `${h} h ${m} min`;
  return h === 1 ? '1 hora' : `${h} horas`;
}

/** Quantos dias do calendário faltam (0: é hoje). */
export function diasAte(d: Date, agora: number): number {
  return Math.round((Date.parse(DATA.format(d)) - Date.parse(DATA.format(agora))) / UM_DIA);
}

/** "Faltam 5 dias", "É amanhã", "É hoje", "Começa em 40 minutos", "Está acontecendo agora". */
export function quantoFalta(e: { inicio: Date; fim: Date }, agora: number): string {
  if (agora >= e.fim.getTime()) return 'Já terminou';
  const minutos = Math.ceil((e.inicio.getTime() - agora) / MINUTO);
  if (minutos <= 0) return 'Está acontecendo agora';
  if (minutos <= 60) return minutos === 1 ? 'Começa em 1 minuto' : `Começa em ${minutos} minutos`;
  const dias = diasAte(e.inicio, agora);
  if (dias === 0) return 'É hoje';
  return dias === 1 ? 'É amanhã' : `Faltam ${dias} dias`;
}

/** Para quem não está no horário de Brasília: "18h no seu relógio" (nulo: é a mesma hora). */
export function noSeuRelogio(d: Date): string | null {
  const [dia, resto] = [DATA.format(d), HORA.format(d)];
  const dois = (n: number) => String(n).padStart(2, '0');
  const daqui = `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
  if (daqui === dia && `${dois(d.getHours())}:${dois(d.getMinutes())}` === resto) return null;
  const hora = d.getMinutes() ? `${d.getHours()}h${dois(d.getMinutes())}` : `${d.getHours()}h`;
  if (daqui === dia) return `${hora} no seu relógio`;
  return `${hora} de ${d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')} no seu relógio`;
}

/** "Restam 3 vagas", "Resta 1 vaga" (nulo: há vagas de sobra ou não há limite). */
export function vagasQueRestam(o: Opcao | undefined): string | null {
  if (!o?.restam) return null;
  return o.restam === 1 ? 'Resta 1 vaga' : `Restam ${o.restam} vagas`;
}

/** A primeira letra maiúscula, para começar uma frase com o dia. */
export function maiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
