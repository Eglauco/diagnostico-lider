import { router } from 'expo-router';

import { usePlano } from '@/api/planos';
import type { Titulo } from '@/dominio/catalogo';
import { conviteDo } from '@/dominio/planos';

import type { Botao } from '../base';
import { mostrarPlano } from './abrir';

type BotaoDeAssistir = Pick<Parameters<typeof Botao>[0], 'rotulo' | 'nome' | 'icone' | 'tipo' | 'aoTocar'>;

/**
 * O botão grande de um conteúdo fora da página dele (o destaque do Início, as Novidades). "Assistir" só quando toca: num conteúdo do plano
 * pago, ele é o dourado "Seja Premium", que leva à tela do plano (no app que não fala de planos, o caminho é a página do conteúdo).
 */
export function useBotaoDeAssistir(t: Titulo): BotaoDeAssistir {
  const plano = usePlano();
  if (t.bloqueado && plano)
    return {
      rotulo: conviteDo(plano),
      nome: `${conviteDo(plano)}. Abre ${t.nome} e todos os outros conteúdos`,
      icone: 'trancado',
      tipo: 'plano',
      aoTocar: () => mostrarPlano(t),
    };
  if (t.bloqueado)
    return {
      rotulo: 'Detalhes',
      nome: `Ver os detalhes de ${t.nome}`,
      icone: 'info',
      aoTocar: () => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } }),
    };
  return {
    rotulo: 'Assistir',
    icone: 'play',
    aoTocar: () => router.push({ pathname: '/assistir/[id]', params: { id: t.id } }),
  };
}
