import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { atendimento, doNumero, useSuporte } from '@/api/suporte';
import { Botao, Vazio } from '@/ui/base';
import { voltar } from '@/ui/cabecalho';
import { ConversaDoSuporte } from '@/ui/suporte/conversa';
import { cor } from '@/ui/tema';

/** Um atendimento pelo número: o de um aviso do celular, o da lista ou o que terminou e espera a avaliação. */
export default function UmAtendimento() {
  const { id: numero } = useLocalSearchParams<{ id: string }>();
  const id = /^\d+$/.test(numero ?? '') ? Number(numero) : 0;
  const a = useSuporte((s) => doNumero(s, id));
  const temNaTela = !!a;
  useEffect(() => {
    if (id && !temNaTela) atendimento(id);
  }, [id, temNaTela]);

  if (!id || a?.sumiu)
    return (
      <View style={estilos.sumiu}>
        <Vazio
          icone="suporte"
          titulo="Não encontramos este atendimento"
          texto="Ele pode ser de outra conta, ou o prazo de guarda acabou."
          acao={<Botao rotulo="Ir para o Suporte" aoTocar={() => router.dismissTo('/suporte')} />}
        />
      </View>
    );
  if (!a) return <View style={estilos.sumiu} />;
  return (
    <ConversaDoSuporte key={a.ref} a={a} aula={null} aoVoltar={voltar} aoNovo={() => router.dismissTo('/suporte')} />
  );
}

const estilos = StyleSheet.create({
  sumiu: { flex: 1, justifyContent: 'center', backgroundColor: cor.fundo },
});
