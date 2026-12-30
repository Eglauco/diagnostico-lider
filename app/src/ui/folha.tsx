import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ModalProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BotaoDeIcone, tocar, Toque } from './base';
import { Icone, type NomeDoIcone } from './icones';
import { ALVO, cor, esp, fonte, noPeDaTela, raio } from './tema';

/** No tablet, a folha não vai de uma margem à outra: fica no meio, com esta largura. */
export const LARGURA_DA_FOLHA = 640;

export interface ItemDaFolha {
  chave: string;
  rotulo: string;
  /** Sem ícone (as opções de ordem que não estão escolhidas), o lugar dele fica vazio. */
  icone?: NomeDoIcone;
  aoTocar: () => void;
  /** Uma palavra ao lado do rótulo (o plano da pessoa, em "Meu plano"). */
  detalhe?: string;
  perigo?: boolean;
  /** O que já está escolhido (a avaliação dada): ícone preenchido e na cor do destaque. */
  ativo?: boolean;
}

/**
 * A ação espera a janela sair. No iOS, uma janela não abre enquanto a outra ainda fecha. No Android, a janela fica com o teclado
 * até sair: aberto antes disso, ele cobriria a tela de trás sem que ela soubesse.
 */
const ATE_SAIR = Platform.select({ ios: 400, android: 120, default: 0 });

export function depoisDeFechar(acao: () => void) {
  if (ATE_SAIR) setTimeout(acao, ATE_SAIR);
  else acao();
}

/**
 * No iPhone, uma janela que não diz as posições só aceita ficar em pé. Aberta por cima do player, que trava a tela deitada,
 * não sobra posição em comum e o iOS derruba o app. Toda janela (Modal) leva isto; quem decide o giro continua sendo a trava
 * (giro.ts).
 */
export const POSICOES: ModalProps['supportedOrientations'] = ['portrait', 'landscape'];

/**
 * A folha que sobe de baixo (o menu da Minha jornada, os três pontos de um cartaz), como nos apps de vídeo: um véu
 * escuro que fecha ao tocar, o nome com o X do lado e as opções com ícone, cada uma com 56 de altura.
 */
export function Folha({
  aberta,
  titulo,
  noTitulo,
  itens,
  daParaFechar = true,
  aoFechar,
  children,
}: {
  aberta: boolean;
  titulo?: string;
  /** No lugar do título, quando não é um texto (a etiqueta da conta, no menu da Minha jornada). */
  noTitulo?: ReactNode;
  itens?: ItemDaFolha[];
  /** Falso só quando a resposta vem de um botão de dentro (o convite dos avisos, no iPhone): sem X, e o véu não fecha. */
  daParaFechar?: boolean;
  aoFechar: () => void;
  children?: ReactNode;
}) {
  const margens = useSafeAreaInsets();
  const pe = noPeDaTela(margens.bottom, esp.md);
  return (
    <Modal
      visible={aberta}
      transparent
      animationType="slide"
      onRequestClose={daParaFechar ? aoFechar : undefined}
      statusBarTranslucent
      supportedOrientations={POSICOES}
    >
      <KeyboardAvoidingView
        style={estilos.tela}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
        // O teclado cobre a barra do aparelho: o espaço dela não fica sobrando entre a folha e ele.
        keyboardVerticalOffset={esp.md - pe}
      >
        {daParaFechar ? (
          <Pressable style={estilos.veu} onPress={aoFechar} accessibilityLabel="Fechar" accessibilityRole="button" />
        ) : (
          <View style={estilos.veu} />
        )}
        <View style={[estilos.folha, { paddingBottom: pe }]} accessibilityViewIsModal>
          <View style={estilos.cabeca}>
            {noTitulo ? (
              <View style={{ flex: 1 }}>{noTitulo}</View>
            ) : (
              <Text style={estilos.titulo} accessibilityRole="header" numberOfLines={2}>
                {titulo ?? ''}
              </Text>
            )}
            {daParaFechar ? (
              <BotaoDeIcone icone="fechar" rotulo="Fechar" aoTocar={aoFechar} tamanho={20} fundo={cor.camada3} />
            ) : null}
          </View>
          {itens ? (
            // Com o celular deitado ou o texto grande, as opções rolam dentro da folha.
            <ScrollView style={estilos.itens} bounces={false}>
              {itens.map((item) => (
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
                  {item.detalhe ? (
                    <View style={estilos.detalhe}>
                      <Text style={estilos.textoDoDetalhe}>{item.detalhe}</Text>
                    </View>
                  ) : null}
                </Toque>
              ))}
            </ScrollView>
          ) : null}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Uma opção com o que ela faz escrito embaixo: o ícone num quadrado, o nome e a explicação. */
export function OpcaoDaFolha({
  icone,
  nome,
  explica,
  aoTocar,
}: {
  icone: NomeDoIcone;
  nome: string;
  explica: string;
  aoTocar: () => void;
}) {
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={`${nome}. ${explica}`}
      onPress={aoTocar}
      style={estilos.opcao}
    >
      <View style={estilos.quadrado}>
        <Icone nome={icone} tamanho={23} cor={cor.destaque} cheio={icone === 'play'} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={estilos.nomeDaOpcao}>{nome}</Text>
        <Text style={estilos.explica}>{explica}</Text>
      </View>
    </Toque>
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
    maxWidth: LARGURA_DA_FOLHA,
    maxHeight: '92%',
    alignSelf: 'center',
  },
  itens: { flexGrow: 0, flexShrink: 1 },
  cabeca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    // Com ou sem o X, a mesma altura.
    minHeight: ALVO + esp.xxs,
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
  rotulo: { flexShrink: 1, fontFamily: fonte.textoMedio, fontSize: 16, lineHeight: 21, color: cor.texto },
  detalhe: {
    marginLeft: -8,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: cor.camada3,
  },
  textoDoDetalhe: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 17, color: cor.texto2 },
  opcao: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 68, paddingHorizontal: 14 },
  quadrado: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada3,
  },
  nomeDaOpcao: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 21, color: cor.texto },
  explica: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 19, color: cor.texto2 },
});
