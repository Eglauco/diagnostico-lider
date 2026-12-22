import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BotaoDeIcone, tocar, Toque } from './base';
import { Icone, type NomeDoIcone } from './icones';
import { cor, esp, fonte, raio } from './tema';

export interface ItemDaFolha {
  chave: string;
  rotulo: string;
  /** Sem ícone (as opções de ordem que não estão escolhidas), o lugar dele fica vazio. */
  icone?: NomeDoIcone;
  aoTocar: () => void;
  perigo?: boolean;
  /** O que já está escolhido (a avaliação dada): ícone preenchido e na cor do destaque. */
  ativo?: boolean;
}

/** O iOS não abre uma janela enquanto a outra ainda fecha: a ação que abre um diálogo espera a folha descer. */
const ESPERA_NO_IOS = 400;

function depoisDeFechar(acao: () => void) {
  if (Platform.OS === 'ios') setTimeout(acao, ESPERA_NO_IOS);
  else acao();
}

/**
 * A folha que sobe de baixo (o menu da Minha jornada, os três pontos de um cartaz), como nos apps de vídeo: um véu
 * escuro que fecha ao tocar, o nome com o X do lado e as opções com ícone, cada uma com 56 de altura.
 */
export function Folha({
  aberta,
  titulo,
  itens,
  aoFechar,
  children,
}: {
  aberta: boolean;
  titulo?: string;
  itens?: ItemDaFolha[];
  aoFechar: () => void;
  children?: ReactNode;
}) {
  const margens = useSafeAreaInsets();
  return (
    <Modal visible={aberta} transparent animationType="slide" onRequestClose={aoFechar} statusBarTranslucent>
      <KeyboardAvoidingView style={estilos.tela} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
        <Pressable style={estilos.veu} onPress={aoFechar} accessibilityLabel="Fechar" accessibilityRole="button" />
        <View style={[estilos.folha, { paddingBottom: Math.max(margens.bottom, esp.md) }]} accessibilityViewIsModal>
          <View style={estilos.cabeca}>
            <Text style={estilos.titulo} accessibilityRole="header" numberOfLines={2}>
              {titulo ?? ''}
            </Text>
            <BotaoDeIcone icone="fechar" rotulo="Fechar" aoTocar={aoFechar} tamanho={20} fundo={cor.camada3} />
          </View>
          {itens?.map((item) => (
            <Toque
              key={item.chave}
              accessibilityRole="button"
              onPress={() => {
                tocar();
                aoFechar();
                depoisDeFechar(item.aoTocar);
              }}
              style={estilos.item}
            >
              {item.icone ? (
                <Icone
                  nome={item.icone}
                  tamanho={24}
                  cor={item.perigo ? cor.erro : item.ativo ? cor.destaque : cor.texto}
                  cheio={item.ativo}
                />
              ) : (
                <View style={{ width: 24 }} />
              )}
              <Text style={[estilos.rotulo, item.perigo && { color: cor.erro }]}>{item.rotulo}</Text>
            </Toque>
          ))}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, justifyContent: 'flex-end' },
  veu: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.72)' },
  folha: {
    backgroundColor: cor.camada2,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    paddingTop: esp.sm,
    paddingHorizontal: esp.xs,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  cabeca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    paddingLeft: esp.md,
    paddingRight: esp.xxs,
    paddingBottom: esp.xxs,
  },
  titulo: { flex: 1, fontFamily: fonte.titulo, fontSize: 21, lineHeight: 26, color: cor.texto },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.md,
    minHeight: 56,
    paddingHorizontal: esp.md,
    borderRadius: raio.campo,
  },
  rotulo: { fontFamily: fonte.textoMedio, fontSize: 16, color: cor.texto },
});
