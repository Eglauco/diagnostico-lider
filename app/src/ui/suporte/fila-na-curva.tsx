import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { NA_CURVA, type DaEquipe } from '@/dominio/suporte';
import { alturaNaCurva } from '@/ui/marca';
import { cor, fonte } from '@/ui/tema';

import { Rosto } from './rosto';

const LARGURA = 320;
const ALTURA = 118;
const BASE = 100;
const TOPO = 34;
/** Só a subida da curva: ela termina onde está a equipe. */
const FIM = 0.62;
/** O primeiro da fila fica a esta distância da equipe, e cada um dos outros, a esta do anterior. */
const PRIMEIRO = 0.12;
const PASSO = 0.082;
const DURACAO = 900;
/** Com quem acabou de chegar, o seu ponto quase encosta na equipe. */
const ENCOSTADO = 0.25;
const ROSTO = 46;

/** O lugar (0: com a equipe) na curva. Entre um e outro também vale: é por onde o ponto anda. */
const noLugar = (lugar: number): number => (lugar <= 1 ? FIM - PRIMEIRO * lugar : FIM - PRIMEIRO - PASSO * (lugar - 1));
const x = (t: number): number => 14 + (t / FIM) * (LARGURA - 48);
const y = (t: number): number => BASE - ((BASE - TOPO) * alturaNaCurva(t)) / alturaNaCurva(FIM);

const PONTOS = Array.from({ length: 49 }, (_, i) => (i * FIM) / 48);
const CURVA = PONTOS.map((t, i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(t).toFixed(1)}`).join(' ');
const AREA = `${CURVA} L${x(FIM).toFixed(1)} ${ALTURA} L${x(0).toFixed(1)} ${ALTURA} Z`;

/**
 * A fila desenhada na curva da carreira: a equipe no alto, quem está na frente no caminho e você subindo. Quando a fila anda,
 * todos sobem juntos; quando chega a vez, o seu ponto encosta na equipe. O texto embaixo diz o mesmo.
 */
export function FilaNaCurva({
  posicao,
  chegou,
  rosto,
  largura,
}: {
  /** 1: o próximo; 0: a equipe está fechada, e a fila não anda agora. */
  posicao: number;
  /** Alguém acabou de assumir a conversa. */
  chegou: boolean;
  /** Quem aparece no alto. */
  rosto: DaEquipe | null;
  largura: number;
}) {
  const parada = !posicao && !chegou;
  const lugar = useAndarAte(chegou ? ENCOSTADO : Math.min(NA_CURVA + 1, posicao || 1));
  const escala = largura / LARGURA;
  const eu = noLugar(lugar);
  // Quem está logo na frente é sempre o mesmo ponto: quando a fila anda, ele sobe junto com você.
  const naFrente = parada
    ? []
    : Array.from({ length: Math.max(0, Math.ceil(lugar) - 1) }, (_, i) => ({
        quem: i,
        t: noLugar(Math.max(0, lugar - 1 - i)),
        visivel: Math.min(1, Math.max(0, lugar - 1 - i)),
      }));
  const ponto = 18 * escala;
  return (
    <View style={{ width: largura, height: ALTURA * escala }} aria-hidden pointerEvents="none">
      <Svg width={largura} height={ALTURA * escala} viewBox={`0 0 ${LARGURA} ${ALTURA}`}>
        <Defs>
          <LinearGradient id="fila" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={cor.brasa} stopOpacity={parada ? 0.1 : 0.26} />
            <Stop offset="1" stopColor={cor.brasa} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={AREA} fill="url(#fila)" />
        <Path
          d={CURVA}
          fill="none"
          stroke={cor.brasa}
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray={parada ? '2 8' : undefined}
          strokeOpacity={parada ? 0.7 : 1}
        />
        {naFrente.map((p) => (
          <Circle
            key={p.quem}
            cx={x(p.t)}
            cy={y(p.t)}
            r={6}
            fill={cor.texto2}
            stroke={cor.camada}
            strokeWidth={3}
            opacity={p.visivel}
          />
        ))}
      </Svg>
      <View style={[estilos.voce, { left: x(eu) * escala, top: y(eu) * escala }]}>
        {parada || chegou ? null : <Halo tamanho={ponto} />}
        <View
          style={[estilos.ponto, { width: ponto + 4, height: ponto + 4, borderRadius: ponto, margin: -ponto / 2 - 2 }]}
        />
        {chegou ? null : (
          <Text style={[estilos.nome, { bottom: ponto / 2 + 4 }]} allowFontScaling={false}>
            Você
          </Text>
        )}
      </View>
      <View style={[estilos.equipe, { left: x(FIM) * escala, top: y(FIM) * escala }, parada && { opacity: 0.6 }]}>
        {chegou ? <Onda /> : null}
        <View style={estilos.anel}>
          <Rosto quem={rosto} tamanho={ROSTO} selo emVolta={cor.camada} />
        </View>
      </View>
    </View>
  );
}

/** O lugar de agora, a caminho do novo: o ponto sobe a curva em vez de pular. */
function useAndarAte(alvo: number): number {
  const parado = useReducedMotion();
  const [lugar, setLugar] = useState(alvo);
  const agora = useRef(alvo);
  useEffect(() => {
    const de = agora.current;
    if (de === alvo) return;
    const por = (novo: number) => {
      agora.current = novo;
      setLugar(novo);
    };
    const comecou = Date.now();
    let quadro = requestAnimationFrame(function passo() {
      const p = parado ? 1 : Math.min(1, (Date.now() - comecou) / DURACAO);
      const suave = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
      por(de + (alvo - de) * suave);
      if (p < 1) quadro = requestAnimationFrame(passo);
    });
    // Com o app atrás ninguém desenha os quadros: o ponto chega do mesmo jeito.
    const prazo = setTimeout(() => por(alvo), DURACAO + 100);
    return () => {
      cancelAnimationFrame(quadro);
      clearTimeout(prazo);
    };
  }, [alvo, parado]);
  return lugar;
}

/** O pulso em volta do seu ponto: a fila está viva. */
function Halo({ tamanho }: { tamanho: number }) {
  const parado = useReducedMotion();
  const pulso = useSharedValue(0);
  useEffect(() => {
    if (parado) return;
    pulso.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1_700, easing: Easing.out(Easing.quad) }),
          withDelay(700, withTiming(0, { duration: 0 })),
        ),
        -1,
      ),
    );
  }, [parado, pulso]);
  const luz = useAnimatedStyle(() => ({
    opacity: 0.45 * (1 - pulso.get()),
    transform: [{ scale: 1 + 1.5 * pulso.get() }],
  }));
  return (
    <Animated.View
      style={[
        estilos.halo,
        { width: tamanho, height: tamanho, borderRadius: tamanho / 2, left: -tamanho / 2, top: -tamanho / 2 },
        luz,
      ]}
    />
  );
}

/** A onda que sai do rosto de quem acabou de assumir a conversa. */
function Onda() {
  const parado = useReducedMotion();
  const abriu = useSharedValue(0);
  useEffect(() => {
    if (!parado) abriu.set(withTiming(1, { duration: DURACAO, easing: Easing.out(Easing.cubic) }));
  }, [abriu, parado]);
  const onda = useAnimatedStyle(() => ({
    opacity: parado ? 0 : 0.8 * (1 - abriu.get()),
    transform: [{ scale: 1 + abriu.get() }],
  }));
  return <Animated.View style={[estilos.onda, onda]} />;
}

const estilos = StyleSheet.create({
  voce: { position: 'absolute', width: 0, height: 0 },
  ponto: { position: 'absolute', borderWidth: 2, borderColor: cor.camada, backgroundColor: cor.texto },
  halo: { position: 'absolute', backgroundColor: cor.texto },
  nome: {
    position: 'absolute',
    left: -30,
    width: 60,
    textAlign: 'center',
    fontFamily: fonte.textoNegrito,
    fontSize: 13,
    lineHeight: 16,
    color: cor.texto,
  },
  equipe: { position: 'absolute', width: 0, height: 0 },
  anel: {
    position: 'absolute',
    left: -ROSTO / 2 - 4,
    top: -ROSTO / 2 - 4,
    padding: 4,
    borderRadius: ROSTO / 2 + 4,
    backgroundColor: cor.camada,
  },
  onda: {
    position: 'absolute',
    left: -ROSTO / 2 - 2,
    top: -ROSTO / 2 - 2,
    width: ROSTO + 4,
    height: ROSTO + 4,
    borderRadius: ROSTO / 2 + 2,
    backgroundColor: cor.sucesso,
  },
});
