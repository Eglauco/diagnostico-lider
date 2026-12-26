import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSessao } from '@/api/sessao';
import { usaMensagens } from '@/dominio/mensagens';
import { Botao, BotaoDeIcone } from '@/ui/base';
import { voltar } from '@/ui/cabecalho';
import { Icone } from '@/ui/icones';
import { cor, esp, fonte } from '@/ui/tema';

/**
 * No lugar das mensagens, para a conta da equipe (que não as tem) ou enquanto elas estão fora do ar para todos: tentar de
 * novo não adianta, então o caminho é voltar. Se o app abriu sem internet e ainda não sabe quem está nele, dá para tentar.
 */
export function ForaDoAr() {
  const margens = useSafeAreaInsets();
  const { pessoa, atualizar } = useSessao();
  const [tentando, setTentando] = useState(false);
  const daEquipe = !!pessoa && !usaMensagens(pessoa);
  function tentar() {
    setTentando(true);
    void atualizar()
      .catch(() => undefined)
      .finally(() => setTentando(false));
  }
  if (!pessoa)
    return (
      <View style={[estilos.tela, { paddingTop: margens.top, paddingBottom: margens.bottom }]}>
        <View style={estilos.barra}>
          <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltar} />
        </View>
        <View style={estilos.miolo}>
          <Icone nome="conversa" tamanho={40} cor={cor.texto3} />
          <Text style={estilos.titulo} accessibilityRole="header">
            Não deu para abrir as mensagens agora
          </Text>
          <Text style={estilos.texto}>Confira a internet. Quando ela voltar, as suas conversas aparecem aqui.</Text>
          <Botao
            rotulo="Tentar de novo"
            tipo="primario"
            carregando={tentando}
            aoTocar={tentar}
            style={{ marginTop: esp.xs, paddingHorizontal: esp.lg }}
          />
        </View>
      </View>
    );
  return (
    <View style={[estilos.tela, { paddingTop: margens.top, paddingBottom: margens.bottom }]}>
      <View style={estilos.barra}>
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltar} />
      </View>
      <View style={estilos.miolo}>
        <Icone nome="conversa" tamanho={40} cor={cor.texto3} />
        <Text style={estilos.titulo} accessibilityRole="header">
          {daEquipe ? 'As mensagens são entre líderes e mentores' : 'As mensagens não estão no ar agora'}
        </Text>
        <Text style={estilos.texto}>
          {daEquipe
            ? 'A equipe fala com os líderes pelo Suporte e pela comunidade.'
            : 'O que você já conversou está guardado e volta junto com elas.'}
        </Text>
        <Botao
          rotulo="Voltar ao início"
          tipo="primario"
          aoTocar={() => router.dismissTo('/')}
          style={{ marginTop: esp.xs, paddingHorizontal: esp.lg }}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { minHeight: 56, justifyContent: 'center', alignItems: 'flex-start', paddingHorizontal: esp.xxs },
  miolo: {
    flex: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
    paddingBottom: 96,
  },
  titulo: {
    marginTop: esp.xxs,
    textAlign: 'center',
    fontFamily: fonte.titulo,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.2,
    color: cor.texto,
  },
  texto: { textAlign: 'center', fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
});
