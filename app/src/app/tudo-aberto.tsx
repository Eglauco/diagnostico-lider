import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCatalogo } from '@/api/consultas';
import { useMeuPlano, usePlano } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import { disponivel, minutosTotais } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';
import { diaDoPlano } from '@/dominio/planos';
import { Botao, Texto } from '@/ui/base';
import { useMedidas } from '@/ui/medidas';
import { CadeadoDeLuz } from '@/ui/planos/cadeado-de-luz';
import { MuralDeCapas } from '@/ui/planos/capas-acesas';
import { cor, esp, fonte } from '@/ui/tema';

const NO_MURAL = 18;

/**
 * O plano se abriu: o cadeado se solta, as capas se acendem uma a uma, e o botão leva a pessoa direto ao que ela queria assistir. A do
 * site: portal/planos/volta-do-pagamento.ts.
 */
export default function TudoAberto() {
  const { conteudo, noPlayer } = useLocalSearchParams<{ conteudo?: string; noPlayer?: string }>();
  const { largura, altura } = useMedidas();
  const margens = useSafeAreaInsets();
  const { pessoa } = useSessao();
  const { titulo, titulos } = useCatalogo();
  const pago = usePlano()?.pago;
  const a = useMeuPlano().data?.meu.assinatura;
  const t = conteudo ? titulo(conteudo) : undefined;
  const comecou = useEstado((e) => (t ? !!e.dados.progresso[t.id] : false));

  const doBotao = t ? `${comecou ? 'Continuar' : 'Assistir a'} ${t.nome}` : '';
  const cabe = doBotao.length <= 32;

  const abertos = titulos.filter((x) => disponivel(x) && !x.bloqueado);
  const horas = Math.floor(abertos.reduce((soma, x) => soma + minutosTotais(x), 0) / 60);
  const seguir = () => {
    if (noPlayer) router.back();
    else if (t) router.replace({ pathname: '/assistir/[id]', params: { id: t.id } });
    else router.dismissTo('/');
  };
  return (
    <View style={estilos.tela}>
      <View style={StyleSheet.absoluteFill}>
        <MuralDeCapas
          titulos={[...titulos].sort((x, y) => Number(!!y.exclusivo) - Number(!!x.exclusivo)).slice(0, NO_MURAL)}
          largura={largura}
          altura={altura}
          acesas
          atraso={350}
        />
        <LinearGradient
          colors={['rgba(5, 14, 11, 0.3)', 'rgba(5, 14, 11, 0.55)', 'rgba(5, 14, 11, 0.94)']}
          locations={[0, 0.42, 0.78]}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <ScrollView
        contentContainerStyle={[
          estilos.conteudo,
          { paddingTop: margens.top + esp.xl, paddingBottom: margens.bottom + esp.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <CadeadoDeLuz tamanho={76} atraso={450} style={{ alignSelf: 'center' }} />
        <Animated.View entering={FadeInDown.delay(500).duration(420)} style={estilos.texto}>
          <Text style={estilos.nome} accessibilityRole="header" accessibilityLiveRegion="polite">
            Tudo aberto, {pessoa?.nome.split(' ')[0]}
          </Text>
          <Texto style={estilos.agora}>
            {t && !cabe ? `${t.nome} e mais ${abertos.length - 1} conteúdos` : `São ${abertos.length} conteúdos`}
            {horas > 1 ? `${t && !cabe ? ',' : ' e'} ${horas} horas de aulas` : ''} no seu plano {pago}.
          </Texto>
          {a?.renova ? (
            <Texto style={estilos.cobranca}>
              Próxima cobrança em {diaDoPlano(a.valeAte)}: {a.preco.replace(/ por (mês|ano)$/, '')}. Para cancelar, abra
              Meu plano no menu da Minha jornada.
            </Texto>
          ) : null}
        </Animated.View>
        <View style={estilos.botoes}>
          <Botao
            // Um nome comprido não cabe no botão: ele fica no texto de cima e no que o leitor de tela diz.
            rotulo={
              !t ? 'Escolher o que assistir' : cabe ? doBotao : comecou ? 'Continuar de onde parei' : 'Assistir agora'
            }
            nome={t ? doBotao : undefined}
            icone={t ? 'play' : undefined}
            cheio
            aoTocar={seguir}
            style={{ minHeight: 54 }}
          />
          {t ? (
            <Botao rotulo="Ver tudo o que abriu" tipo="secundario" cheio aoTocar={() => router.dismissTo('/')} />
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 560,
    gap: esp.md,
    paddingHorizontal: esp.lg,
  },
  texto: { gap: esp.xs },
  nome: {
    fontFamily: fonte.display,
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -1,
    color: cor.texto,
    textAlign: 'center',
  },
  agora: { fontSize: 18, lineHeight: 26, color: cor.texto, textAlign: 'center' },
  cobranca: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  botoes: { gap: esp.xs, marginTop: esp.xs },
});
