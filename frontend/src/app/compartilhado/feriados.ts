/**
 * Os feriados nacionais, mais a segunda e a terça de Carnaval, a Sexta-feira Santa e Corpus Christi
 * (em que quase ninguém trabalha). A conta é a de DiaDoResumo.java, no servidor, e a de
 * app/src/dominio/feriados.ts, no app: mude as três juntas.
 */
const FIXOS = new Set([
  '01-01',
  '04-21',
  '05-01',
  '09-07',
  '10-12',
  '11-02',
  '11-15',
  '11-20',
  '12-25',
]);
/** A quantos dias do domingo de Páscoa: a segunda e a terça de Carnaval, a Sexta-feira Santa e Corpus Christi. */
const DA_PASCOA = new Set([-48, -47, -2, 60]);
const DIA = 86_400_000;

/** O dia vem como "2027-01-08". */
export function feriado(dia: string): boolean {
  return (
    FIXOS.has(dia.slice(5)) ||
    DA_PASCOA.has((Date.parse(dia) - pascoa(Number(dia.slice(0, 4)))) / DIA)
  );
}

/** Nem feriado, nem sábado, nem domingo. */
export function diaUtil(dia: string): boolean {
  const semana = new Date(Date.parse(dia)).getUTCDay();
  return semana !== 0 && semana !== 6 && !feriado(dia);
}

/** O domingo de Páscoa do calendário gregoriano (o algoritmo de Meeus, Jones e Butcher). */
function pascoa(ano: number): number {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(ano, Math.floor(n / 31) - 1, (n % 31) + 1);
}
