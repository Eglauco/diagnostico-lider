/** "4:31" até a hora marcada (nula: já passou). A mesma no painel e no portal. */
export function contagem(ate: string, agora: number): string | null {
  const segundos = Math.ceil((Date.parse(ate) - agora) / 1000);
  if (segundos <= 0) return null;
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  const resto = String(segundos % 60).padStart(2, '0');
  return horas ? `${horas}:${String(minutos).padStart(2, '0')}:${resto}` : `${minutos}:${resto}`;
}
