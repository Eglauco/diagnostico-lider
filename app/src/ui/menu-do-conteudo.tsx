import { router } from 'expo-router';
import { useState } from 'react';

import type { Titulo } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';

import { Folha, type ItemDaFolha } from './folha';

/**
 * Os três pontos de um cartaz do Continuar assistindo: as aulas e informações, a Minha lista, as três avaliações e,
 * por último, tirar da fileira (some no app e no site até a pessoa assistir de novo).
 */
export function MenuDoConteudo({
  titulo,
  noContinuar,
  aoFechar,
}: {
  titulo: Titulo | null;
  noContinuar?: boolean;
  aoFechar: () => void;
}) {
  // O último conteúdo continua escrito enquanto a folha desce.
  const [ultimo, setUltimo] = useState(titulo);
  if (titulo && titulo !== ultimo) setUltimo(titulo);
  const t = titulo ?? ultimo;
  const naLista = useEstado((e) => (t ? e.dados.lista.includes(t.id) : false));
  const avaliacao = useEstado((e) => (t ? e.dados.avaliacoes[t.id] : undefined));
  const alternarLista = useEstado((e) => e.alternarLista);
  const avaliar = useEstado((e) => e.avaliar);
  const tirarDoContinuar = useEstado((e) => e.tirarDoContinuar);

  const itens: ItemDaFolha[] = t
    ? [
        {
          chave: 'info',
          rotulo: 'Aulas e informações',
          icone: 'info',
          aoTocar: () => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } }),
        },
        {
          chave: 'lista',
          rotulo: naLista ? 'Tirar da Minha lista' : 'Pôr na Minha lista',
          icone: naLista ? 'check' : 'mais',
          aoTocar: () => alternarLista(t.id),
        },
        {
          chave: 'nao',
          rotulo: 'Não é para mim',
          icone: 'naoCurtir',
          ativo: avaliacao === 'nao',
          aoTocar: () => avaliar(t.id, 'nao'),
        },
        {
          chave: 'gostei',
          rotulo: 'Gostei',
          icone: 'curtir',
          ativo: avaliacao === 'gostei',
          aoTocar: () => avaliar(t.id, 'gostei'),
        },
        {
          chave: 'amei',
          rotulo: 'Amei',
          icone: 'coracao',
          ativo: avaliacao === 'amei',
          aoTocar: () => avaliar(t.id, 'amei'),
        },
        ...(noContinuar
          ? [
              {
                chave: 'tirar',
                rotulo: 'Remover da fileira',
                icone: 'fechar' as const,
                aoTocar: () => tirarDoContinuar(t.id),
              },
            ]
          : []),
      ]
    : [];
  return <Folha aberta={!!titulo} titulo={t?.nome} itens={itens} aoFechar={aoFechar} />;
}
