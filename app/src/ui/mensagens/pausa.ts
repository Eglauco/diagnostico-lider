import { useEffect, useState } from 'react';

/** O valor depois de uma pausa: a busca só sai quando a pessoa para de digitar, e não a cada letra. */
export function usePausa<T>(valor: T, ms = 300): T {
  const [parado, setParado] = useState(valor);
  useEffect(() => {
    const relogio = setTimeout(() => setParado(valor), ms);
    return () => clearTimeout(relogio);
  }, [valor, ms]);
  return parado;
}
