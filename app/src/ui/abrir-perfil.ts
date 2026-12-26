import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';

import type { CatalogoDaApi, Membro } from '@/api/tipos';
import { rotaDoPerfil } from '@/dominio/mentores';

/**
 * Abre alguém da comunidade: o líder no perfil dele, o mentor na página dele (já na parte da comunidade). Lê os
 * mentores do que já está em cache, sem uma consulta por nome na tela; se o catálogo ainda não chegou, o perfil comum
 * leva até lá.
 */
export function useAbrirPerfil(): (m: Pick<Membro, 'codigo' | 'mentor'>) => void {
  const consultas = useQueryClient();
  return (m) => router.push(rotaDoPerfil(m, consultas.getQueryData<CatalogoDaApi>(['catalogo'])?.mentores));
}
