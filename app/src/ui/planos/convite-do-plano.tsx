import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useCatalogo } from '@/api/consultas';
import { usePlano, useVenda } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import { oQueAbreJunto, temasDaDimensao } from '@/dominio/o-que-abre';
import { estaEmPausa, porPeriodo } from '@/dominio/planos';

import { Botao, Texto } from '../base';
import { Icone } from '../icones';
import { useMedidas } from '../medidas';
import { cor, esp, fonte, MARGEM, raio } from '../tema';
import { MuralDeCapas } from './capas-acesas';

/** Quantas capas entram atrás do convite. */
const CAPAS = 16;

/** O convite aparece para esta pessoa? Quem tem o pagamento por acertar já vê o recado disso em Meu plano. */
export function useTemConvite(): boolean {
  const plano = usePlano();
  const { titulos } = useCatalogo();
  return !!plano && !plano.completo && !estaEmPausa(plano) && titulos.some((t) => t.bloqueado);
}

/**
 * O convite do plano pago (no meio das fileiras do Início, depois dos gratuitos e em Meu plano): as capas se acendem quando ele aparece, e o
 * texto conta quanto há para abrir. Só para quem está no gratuito. O do site: portal/planos/convite-do-plano.ts.
 */
export function ConviteDoPlano({ style }: { style?: StyleProp<ViewStyle> }) {
  const tem = useTemConvite();
  const plano = usePlano();
  return tem && plano ? <Convite pago={plano.pago} style={style} /> : null;
}

function Convite({ pago, style }: { pago: string; style?: StyleProp<ViewStyle> }) {
  const { largura, tablet } = useMedidas();
  const [medida, setMedida] = useState(0);
  const { catalogo, titulos } = useCatalogo();
  const { pessoa } = useSessao();
  const oferta = useVenda().ofertas[0];
  const junto = useMemo(
    () => oQueAbreJunto(titulos, null, temasDaDimensao(catalogo?.temas, pessoa)),
    [titulos, catalogo?.temas, pessoa],
  );
  const doCartao = medida || largura - 2 * MARGEM;
  const quantos = junto.titulos.length;
  return (
    <View style={[estilos.cartao, style]} onLayout={(e) => setMedida(Math.round(e.nativeEvent.layout.width))}>
      <MuralDeCapas
        titulos={junto.titulos.slice(0, CAPAS)}
        largura={doCartao}
        altura={tablet ? 300 : 200}
        acesas
        atraso={300}
      />
      <LinearGradient
        colors={['rgba(11, 26, 22, 0)', 'rgba(11, 26, 22, 0.55)', cor.camada]}
        locations={[0, 0.55, 1]}
        style={[StyleSheet.absoluteFill, { height: tablet ? 300 : 200 }]}
        pointerEvents="none"
      />
      <View style={[estilos.texto, tablet && estilos.textoNoTablet]}>
        <View style={estilos.olho}>
          <Icone nome="trancado" tamanho={15} cor={cor.plano} cheio />
          <Text style={estilos.nomeDoPlano}>{pago}</Text>
        </View>
        <Text style={[estilos.titulo, tablet && estilos.tituloNoTablet]} accessibilityRole="header">
          {quantos} {quantos === 1 ? 'conteúdo' : 'conteúdos'} esperando por você
        </Text>
        <Texto style={estilos.mais}>
          {junto.horas > 1 ? `${junto.horas} horas de aulas` : 'Aulas'}, materiais para baixar e certificados com o seu
          nome.
        </Texto>
        <Botao
          rotulo={`Conhecer o ${pago}`}
          tipo="plano"
          cheio={!tablet}
          brilha
          aoTocar={() => router.push('/planos')}
          style={[estilos.botao, tablet && { alignSelf: 'flex-start', minWidth: 291 }]}
        />
        {oferta ? (
          <Text style={[estilos.preco, tablet && { textAlign: 'left' }]}>
            {oferta.valor} {porPeriodo(oferta.preco.periodo)}. Cancele quando quiser.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    borderRadius: raio.folha,
    overflow: 'hidden',
    backgroundColor: cor.camada,
  },
  texto: { gap: 6, marginTop: -44, paddingHorizontal: esp.md, paddingBottom: esp.md },
  textoNoTablet: { marginTop: -120, paddingHorizontal: esp.lg, paddingBottom: esp.lg, gap: esp.xs },
  olho: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  nomeDoPlano: { fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 20, color: cor.plano },
  titulo: { fontFamily: fonte.display, fontSize: 27, lineHeight: 30, letterSpacing: -0.5, color: cor.texto },
  tituloNoTablet: { fontSize: 34, lineHeight: 38 },
  mais: { fontSize: 16, lineHeight: 23 },
  botao: { marginTop: esp.xs, minHeight: 52 },
  preco: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 19, color: cor.texto2, textAlign: 'center' },
});
