import { Horario } from '../portal-estado';
import { dataDiasAtras, diaDaSemana, DIAS } from './contas-da-jornada';

/**
 * O horário de estudo na agenda da pessoa: um evento que se repete toda semana nos dias escolhidos,
 * com aviso 10 minutos antes. O arquivo .ics abre na agenda do iPhone, do Outlook e das outras; o
 * Google Agenda abre pelo link dele. Nada vai para o servidor: o arquivo nasce no navegador.
 */

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const TITULO = 'Estudar no Portal do Líder';
const DIAS_NO_PLURAL = [
  'segundas',
  'terças',
  'quartas',
  'quintas',
  'sextas',
  'sábados',
  'domingos',
];

/** "terças e quintas", "de segunda a sexta", "todos os dias". */
export function textoDosDias(dias: number[]): string {
  const d = [...new Set(dias)].sort((a, b) => a - b);
  if (d.length === 7) return 'todos os dias';
  if (d.join() === '0,1,2,3,4') return 'de segunda a sexta';
  const nomes = d.map((i) => DIAS_NO_PLURAL[i]);
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : (nomes[0] ?? '');
}

/** "9h", "7h30". */
export const textoDaHora = (hora: string) => {
  const [h, m] = hora.split(':').map(Number);
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
};

/** "Terças e quintas, às 9h, por 30 min." */
export function textoDoHorario(h: Horario): string {
  const dias = textoDosDias(h.dias);
  return `${dias.charAt(0).toLocaleUpperCase('pt-BR')}${dias.slice(1)}, às ${textoDaHora(h.hora)}, por ${h.minutos} min.`;
}

/** O primeiro dia (AAAA-MM-DD) dos escolhidos a partir de hoje; hoje só se o horário ainda não passou. */
export function primeiroDia(h: Horario, hoje: string, agora: string): string {
  const w = diaDaSemana(0, hoje);
  for (let i = 0; i < 8; i++) {
    const dia = (w + i) % 7;
    if (h.dias.includes(dia) && (i > 0 || h.hora > agora)) return dataDiasAtras(hoje, -i);
  }
  return hoje;
}

const compacta = (data: string, hora: string) =>
  `${data.replaceAll('-', '')}T${hora.replace(':', '')}00`;

function fim(data: string, hora: string, minutos: number): { data: string; hora: string } {
  const [h, m] = hora.split(':').map(Number);
  const total = h * 60 + m + minutos;
  const diaSeguinte = total >= 24 * 60;
  const resto = total % (24 * 60);
  return {
    data: diaSeguinte ? dataDiasAtras(data, -1) : data,
    hora: `${String(Math.floor(resto / 60)).padStart(2, '0')}:${String(resto % 60).padStart(2, '0')}`,
  };
}

const regra = (h: Horario) =>
  `FREQ=WEEKLY;BYDAY=${[...new Set(h.dias)]
    .sort((a, b) => a - b)
    .map((d) => BYDAY[d])
    .join(',')}`;

/** Texto de .ics: barra invertida, ponto e vírgula, vírgula e quebra de linha escapados. */
const escapar = (texto: string) => texto.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

/** Linhas de no máximo 75 bytes, como pede o formato (a continuação começa com espaço). */
function dobrar(linha: string): string {
  const partes: string[] = [];
  let atual = '';
  let bytes = 0;
  for (const c of linha) {
    const tamanho = new TextEncoder().encode(c).length;
    if (bytes + tamanho > (partes.length ? 74 : 75)) {
      partes.push(atual);
      atual = '';
      bytes = 0;
    }
    atual += c;
    bytes += tamanho;
  }
  partes.push(atual);
  return partes.join('\r\n ');
}

/** O arquivo .ics do horário: um evento semanal, no fuso de Brasília, com aviso 10 minutos antes. */
export function arquivoDaAgenda(
  h: Horario,
  hoje: string,
  agora: string,
  carimbo: Date,
  endereco: string,
  uid: string,
): string {
  const dia = primeiroDia(h, hoje, agora);
  const ate = fim(dia, h.hora, h.minutos);
  const stamp = carimbo
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Portal do Lider//Minha jornada//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE',
    'TZID:America/Sao_Paulo',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:-0300',
    'TZOFFSETTO:-0300',
    'TZNAME:-03',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=America/Sao_Paulo:${compacta(dia, h.hora)}`,
    `DTEND;TZID=America/Sao_Paulo:${compacta(ate.data, ate.hora)}`,
    `RRULE:${regra(h)}`,
    `SUMMARY:${escapar(TITULO)}`,
    `DESCRIPTION:${escapar(`Seu horário de desenvolvimento. Continue de onde parou: ${endereco}`)}`,
    `URL:${endereco}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT10M',
    `DESCRIPTION:${escapar('Seu horário de estudo começa em 10 minutos')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return linhas.map(dobrar).join('\r\n') + '\r\n';
}

/** O link do Google Agenda com o mesmo evento (o Google abre o formulário já preenchido). */
export function linkDoGoogle(h: Horario, hoje: string, agora: string, endereco: string): string {
  const dia = primeiroDia(h, hoje, agora);
  const ate = fim(dia, h.hora, h.minutos);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: TITULO,
    dates: `${compacta(dia, h.hora)}/${compacta(ate.data, ate.hora)}`,
    ctz: 'America/Sao_Paulo',
    recur: `RRULE:${regra(h)}`,
    details: `Seu horário de desenvolvimento. Continue de onde parou: ${endereco}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Os nomes dos dias, para os rótulos das caixas ("Segunda"…). */
export const NOMES_DOS_DIAS = DIAS;
