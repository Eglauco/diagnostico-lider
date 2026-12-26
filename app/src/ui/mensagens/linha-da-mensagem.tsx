import { memo, useEffect, useRef, type ComponentRef } from 'react';
import { StyleSheet, Text, View, type AccessibilityActionEvent } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { dizerMensagem, type EstadoDoEnvio, type LinhaDaConversa, type PessoaDaConversa } from '@/dominio/mensagens';
import { tocar, Toque } from '@/ui/base';
import { cor, esp, fonte } from '@/ui/tema';

import { itensDaMensagem, type AcoesDaConversa, type Permissoes } from './acoes';
import { Arrastar } from './arrastar';
import { AvisoDaMensagem, CorpoDaMensagem, Hora, Reacoes } from './bolha';

/** O tempo de segurar até o menu abrir. */
const SEGURAR = 280;
const RESPONDER = 'responder';
const REAGIR = 'reagir';

/**
 * Uma mensagem na conversa: o corpo, a reação, a hora do grupo e o que fazer com ela. Segurar abre o menu, arrastar
 * responde, e tudo isso também está nas ações do leitor de tela.
 *
 * Ela é leve de propósito: dezenas entram de uma vez no meio de uma rolagem, e cada peça a mais aparece como um tranco num
 * aparelho simples. O que só serve às vezes (o clarão, a seta de responder) só existe nessas horas.
 */
export const LinhaDaMensagem = memo(function LinhaDaMensagem({
  linha,
  nome,
  pessoa,
  agora,
  estado,
  maxima,
  larga,
  acesa,
  erguida,
  pode,
  acoes,
}: {
  linha: Extract<LinhaDaConversa, { tipo: 'mensagem' }>;
  nome: string;
  pessoa: PessoaDaConversa | null;
  agora: number;
  /** Só na minha última mensagem (e nas que estão saindo). */
  estado: EstadoDoEnvio | null;
  maxima: number;
  larga: boolean;
  /** Alguém pulou até ela: acende por um instante. */
  acesa: boolean;
  /** O menu dela está aberto, com uma cópia por cima. */
  erguida: boolean;
  pode: Permissoes;
  acoes: AcoesDaConversa;
}) {
  const { m, primeira, ultima, comCartao } = linha;
  const corpo = useRef<ComponentRef<typeof View>>(null);
  const itens = itensDaMensagem(m, acoes, pode, agora);
  const reage = pode.escrever && !m.saida && !m.apagada;

  function abrirMenu() {
    if (!itens.length && !reage) return;
    tocar(true);
    corpo.current?.measureInWindow((x, y, largura, altura) => acoes.abrirMenu(m, { x, y, largura, altura }));
  }

  const toque = {
    onLongPress: abrirMenu,
    delayLongPress: SEGURAR,
    accessibilityLabel: dizerMensagem(m, nome, estado, agora),
    accessibilityActions: [
      ...(reage ? [{ name: REAGIR, label: 'Reagir' }] : []),
      ...itens.map((i) => ({ name: i.chave, label: i.rotulo })),
    ],
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      const qual = e.nativeEvent.actionName;
      if (qual === REAGIR) abrirMenu();
      else itens.find((i) => i.chave === qual)?.aoTocar();
    },
  };

  return (
    <View
      style={[
        estilos.linha,
        { marginTop: primeira ? 12 : comCartao ? 8 : 3, alignItems: m.minha ? 'flex-end' : 'flex-start' },
        m.reacoes.length ? { marginBottom: 13 } : null,
      ]}
    >
      {acesa ? <Luz /> : null}
      <Arrastar
        ref={corpo}
        minha={m.minha}
        ligado={itens.some((i) => i.chave === RESPONDER)}
        aoSoltar={() => acoes.responder(m)}
        style={erguida ? estilos.erguida : null}
      >
        <CorpoDaMensagem
          m={m}
          nome={nome}
          pessoa={pessoa}
          agora={agora}
          maxima={maxima}
          larga={larga}
          primeira={primeira}
          ultima={ultima}
          toque={toque}
          aoMostrar={() => acoes.mostrar(m)}
          aoIrPara={acoes.irPara}
          aoFicarJunto={pode.escrever ? acoes.ficarJunto : null}
          aoContar={acoes.contar}
          aoResponderOlhares={pode.escrever ? acoes.responderOlhares : null}
        />
        {m.reacoes.length ? <Reacoes reacoes={m.reacoes} aoTocar={abrirMenu} /> : null}
      </Arrastar>
      {m.alerta && m.alerta !== 'ofensa' && !m.apagada ? <AvisoDaMensagem alerta={m.alerta} maxima={maxima} /> : null}
      {ultima || estado ? <Hora m={m} estado={estado} /> : null}
      {m.saida?.situacao === 'falhou' ? (
        <View style={estilos.falhou}>
          {m.saida.erro ? (
            <Text style={estilos.erro} role="alert">
              {m.saida.erro}
            </Text>
          ) : null}
          <View style={estilos.botoes}>
            <Toque accessibilityRole="button" onPress={() => acoes.desistir(m)} style={estilos.botao}>
              <Text style={[estilos.textoDoBotao, { color: cor.texto2 }]}>Apagar</Text>
            </Toque>
            <Toque accessibilityRole="button" onPress={() => acoes.tentarDeNovo(m)} style={estilos.botao}>
              <Text style={[estilos.textoDoBotao, { color: cor.destaque }]}>Tentar de novo</Text>
            </Toque>
          </View>
        </View>
      ) : null}
    </View>
  );
});

/** O clarão atrás da mensagem que a pessoa veio procurar: acende, espera e se apaga. */
function Luz() {
  const brilho = useSharedValue(0);
  useEffect(() => {
    brilho.set(withSequence(withTiming(1, { duration: 160 }), withDelay(900, withTiming(0, { duration: 500 }))));
  }, [brilho]);
  const luz = useAnimatedStyle(() => ({ opacity: brilho.get() }));
  return <Animated.View style={[estilos.luz, luz]} pointerEvents="none" aria-hidden />;
}

const estilos = StyleSheet.create({
  linha: { alignSelf: 'stretch' },
  erguida: { opacity: 0 },
  luz: {
    position: 'absolute',
    top: -6,
    bottom: -6,
    left: -8,
    right: -8,
    borderRadius: 14,
    backgroundColor: 'rgba(63, 208, 201, 0.16)',
  },
  falhou: { alignItems: 'flex-end', maxWidth: '86%' },
  erro: {
    marginTop: 2,
    textAlign: 'right',
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    color: cor.erro,
  },
  botoes: { flexDirection: 'row', gap: esp.xs },
  botao: { minHeight: 48, justifyContent: 'center', paddingHorizontal: esp.xs },
  textoDoBotao: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 20 },
});
