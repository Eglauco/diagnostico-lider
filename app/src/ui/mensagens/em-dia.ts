import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useAoVivo } from '@/api/ao-vivo';
import { buscarMudancas } from '@/api/mensagens';

const PERGUNTA_A_CADA = 4_000;
const PARADA_A_CADA = 45_000;

/**
 * Sem a linha aberta (o navegador, a rede ruim), a conversa na tela pergunta o que mudou de 4 em 4 segundos. Com ela, só a
 * conversa parada (não dá para escrever, ou a outra pessoa não está recebendo) pergunta, de tempos em tempos: a volta de
 * alguém não é avisada, porque o aviso contaria por que ela tinha saído.
 */
export function useEmDia(codigo: string, naFrente: boolean, parada = false): void {
  const consultas = useQueryClient();
  const aoVivo = useAoVivo((e) => e.ligado);
  const aCada = !aoVivo ? PERGUNTA_A_CADA : parada ? PARADA_A_CADA : 0;
  useEffect(() => {
    if (!naFrente || !aCada) return;
    const buscar = () => void buscarMudancas(consultas, codigo).catch(() => undefined);
    buscar();
    const relogio = setInterval(buscar, aCada);
    return () => clearInterval(relogio);
  }, [naFrente, aCada, consultas, codigo]);
}
