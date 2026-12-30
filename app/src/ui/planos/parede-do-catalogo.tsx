import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withDelay, withTiming } from 'react-native-reanimated';

import { useCatalogo } from '@/api/consultas';
import { disponivel, minutosTotais, nomeEmPartes, type Titulo } from '@/dominio/catalogo';
import { focoDa, fonteDaImagem } from '@/dominio/imagens';
import { espalhados } from '@/dominio/o-que-abre';

import { Texto, tocar, Toque } from '../base';
import { useMedidas } from '../medidas';
import { cor, esp, fonte, MARGEM, raio } from '../tema';

/** Quanto a pessoa vê a parede como ela está hoje, antes de a luz passar (ms). */
const COMO_ESTA = 1100;
const VAO = 6;
const APAGADA = 0.3;

/**
 * O catálogo inteiro numa parede de capas. Em "Gratuito", só as que abrem estão acesas; em "Premium", a luz passa e todas se acendem. Na
 * primeira vez que a parede aparece, ela faz isso sozinha, uma vez; depois, quem manda é a pessoa. Cada capa abre a página do conteúdo: dá
 * para conferir tudo antes de assinar. A do site: portal/planos/parede-do-catalogo.ts.
 */
export function ParedeDoCatalogo({ gratuito, pago, aVista }: { gratuito: string; pago: string; aVista: boolean }) {
  const { titulos: todos } = useCatalogo();
  const { largura } = useMedidas();
  const parado = useReducedMotion();
  const [tudo, setTudo] = useState(parado);
  const jaPassou = useRef(parado);
  useEffect(() => {
    if (!aVista || jaPassou.current) return;
    const relogio = setTimeout(() => {
      jaPassou.current = true;
      setTudo(true);
    }, COMO_ESTA);
    return () => clearTimeout(relogio);
  }, [aVista]);

  const titulos = useMemo(() => espalhados(todos.filter(disponivel)), [todos]);
  const acesos = titulos.filter((t) => tudo || !t.bloqueado);
  const horas = Math.floor(acesos.reduce((soma, t) => soma + minutosTotais(t), 0) / 60);
  const colunas = largura < 600 ? 3 : largura < 1000 ? 5 : 6;
  const daCapa = Math.floor((largura - 2 * MARGEM - (colunas - 1) * VAO) / colunas);

  const escolher = (aberto: boolean) => () => {
    jaPassou.current = true;
    tocar();
    setTudo(aberto);
  };
  return (
    <View style={estilos.parte}>
      <View style={estilos.alto}>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Texto variante="titulo" accessibilityRole="header">
            Veja o catálogo se acender
          </Texto>
          <Text style={estilos.placar} accessibilityLiveRegion="polite">
            <Text style={estilos.numero}>{acesos.length}</Text>{' '}
            {acesos.length === 1 ? 'conteúdo inteiro' : 'conteúdos inteiros'}
            {horas > 1 ? `, ${horas} horas de aulas` : ''}
          </Text>
        </View>
        <View style={estilos.chave} accessibilityRole="radiogroup" accessibilityLabel="Ver o catálogo em cada plano">
          <Lado rotulo={gratuito} escolhido={!tudo} aoTocar={escolher(false)} />
          <Lado rotulo={pago} escolhido={tudo} dourado aoTocar={escolher(true)} />
        </View>
      </View>
      <View style={estilos.parede}>
        {titulos.map((t, i) => (
          <Capa
            key={t.id}
            titulo={t}
            largura={daCapa}
            acesa={tudo || !t.bloqueado}
            espera={tudo && !parado ? i * 45 : 0}
          />
        ))}
      </View>
    </View>
  );
}

function Lado({
  rotulo,
  escolhido,
  dourado,
  aoTocar,
}: {
  rotulo: string;
  escolhido: boolean;
  dourado?: boolean;
  aoTocar: () => void;
}) {
  return (
    <Toque
      accessibilityRole="radio"
      accessibilityState={{ checked: escolhido }}
      onPress={aoTocar}
      style={[estilos.lado, escolhido && { backgroundColor: dourado ? cor.plano : cor.texto }]}
    >
      <Text style={[estilos.nomeDoLado, escolhido && { color: dourado ? cor.sobrePlano : cor.fundo }]}>{rotulo}</Text>
    </Toque>
  );
}

function Capa({
  titulo: t,
  largura,
  acesa,
  espera,
}: {
  titulo: Titulo;
  largura: number;
  acesa: boolean;
  espera: number;
}) {
  const luz = useAnimatedStyle(() => ({
    opacity: withDelay(espera, withTiming(acesa ? 1 : APAGADA, { duration: 420 })),
  }));
  const foto = fonteDaImagem(t.foto, largura, 16 / 10);
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={t.nome}
      accessibilityHint="Abre a página do conteúdo"
      onPress={() => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } })}
      style={[estilos.capa, { width: largura }]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, luz]}>
        {foto ? (
          <Image
            source={foto}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition={focoDa(t.foto)}
            recyclingKey={t.id}
            accessible={false}
          />
        ) : null}
        <LinearGradient colors={['rgba(5, 14, 11, 0)', 'rgba(5, 14, 11, 0.88)']} style={estilos.veu} />
      </Animated.View>
      <View style={estilos.areaDoNome}>
        <Text style={estilos.nome} numberOfLines={2}>
          {nomeEmPartes(t.nome)[0]}
        </Text>
      </View>
    </Toque>
  );
}

const estilos = StyleSheet.create({
  parte: { gap: esp.md, paddingHorizontal: MARGEM },
  alto: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: esp.sm,
  },
  placar: { fontFamily: fonte.texto, fontSize: 16, lineHeight: 22, color: cor.texto2 },
  numero: { fontFamily: fonte.textoNegrito, color: cor.texto },
  chave: { flexDirection: 'row', padding: 4, borderRadius: raio.pilula, backgroundColor: cor.camada2 },
  lado: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 20, borderRadius: raio.pilula },
  nomeDoLado: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto2 },
  parede: { flexDirection: 'row', flexWrap: 'wrap', gap: VAO },
  capa: {
    aspectRatio: 16 / 10,
    justifyContent: 'flex-end',
    borderRadius: raio.cartaz,
    overflow: 'hidden',
    backgroundColor: cor.camada,
  },
  veu: { position: 'absolute', left: 0, right: 0, bottom: 0, top: '30%' },
  areaDoNome: { padding: 7 },
  nome: { fontFamily: fonte.textoNegrito, fontSize: 12, lineHeight: 15, color: cor.texto },
});
