import { useCatalogo } from '@/api/consultas';
import { aulasDe, formatarMinutos, qualAula, umVideoSo } from '@/dominio/catalogo';
import { deOndeE, type Trecho } from '@/dominio/mensagens';

/**
 * De onde é a aula de um cartão, pelo catálogo do aparelho: "Conversas difíceis · módulo 2, aula 1" ou, no conteúdo de um
 * vídeo só (o nome já é o da aula), quanto ele dura. Sem o catálogo, o número corrido que o servidor manda.
 */
export function useDeOndeE(trecho: Trecho): string {
  const t = useCatalogo().titulo(trecho.conteudo);
  const aula = t && trecho.aula ? aulasDe(t).find((a) => a.id === trecho.aula) : undefined;
  if (!t || !aula) return deOndeE(trecho);
  if (umVideoSo(t)) return aula.minutos ? formatarMinutos(aula.minutos) : '';
  return deOndeE(trecho, qualAula(t, aula));
}
