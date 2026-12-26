/** As horas dos campos de hora ("09:30") e as do servidor (minutos desde a meia-noite). A meia-noite do fim do dia é 1440. */

/** Um período como está nos campos: "09:00" e "18:00", ou vazio. */
export interface PeriodoNaTela {
  abre: string;
  fecha: string;
}

export function deMinutos(minutos: number | null): string {
  if (minutos === null) return '';
  const m = minutos % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Nulo: o campo está vazio. fim: é a hora de fechar, em que "00:00" quer dizer a meia-noite do fim do dia. */
export function emMinutos(hora: string, fim = false): number | null {
  const partes = /^(\d{2}):(\d{2})/.exec(hora);
  if (!partes) return null;
  const minutos = Number(partes[1]) * 60 + Number(partes[2]);
  return fim && minutos === 0 ? 1440 : minutos;
}

/** "Das 9h às 18h", "Da meia-noite às 6h": a hora fica presa à palavra de antes, como nas frases do servidor. */
export function dasAs(abre: number, fecha: number): string {
  const de = abre % 1440 < 120 ? 'Da' : 'Das';
  const a = fecha % 1440 < 120 ? 'à' : 'às';
  return `${de}\u00a0${horaCurta(abre)} ${a}\u00a0${horaCurta(fecha)}`;
}

/** "da 1h às 2h", "da meia-noite à 1h": uma hora do dia no meio de uma frase. */
export function naHora(hora: number): string {
  return dasAs(hora * 60, (hora + 1) * 60).toLowerCase();
}

/** "9h", "9h30": como o servidor escreve. */
function horaCurta(minutos: number): string {
  const m = minutos % 1440;
  const resto = m % 60;
  if (m === 0) return 'meia-noite';
  return `${Math.floor(m / 60)}h${resto ? String(resto).padStart(2, '0') : ''}`;
}
