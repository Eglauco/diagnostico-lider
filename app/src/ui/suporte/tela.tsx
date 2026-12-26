import { useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { useCatalogo } from '@/api/consultas';
import { atualDe, lerInicio, useSuporte } from '@/api/suporte';
import { aulaDoPedido, daParaEscrever } from '@/dominio/suporte';
import { voltar } from '@/ui/cabecalho';

import { ConversaDoSuporte } from './conversa';
import { InicioDoSuporte } from './inicio';

/**
 * A tela do Suporte: o atendimento aberto, se houver, ou o começo de um. Quem termina um atendimento aqui continua nele, para
 * avaliar; voltando depois, encontra o começo.
 */
export function TelaDoSuporte() {
  const veio = useLocalSearchParams<{ sobre?: string; conteudo?: string; aula?: string; em?: string }>();
  const { titulos } = useCatalogo();
  const focada = useIsFocused();
  const atual = useSuporte(atualDe);
  const aberto = atual && daParaEscrever(atual) ? atual.ref : null;
  const [ref, setRef] = useState<string | null>(null);
  /** A aula vai uma vez: no pedido que começa ou no campo do que já está aberto. */
  const [levar, setLevar] = useState(true);
  const [focadaAntes, setFocadaAntes] = useState(focada);
  const pediuNovo = useSuporte((s) => s.pediuNovo);
  const [pedidoVisto, setPedidoVisto] = useState(pediuNovo);

  if (aberto && aberto !== ref) setRef(aberto);
  const a = useSuporte((s) => (ref ? (s.atendimentos[ref] ?? null) : null));
  // O que saiu do aparelho (a única mensagem foi apagada antes de ir): volta ao começo.
  if (ref && !a && !aberto) setRef(null);
  if (focada !== focadaAntes) {
    setFocadaAntes(focada);
    if (focada && a && !daParaEscrever(a) && !aberto) setRef(null);
  }
  // "Novo atendimento", na lista ao lado: o que terminou sai da tela, sem a aula que já foi com ele.
  if (pediuNovo !== pedidoVisto) {
    setPedidoVisto(pediuNovo);
    setLevar(false);
    setRef(null);
  }

  useFocusEffect(
    useCallback(() => {
      void lerInicio();
    }, []),
  );

  const aula = levar ? aulaDoPedido(veio, titulos) : null;
  if (a)
    return (
      <ConversaDoSuporte
        key={a.ref}
        a={a}
        aula={aula}
        aoVoltar={voltar}
        aoNovo={() => {
          setLevar(false);
          setRef(null);
        }}
      />
    );
  return (
    <InicioDoSuporte
      aula={aula}
      sobre={levar ? veio.sobre : undefined}
      aoVoltar={voltar}
      aoMandar={() => setLevar(false)}
    />
  );
}
