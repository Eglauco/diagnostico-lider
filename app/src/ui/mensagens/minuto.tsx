import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { formatarTempo } from '@/dominio/formatos';
import { BarraDeProgresso, BotaoDeIcone, Chip, tocar } from '@/ui/base';
import { cor, fonte } from '@/ui/tema';

/** O quanto os botões de menos e mais andam: o ajuste fino, que o dedo na barra não alcança. */
const PASSO = 5;

/** De qual minuto a aula começa para quem recebe: a barra, o ajuste fino e os dois atalhos. */
export function EscolherMinuto({
  segundos,
  duracao,
  parou,
  aoMudar,
}: {
  segundos: number;
  duracao: number;
  /** Onde a pessoa parou nesta aula, quando parou no meio. */
  parou: number | null;
  aoMudar: (segundos: number) => void;
}) {
  const [largura, setLargura] = useState(1);
  const inicio = useRef({ x: 0, pagina: 0 });
  const ultimo = Math.max(0, duracao - 1);
  const caber = (s: number) => Math.max(0, Math.min(ultimo, Math.round(s)));
  const doDedo = (x: number) => caber((x / largura) * duracao);
  const ondeEsta = (e: GestureResponderEvent) => inicio.current.x + (e.nativeEvent.pageX - inicio.current.pagina);
  const gesto = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      inicio.current = { x: e.nativeEvent.locationX, pagina: e.nativeEvent.pageX };
      aoMudar(doDedo(inicio.current.x));
      // Verdadeiro: no Android, a rolagem da tela não toma o arrasto.
      return true;
    },
    onResponderMove: (e: GestureResponderEvent) => aoMudar(doDedo(ondeEsta(e))),
  };
  const fracao = duracao ? segundos / duracao : 0;
  return (
    <View style={{ gap: 4 }}>
      <View style={estilos.alto}>
        <Text style={estilos.rotulo}>Começar em</Text>
        <BotaoDeIcone
          icone="menos"
          rotulo={`Voltar ${PASSO} segundos`}
          fundo={cor.camada2}
          desligado={segundos === 0}
          style={segundos === 0 && { opacity: 0.4 }}
          aoTocar={() => {
            tocar();
            aoMudar(caber(segundos - PASSO));
          }}
        />
        <Text style={estilos.tempo} accessibilityLiveRegion="polite">
          {formatarTempo(segundos)}
        </Text>
        <BotaoDeIcone
          icone="mais"
          rotulo={`Avançar ${PASSO} segundos`}
          fundo={cor.camada2}
          desligado={segundos >= ultimo}
          style={segundos >= ultimo && { opacity: 0.4 }}
          aoTocar={() => {
            tocar();
            aoMudar(caber(segundos + PASSO));
          }}
        />
      </View>
      <View
        style={estilos.area}
        onLayout={(e) => setLargura(e.nativeEvent.layout.width || 1)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="De onde a aula começa"
        accessibilityValue={{ text: `${formatarTempo(segundos)} de ${formatarTempo(duracao)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          aoMudar(caber(segundos + (e.nativeEvent.actionName === 'increment' ? PASSO : -PASSO)))
        }
        {...gesto}
      >
        <View pointerEvents="none" style={{ width: '100%' }}>
          <BarraDeProgresso fracao={fracao} style={{ height: 6 }} />
          <View style={[estilos.bolinha, { left: `${Math.min(100, fracao * 100)}%` }]} />
        </View>
      </View>
      <View style={estilos.pontas} aria-hidden>
        <Text style={estilos.ponta}>0:00</Text>
        <Text style={estilos.ponta}>{formatarTempo(duracao)}</Text>
      </View>
      <View style={estilos.atalhos}>
        <Chip rotulo="Do começo" ativo={segundos === 0} aoTocar={() => aoMudar(0)} />
        {parou ? (
          <Chip
            rotulo={`Onde você parou: ${formatarTempo(parou)}`}
            ativo={segundos === parou}
            aoTocar={() => aoMudar(parou)}
          />
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  alto: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rotulo: { flex: 1, fontFamily: fonte.titulo, fontSize: 19, lineHeight: 24, letterSpacing: -0.2, color: cor.texto },
  tempo: {
    minWidth: 76,
    textAlign: 'center',
    fontFamily: fonte.display,
    fontSize: 24,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
    color: cor.texto,
  },
  area: { height: 48, justifyContent: 'center' },
  bolinha: {
    position: 'absolute',
    top: -8,
    width: 22,
    height: 22,
    marginLeft: -11,
    borderRadius: 11,
    backgroundColor: cor.texto,
  },
  pontas: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -8 },
  ponta: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  atalhos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
});
