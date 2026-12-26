import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Botao, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { cor } from '@/ui/tema';

/** Um endereço que o app não tem: o link de um aviso que mudou, ou de uma versão mais nova do que a instalada. */
export default function NaoEncontrada() {
  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="" />
      <Vazio
        icone="alerta"
        titulo="Não encontramos esta página"
        texto="O link pode ter mudado, ou o app precisa de uma atualização na loja do seu aparelho."
        acao={<Botao rotulo="Ir para o Início" tipo="destaque" aoTocar={() => router.replace('/')} />}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
});
