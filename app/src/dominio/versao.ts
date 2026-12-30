/** "1.10.0" é mais nova que "1.9.2": a conta é número por número, e não letra por letra. */
export function maisNova(a: string, b: string): boolean {
  const [x, y] = [a, b].map((v) => v.split('.').map((n) => Number.parseInt(n, 10) || 0));
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diferenca = (x[i] ?? 0) - (y[i] ?? 0);
    if (diferenca) return diferenca > 0;
  }
  return false;
}
