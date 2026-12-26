import { isRunningInExpoGo } from 'expo';
import { useEffect, useEffectEvent, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MAIS_REACOES, nomeDaReacao, REACOES, type MensagemNaTela } from '@/dominio/mensagens';
import { tocar, Toque } from '@/ui/base';
import { depoisDeFechar, POSICOES } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { cor, esp, fonte } from '@/ui/tema';

import { itensDaMensagem, type AcoesDaConversa, type Lugar, type Permissoes } from './acoes';
import { CorpoDaMensagem, type PropsDoCorpo } from './bolha';
import { tom } from './tons';

const LARGURA_DO_MENU = 252;
const ALTURA_DO_ITEM = 50;
const ALTURA_DAS_REACOES = 56;
const ALTURA_DAS_OUTRAS = 9 + Math.ceil(MAIS_REACOES.length / 6) * 48;
const LARGURA_DAS_REACOES = 332;
const VAO = 10;
const MENOR_COPIA = 64;
/** O tempo de o menu aparecer. */
const SURGIR = 170;
/** No Expo Go do Android, a conversa começa abaixo da barra de status, e o menu, no alto da janela. No app, os dois juntos. */
const DESCE = Platform.OS === 'android' && isRunningInExpoGo() ? (StatusBar.currentHeight ?? 0) : 0;

export interface MenuAberto {
  m: MensagemNaTela;
  lugar: Lugar;
}

type PropsDoMenu = {
  acoes: AcoesDaConversa;
  pode: Permissoes;
  /** O menu já aparece: a mensagem na conversa pode sumir, porque quem a mostra agora é ele. */
  aoErguer: () => void;
  aoFechar: () => void;
  aoReagir: (m: MensagemNaTela, reacao: string) => void;
} & Pick<PropsDoCorpo, 'nome' | 'pessoa' | 'agora' | 'maxima' | 'larga'>;

/**
 * O menu de uma mensagem, como nos apps de conversa: o resto escurece, ela continua no lugar, as reações em cima e o que
 * fazer embaixo. Se não couber, tudo sobe um pouco.
 */
export function MenuDaMensagem({ aberto, ...props }: PropsDoMenu & { aberto: MenuAberto | null }) {
  return (
    <Modal
      visible={!!aberto}
      transparent
      animationType="fade"
      onRequestClose={props.aoFechar}
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={POSICOES}
    >
      {aberto ? <Menu {...props} aberto={aberto} /> : null}
    </Modal>
  );
}

function Menu({ aberto, acoes, pode, aoErguer, aoFechar, aoReagir, ...desenho }: PropsDoMenu & { aberto: MenuAberto }) {
  const { width: largura, height: altura } = useWindowDimensions();
  const margens = useSafeAreaInsets();
  const [mais, setMais] = useState(false);
  const { m, lugar } = aberto;
  const itens = itensDaMensagem(m, acoes, pode, desenho.agora);
  // A mensagem que ainda não chegou e a apagada não têm reação.
  const reage = pode.escrever && !m.saida && !m.apagada;
  const minhaReacao = m.reacoes.find((r) => r.minha)?.reacao;
  // A sua que não é das seis entra no lugar da última: dá para ver qual foi e tirar, sem abrir todas.
  const deFora = !!minhaReacao && !(REACOES as readonly string[]).includes(minhaReacao);

  const semMovimento = useReducedMotion();
  const abriu = useSharedValue(semMovimento ? 1 : 0);
  useEffect(() => {
    abriu.set(withTiming(1, { duration: semMovimento ? 0 : SURGIR, easing: Easing.out(Easing.cubic) }));
  }, [abriu, semMovimento]);
  const ergueu = useEffectEvent(() => aoErguer());
  useEffect(() => {
    const relogio = setTimeout(() => ergueu(), SURGIR);
    return () => clearTimeout(relogio);
  }, []);
  const surge = useAnimatedStyle(() => ({ opacity: abriu.get(), transform: [{ scale: 0.9 + 0.1 * abriu.get() }] }));

  // Escolhendo entre todas as reações, o resto do menu dá o lugar: elas crescem para cima e a mensagem não anda.
  const emCima = reage ? ALTURA_DAS_REACOES + (mais ? ALTURA_DAS_OUTRAS : 0) + VAO : 0;
  const embaixo = itens.length && !mais ? itens.length * ALTURA_DO_ITEM + VAO : 0;
  const de = DESCE + margens.top + esp.xs;
  const ate = altura - margens.bottom - esp.xs;
  const copia = Math.max(MENOR_COPIA, Math.min(lugar.altura, ate - de - emCima - embaixo));
  const topo = Math.max(de, Math.min(DESCE + lugar.y - emCima, ate - emCima - copia - embaixo));
  const lado = m.minha
    ? { right: Math.max(esp.xs, largura - lugar.x - lugar.largura) }
    : { left: Math.max(esp.xs, lugar.x) };
  const origem = m.minha ? 'right' : 'left';

  function escolher(reacao: string) {
    tocar();
    aoFechar();
    aoReagir(m, reacao);
  }

  const Reacao = (reacao: string) => (
    <Toque
      key={reacao}
      accessibilityRole="button"
      accessibilityLabel={
        minhaReacao === reacao ? `Tirar a reação: ${nomeDaReacao(reacao)}` : `Reagir: ${nomeDaReacao(reacao)}`
      }
      accessibilityState={{ selected: minhaReacao === reacao }}
      onPress={() => escolher(reacao)}
      style={[estilos.reacao, minhaReacao === reacao && estilos.minhaReacao]}
    >
      <Text style={estilos.emoji}>{reacao}</Text>
    </Toque>
  );

  return (
    <ScrollView style={estilos.veu} contentContainerStyle={{ minHeight: altura }} bounces={false}>
      <Pressable
        style={{ flexGrow: 1, minHeight: altura, paddingTop: topo, paddingBottom: margens.bottom + esp.xs }}
        onPress={aoFechar}
        accessibilityRole="button"
        accessibilityLabel="Fechar o menu"
      />
      <View style={[estilos.pilha, { top: topo, gap: VAO }, lado]} pointerEvents="box-none" accessibilityViewIsModal>
        {reage ? (
          <Animated.View
            style={[
              estilos.reacoes,
              {
                alignSelf: m.minha ? 'flex-end' : 'flex-start',
                maxWidth: largura - esp.md,
                transformOrigin: `${origem} bottom`,
              },
              mais && { borderRadius: 24 },
              surge,
            ]}
          >
            <View style={estilos.linhaDeReacoes}>
              {(deFora && !mais ? [...REACOES.slice(0, -1), minhaReacao] : REACOES).map(Reacao)}
              <Toque
                accessibilityRole="button"
                accessibilityLabel={mais ? 'Menos reações' : 'Mais reações'}
                accessibilityState={{ expanded: mais }}
                onPress={() => {
                  tocar();
                  setMais((v) => !v);
                }}
                style={estilos.reacao}
              >
                <View style={estilos.mais}>
                  <Icone nome={mais ? 'fechar' : 'mais'} tamanho={18} cor={cor.texto2} />
                </View>
              </Toque>
            </View>
            {mais ? (
              <View style={estilos.grade}>
                {MAIS_REACOES.map((r) => (
                  <View key={r} style={estilos.naGrade}>
                    {Reacao(r)}
                  </View>
                ))}
              </View>
            ) : null}
          </Animated.View>
        ) : null}

        <View
          style={{
            height: copia,
            overflow: 'hidden',
            borderRadius: 18,
            alignSelf: m.minha ? 'flex-end' : 'flex-start',
          }}
          pointerEvents="none"
          aria-hidden
        >
          <CorpoDaMensagem {...desenho} m={m} primeira ultima aberta />
        </View>

        {itens.length && !mais ? (
          <Animated.View
            style={[
              estilos.menu,
              { alignSelf: m.minha ? 'flex-end' : 'flex-start', transformOrigin: `${origem} top` },
              surge,
            ]}
            accessibilityRole="menu"
          >
            {itens.map((item, i) => {
              const daCor = item.tom === 'claro' ? tom.claro : item.tom === 'perigo' ? cor.erro : cor.texto;
              return (
                <Toque
                  key={item.chave}
                  accessibilityRole="menuitem"
                  onPress={() => {
                    tocar();
                    aoFechar();
                    depoisDeFechar(item.aoTocar);
                  }}
                  style={[estilos.item, i > 0 && estilos.divisa]}
                >
                  <Icone nome={item.icone} tamanho={22} cor={daCor} />
                  <Text
                    style={[estilos.rotulo, { color: daCor }, item.tom === 'claro' && { fontFamily: fonte.textoForte }]}
                    numberOfLines={1}
                  >
                    {item.rotulo}
                  </Text>
                </Toque>
              );
            })}
          </Animated.View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  veu: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.74)' },
  pilha: { position: 'absolute' },
  reacoes: {
    width: LARGURA_DAS_REACOES,
    padding: 4,
    borderRadius: ALTURA_DAS_REACOES / 2,
    backgroundColor: cor.camada3,
  },
  linhaDeReacoes: { flexDirection: 'row' },
  grade: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: cor.linha,
  },
  naGrade: { width: '16.66%', flexDirection: 'row' },
  reacao: { flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  minhaReacao: { backgroundColor: 'rgba(63, 208, 201, 0.28)' },
  emoji: { fontSize: 25, lineHeight: 34 },
  mais: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(237, 242, 239, 0.1)',
  },
  menu: { width: LARGURA_DO_MENU, borderRadius: 16, overflow: 'hidden', backgroundColor: cor.camada3 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: ALTURA_DO_ITEM, paddingHorizontal: 16 },
  divisa: { borderTopWidth: 1, borderTopColor: cor.linha },
  rotulo: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 16, lineHeight: 21 },
});
