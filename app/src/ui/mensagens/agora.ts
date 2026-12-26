import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** A hora de agora, que anda de minuto em minuto e quando o app volta: "agora", "Hoje" e "até amanhã" não envelhecem. */
export function useAgora(): number {
  const [agora, setAgora] = useState(Date.now);
  useEffect(() => {
    const andar = () => setAgora(Date.now());
    const relogio = setInterval(andar, 60_000);
    const volta = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') andar();
    });
    return () => {
      clearInterval(relogio);
      volta.remove();
    };
  }, []);
  return agora;
}
