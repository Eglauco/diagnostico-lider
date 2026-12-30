import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCatalogo, useContagemDeAvisos } from '@/api/consultas';
import { useEsperandoOMentor } from '@/api/perguntas';
import { usePlano } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import { ondeVaiOConvite } from '@/dominio/aulas-na-ordem';
import { idsConcluidos, idsParaContinuar, useEstado } from '@/dominio/estado';
import { destaqueDe, montarFileiras, type Fileira } from '@/dominio/fileiras';
import { mentorDe } from '@/dominio/perguntas';
import { useSubirAoTocarNaAba } from '@/ui/abas';
import { BotaoDeIcone, Esqueleto, Falha, Toque } from '@/ui/base';
import { Destaque, tamanhoDoDestaque } from '@/ui/destaque';
import { EscolherCategoria, medirAncora, type Ancora } from '@/ui/escolher-categoria';
import { FileiraDeCartazes } from '@/ui/fileira';
import { FileiraDeAulas } from '@/ui/fileira-de-aulas';
import { Icone } from '@/ui/icones';
import { BotaoDasMensagens } from '@/ui/mensagens/icone';
import { Marca } from '@/ui/marca';
import { useEspacoDaBarra, useMedidas, VAO } from '@/ui/medidas';
import { ConviteDoPlano } from '@/ui/planos/convite-do-plano';
import { LegendaDoPlano } from '@/ui/planos/legenda-do-plano';
import { cor, esp, fonte, MARGEM } from '@/ui/tema';

const ListaAnimada = Animated.createAnimatedComponent(FlatList<Fileira>);

/** A linha com a marca e o sino (fica sempre) e a dos atalhos (some ao descer e volta ao subir um pouco). */
const ALTURA_DO_TITULO = 56;
const ENTRE_AS_FILEIRAS = 20;

/**
 * O Início, como nos apps de vídeo: a barra de cima transparente sobre o degradê (fica sólida ao rolar), os atalhos
 * das categorias, que se recolhem quando a pessoa desce e voltam assim que ela sobe, o destaque grande e as fileiras
 * na ordem do painel.
 */
export default function Inicio() {
  const margens = useSafeAreaInsets();
  const { tablet } = useMedidas();
  const espacoDaBarra = useEspacoDaBarra();
  const { pessoa, primeiroNome } = useSessao();
  const { catalogo, isPending, isError, error, refetch, isRefetching, top10, titulosDe, categoriasDoMenu } =
    useCatalogo();
  const progresso = useEstado((e) => e.dados.progresso);
  const lista = useEstado((e) => e.dados.lista);
  const gratuito = usePlano()?.completo === false;
  const { data: contagem } = useContagemDeAvisos();
  const [ancora, setAncora] = useState<Ancora | null>(null);
  const refTela = useRef<ComponentRef<typeof View>>(null);
  const refLista = useRef<FlatList<Fileira>>(null);
  const refCategorias = useRef<ComponentRef<typeof View>>(null);
  useSubirAoTocarNaAba('index', refLista);

  const alturaDosAtalhos = tablet ? 64 : 56;
  const topo = margens.top + ALTURA_DO_TITULO;
  const alturaDaBarra = topo + alturaDosAtalhos;

  const rolagem = useSharedValue(0);
  const recolhido = useSharedValue(0);
  const aoRolar = useAnimatedScrollHandler(
    {
      onScroll: (e) => {
        const y = Math.max(0, Math.min(e.contentOffset.y, e.contentSize.height - e.layoutMeasurement.height));
        const andou = y - rolagem.value;
        rolagem.value = y;
        recolhido.value = Math.max(0, Math.min(alturaDosAtalhos, y, recolhido.value + andou));
      },
      // Parou no meio do caminho: os atalhos terminam de sumir ou de aparecer.
      onMomentumEnd: () => {
        const some = recolhido.value > alturaDosAtalhos / 2 && rolagem.value > alturaDosAtalhos;
        recolhido.value = withTiming(some ? alturaDosAtalhos : 0, { duration: 160 });
      },
    },
    [alturaDosAtalhos],
  );
  const solida = useAnimatedStyle(() => ({ opacity: interpolate(rolagem.value, [0, 120], [0, 1], 'clamp') }));
  const brilho = useAnimatedStyle(() => ({ transform: [{ translateY: -rolagem.value }] }));
  const atalhos = useAnimatedStyle(() => ({ transform: [{ translateY: -recolhido.value }] }));

  const { fileiras, destaque } = useMemo(() => {
    if (!catalogo) return { fileiras: [], destaque: { titulo: null, frase: '' } };
    const continuar = titulosDe(idsParaContinuar(progresso));
    const concluidos = new Set(idsConcluidos(progresso));
    return {
      fileiras: montarFileiras(catalogo, pessoa, primeiroNome, continuar, titulosDe(lista), concluidos, gratuito),
      destaque: destaqueDe(catalogo, pessoa),
    };
  }, [catalogo, pessoa, primeiroNome, progresso, lista, gratuito, titulosDe]);
  const convite = ondeVaiOConvite(fileiras.map((f) => !!f.aulas));

  const naoLidos = contagem?.naoLidos ?? 0;
  const mentor = !!mentorDe(pessoa);
  const esperando = useEsperandoOMentor(mentor).data?.esperando ?? 0;

  const cabeca = (
    <View style={{ paddingTop: alturaDaBarra + esp.xs, paddingBottom: ENTRE_AS_FILEIRAS }}>
      {destaque.titulo ? <Destaque titulo={destaque.titulo} frase={destaque.frase} /> : null}
    </View>
  );

  return (
    <View ref={refTela} style={estilos.tela}>
      <Animated.View style={[estilos.brilho, { height: alturaDaBarra + 420 }, brilho]} pointerEvents="none">
        <LinearGradient
          colors={['#1A4A40', '#0E2A24', cor.fundo]}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      {isPending ? (
        <Carregando topo={alturaDaBarra + esp.xs} />
      ) : isError ? (
        <View style={[estilos.centro, { paddingTop: alturaDaBarra }]}>
          <Falha mensagem={error.message} aoTentar={() => void refetch()} />
        </View>
      ) : (
        <ListaAnimada
          ref={refLista}
          data={fileiras}
          keyExtractor={(f) => f.chave}
          ListHeaderComponent={cabeca}
          renderItem={({ item, index }) => (
            <>
              {item.aulas ? (
                <FileiraDeAulas titulo={item.aulas} />
              ) : (
                <FileiraDeCartazes
                  fileira={item}
                  top10={top10}
                  verTudo={item.chave === 'GRATIS' ? '/gratuitos' : undefined}
                />
              )}
              {index === 0 ? <LegendaDoPlano /> : null}
              {index === convite ? <ConviteDoPlano style={estilos.convite} /> : null}
            </>
          )}
          ItemSeparatorComponent={() => <View style={{ height: ENTRE_AS_FILEIRAS }} />}
          contentContainerStyle={{ paddingBottom: espacoDaBarra }}
          onScroll={aoRolar}
          scrollEventThrottle={16}
          initialNumToRender={4}
          windowSize={7}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => {
                void refetch();
                void useEstado.getState().atualizar();
              }}
              tintColor={cor.texto}
              colors={[cor.fundo]}
              progressBackgroundColor={cor.texto}
              progressViewOffset={alturaDaBarra}
            />
          }
        />
      )}

      <View style={estilos.barra} pointerEvents="box-none">
        <View style={{ paddingTop: margens.top }}>
          <Animated.View style={[StyleSheet.absoluteFill, estilos.fundoDaBarra, solida]} pointerEvents="none" />
          <View style={estilos.linhaDeCima}>
            <Marca soSimbolo altura={32} />
            <Text style={estilos.titulo} accessibilityRole="header" allowFontScaling={false}>
              Início
            </Text>
            <BotaoDasMensagens />
            <View>
              <BotaoDeIcone
                icone="sino"
                rotulo={naoLidos ? `Avisos, ${naoLidos} não lidos` : 'Avisos'}
                aoTocar={() => router.push('/avisos')}
                tamanho={26}
              />
              {naoLidos ? (
                <View style={estilos.contador} pointerEvents="none">
                  <Text style={estilos.numeroDoContador} allowFontScaling={false}>
                    {naoLidos > 9 ? '9+' : naoLidos}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
        <View style={[estilos.janelaDosAtalhos, { height: alturaDosAtalhos }]} pointerEvents="box-none">
          <Animated.View style={atalhos}>
            <Animated.View style={[StyleSheet.absoluteFill, estilos.fundoDaBarra, solida]} pointerEvents="none" />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[estilos.atalhos, { height: alturaDosAtalhos }]}
            >
              {mentor ? (
                <Atalho
                  rotulo={esperando ? `Perguntas · ${esperando > 99 ? '99+' : esperando}` : 'Perguntas'}
                  nomeInteiro={`Perguntas das aulas${esperando ? `, ${esperando} esperando a sua resposta` : ''}`}
                  aceso={!!esperando}
                  aoTocar={() => router.push('/mentor')}
                />
              ) : null}
              {categoriasDoMenu.map((c) => (
                <Atalho
                  key={c.id}
                  rotulo={c.plural}
                  aoTocar={() => router.push({ pathname: '/categoria/[id]', params: { id: c.id } })}
                />
              ))}
              <Atalho rotulo="Novidades" aoTocar={() => router.push('/novidades')} />
              {(catalogo?.categorias?.length ?? 0) > 0 ? (
                <View ref={refCategorias} collapsable={false}>
                  <Atalho rotulo="Categorias" abre aoTocar={() => medirAncora(refCategorias, refTela, setAncora)} />
                </View>
              ) : null}
            </ScrollView>
          </Animated.View>
        </View>
      </View>

      <EscolherCategoria ancora={ancora} categorias={catalogo?.categorias ?? []} aoFechar={() => setAncora(null)} />
    </View>
  );
}

/** Um atalho do topo (uma categoria, as Novidades): o retângulo de cantos suaves, translúcido sobre o degradê. */
function Atalho({
  rotulo,
  aoTocar,
  abre,
  nomeInteiro,
  aceso,
}: {
  rotulo: string;
  aoTocar: () => void;
  abre?: boolean;
  nomeInteiro?: string;
  /** Há algo esperando a pessoa (as perguntas do mentor). */
  aceso?: boolean;
}) {
  const { tablet } = useMedidas();
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={nomeInteiro ?? rotulo}
      hitSlop={{ top: 6, bottom: 6 }}
      onPress={aoTocar}
      style={[estilos.atalho, tablet && estilos.atalhoGrande, aceso && estilos.atalhoAceso]}
    >
      <Text style={[estilos.nomeDoAtalho, tablet && { fontSize: 16 }, aceso && { color: cor.sobreDestaque }]}>
        {rotulo}
      </Text>
      {abre ? <Icone nome="baixo" tamanho={15} negrito /> : null}
    </Toque>
  );
}

/** O esqueleto do Início: o destaque e duas fileiras, no lugar certo (nada pula quando o catálogo chega). */
function Carregando({ topo }: { topo: number }) {
  const medidas = useMedidas();
  const { largura, altura } = tamanhoDoDestaque(medidas);
  return (
    <View
      style={{ paddingTop: topo, gap: ENTRE_AS_FILEIRAS }}
      accessibilityLabel="Carregando o Início"
      accessibilityRole="progressbar"
    >
      <Esqueleto style={{ alignSelf: 'center', width: largura, height: altura, borderRadius: 12 }} />
      {[0, 1].map((i) => (
        <View key={i} style={{ gap: esp.xs, paddingLeft: MARGEM }}>
          <Esqueleto style={{ width: 180, height: 22 }} />
          <View style={{ flexDirection: 'row', gap: VAO }}>
            {Array.from({ length: medidas.colunas + 1 }, (_, j) => (
              <Esqueleto key={j} style={{ width: medidas.cartaz, height: medidas.alturaDoCartaz }} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  convite: { marginTop: esp.lg, marginHorizontal: MARGEM },
  tela: { flex: 1, backgroundColor: cor.fundo },
  brilho: { position: 'absolute', top: 0, left: 0, right: 0 },
  centro: { flex: 1, justifyContent: 'center' },
  barra: { position: 'absolute', top: 0, left: 0, right: 0 },
  fundoDaBarra: { backgroundColor: cor.fundo },
  linhaDeCima: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    paddingLeft: MARGEM,
    paddingRight: esp.xxs,
    height: ALTURA_DO_TITULO,
  },
  titulo: { flex: 1, fontFamily: fonte.titulo, fontSize: 24, lineHeight: 30, color: cor.texto },
  janelaDosAtalhos: { overflow: 'hidden' },
  atalhos: { gap: esp.xs, paddingHorizontal: MARGEM, alignItems: 'center' },
  atalho: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(237, 242, 239, 0.2)',
    backgroundColor: 'rgba(237, 242, 239, 0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  atalhoAceso: { backgroundColor: cor.destaque, borderColor: cor.destaque },
  atalhoGrande: { height: 48, paddingHorizontal: esp.md },
  nomeDoAtalho: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
  contador: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: cor.destaque,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numeroDoContador: { fontFamily: fonte.textoNegrito, fontSize: 11, color: cor.sobreDestaque },
});
