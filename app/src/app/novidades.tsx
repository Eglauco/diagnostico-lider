import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { useCatalogo } from '@/api/consultas';
import { convidarParaOPush } from '@/api/push';
import { diasNoPortal, duracao, ehNovidade, emAlta, maisNovos, type Titulo } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';
import { contagem } from '@/dominio/formatos';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';
import { Botao, Falha, Texto, tocar, Toque, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { useEspacoDaBarra, useMedidas } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

type Parte = 'novos' | 'breve' | 'top';

/** Com o tablet deitado, a parte do cartão que fica com a foto: o texto vai ao lado dela. */
const PARTE_DA_FOTO = 0.55;

/**
 * As Novidades, como a página de mesmo nome dos apps de vídeo: o que acabou de chegar, o que vai estrear (com o "Me
 * avise") e o Top 10, em cartões grandes numa rolagem só. Os atalhos do topo levam a cada parte e acompanham a
 * rolagem; o cartão longe do meio da tela fica apagado.
 */
export default function Novidades() {
  const espacoDaBarra = useEspacoDaBarra();
  const { titulos, disponiveis, emBreve, isPending, isError, error, refetch } = useCatalogo();
  const partes = useMemo(
    () =>
      (
        [
          {
            id: 'novos',
            nome: 'Acabou de chegar',
            icone: 'novidade',
            itens: titulos
              .filter((t) => ehNovidade(t))
              .sort(maisNovos)
              .slice(0, 10),
          },
          { id: 'breve', nome: 'Em breve', icone: 'sino', itens: emBreve },
          { id: 'top', nome: 'Top 10', icone: 'ranking', itens: emAlta(disponiveis) },
        ] satisfies { id: Parte; nome: string; icone: NomeDoIcone; itens: Titulo[] }[]
      ).filter((p) => p.itens.length),
    [titulos, disponiveis, emBreve],
  );
  const [aqui, setAqui] = useState<Parte | null>(null);
  const atual = aqui ?? partes[0]?.id;
  const refRolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const posicoes = useRef<Partial<Record<Parte, number>>>({});
  const rolagem = useSharedValue(0);
  const janela = useSharedValue(0);

  function aoRolar(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    rolagem.set(contentOffset.y);
    const noFim = contentOffset.y + layoutMeasurement.height >= contentSize.height - 8;
    const passou = partes.filter(
      (p) => (posicoes.current[p.id] ?? 0) <= contentOffset.y + layoutMeasurement.height / 3,
    );
    const nova = noFim ? partes[partes.length - 1] : (passou[passou.length - 1] ?? partes[0]);
    if (nova && nova.id !== atual) setAqui(nova.id);
  }

  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Novidades" />
      {isError ? (
        <Falha mensagem={error.message} aoTentar={() => void refetch()} />
      ) : partes.length ? (
        <>
          <View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={estilos.atalhos}
              accessibilityRole="tablist"
            >
              {partes.map((p) => {
                const ativa = p.id === atual;
                return (
                  <Toque
                    key={p.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: ativa }}
                    onPress={() =>
                      refRolagem.current?.scrollTo({ y: Math.max(0, posicoes.current[p.id] ?? 0), animated: true })
                    }
                    style={[estilos.atalho, ativa && estilos.atalhoAtivo]}
                  >
                    <Icone nome={p.icone} tamanho={18} cor={ativa ? cor.fundo : cor.texto} cheio={ativa} />
                    <Text style={[estilos.nomeDoAtalho, ativa && { color: cor.fundo }]}>{p.nome}</Text>
                  </Toque>
                );
              })}
            </ScrollView>
          </View>
          <ScrollView
            ref={refRolagem}
            onScroll={aoRolar}
            onLayout={(e) => janela.set(e.nativeEvent.layout.height)}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: espacoDaBarra, gap: esp.lg }}
          >
            {partes.map((p) => (
              <ParteDaPagina
                key={p.id}
                parte={p}
                rolagem={rolagem}
                janela={janela}
                aoMedir={(y) => (posicoes.current[p.id] = y)}
              />
            ))}
          </ScrollView>
        </>
      ) : isPending ? null : (
        <Vazio icone="novidade" titulo="Nada novo por aqui" texto="O que chegar ao app aparece primeiro aqui." />
      )}
    </View>
  );
}

function ParteDaPagina({
  parte,
  rolagem,
  janela,
  aoMedir,
}: {
  parte: { id: Parte; nome: string; itens: Titulo[] };
  rolagem: SharedValue<number>;
  janela: SharedValue<number>;
  aoMedir: (y: number) => void;
}) {
  const topo = useSharedValue(0);
  return (
    <View
      style={estilos.parte}
      onLayout={(e) => {
        topo.set(e.nativeEvent.layout.y);
        aoMedir(e.nativeEvent.layout.y);
      }}
    >
      <Texto variante="titulo" accessibilityRole="header">
        {parte.nome}
      </Texto>
      {parte.itens.map((t, i) => (
        <Cartao
          key={t.id}
          titulo={t}
          posicao={parte.id === 'top' ? i + 1 : undefined}
          topoDaParte={topo}
          rolagem={rolagem}
          janela={janela}
        />
      ))}
    </View>
  );
}

/** "Chegou hoje", "Chegou há 3 dias", "Estreia em 15 de janeiro", "2º no app hoje". */
function linhaDe(t: Titulo, posicao?: number): string {
  if (posicao) return `${posicao}º no app hoje`;
  if (t.selo === 'Em breve') return t.estreia ? `Estreia em ${t.estreia}` : 'Estreia em breve';
  if (t.selo === 'Novo módulo') return 'Tem módulo novo';
  const dias = diasNoPortal(t);
  if (dias === null) return 'Novidade';
  return dias ? `Chegou há ${contagem(dias, 'dia', 'dias')}` : 'Chegou hoje';
}

function Cartao({
  titulo: t,
  posicao,
  topoDaParte,
  rolagem,
  janela,
}: {
  titulo: Titulo;
  posicao?: number;
  topoDaParte: SharedValue<number>;
  rolagem: SharedValue<number>;
  janela: SharedValue<number>;
}) {
  const { largura: larguraDaTela, tablet, deitado } = useMedidas();
  const ladoALado = tablet && deitado;
  const largura = larguraDaTela - MARGEM * 2;
  const larguraDaCapa = ladoALado ? Math.round(largura * PARTE_DA_FOTO) : largura;
  const capa = fonteDaImagem(t.foto, larguraDaCapa, 16 / 9);
  const naLista = useEstado((e) => e.dados.lista.includes(t.id));
  const comLembrete = useEstado((e) => e.dados.lembretes.includes(t.id));
  const alternarLista = useEstado((e) => e.alternarLista);
  const alternarLembrete = useEstado((e) => e.alternarLembrete);
  const quadro = useSharedValue({ y: 0, altura: 0 });
  const apagado = useAnimatedStyle(() => {
    const { y, altura } = quadro.get();
    if (!altura || !janela.get()) return { opacity: 1 };
    const topo = topoDaParte.get() + y - rolagem.get();
    // Quanto do cartão está à vista: menos da metade, ele apaga aos poucos.
    const aVista = Math.min(topo + altura, janela.get()) - Math.max(topo, 0);
    return { opacity: Math.max(0.4, Math.min(1, (aVista / altura) * 1.8)) };
  });
  const medir = (e: LayoutChangeEvent) =>
    quadro.set({ y: e.nativeEvent.layout.y, altura: e.nativeEvent.layout.height });
  const abrir = () => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } });

  return (
    <Animated.View
      style={[estilos.cartao, ladoALado && estilos.ladoALado, { width: largura }, apagado]}
      onLayout={medir}
    >
      <Toque accessibilityRole="button" accessibilityLabel={`${t.nome}. Abrir a página do conteúdo`} onPress={abrir}>
        <View
          style={
            ladoALado
              ? [estilos.capaAoLado, { width: larguraDaCapa, minHeight: Math.round((larguraDaCapa * 9) / 16) }]
              : estilos.capa
          }
        >
          {capa ? (
            <Image
              source={capa}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              contentPosition={focoDa(t.foto)}
              recyclingKey={t.id}
              accessible={false}
            />
          ) : null}
        </View>
      </Toque>
      <View style={[estilos.texto, ladoALado && estilos.textoAoLado]}>
        <Texto variante="titulo" style={tablet && { fontSize: 28, lineHeight: 33 }}>
          {t.nome}
        </Texto>
        <Text style={estilos.linha}>
          {linhaDe(t, posicao)}
          {t.selo === 'Em breve' ? '' : ` · ${duracao(t)}`}
        </Text>
        <Texto numberOfLines={4}>{t.resumo}</Texto>
        <View style={estilos.botoes}>
          {t.selo === 'Em breve' ? (
            <Botao
              rotulo={comLembrete ? 'Vou ser avisado' : 'Me avise'}
              icone={comLembrete ? 'check' : 'sino'}
              tipo={comLembrete ? 'secundario' : 'primario'}
              aoTocar={() => {
                tocar();
                alternarLembrete(t.id);
                if (!comLembrete) convidarParaOPush('lembrete');
              }}
            />
          ) : (
            <>
              <Botao
                rotulo="Assistir"
                icone="play"
                aoTocar={() => router.push({ pathname: '/assistir/[id]', params: { id: t.id } })}
              />
              <Botao
                rotulo="Minha lista"
                tipo="secundario"
                icone={naLista ? 'check' : 'mais'}
                dica={naLista ? 'Tira da Minha lista' : 'Põe na Minha lista'}
                aoTocar={() => {
                  tocar();
                  alternarLista(t.id);
                }}
              />
            </>
          )}
        </View>
      </View>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  atalhos: { gap: esp.xs, paddingHorizontal: MARGEM, paddingBottom: esp.sm },
  atalho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: esp.md,
    borderRadius: raio.pilula,
    backgroundColor: cor.camada2,
  },
  atalhoAtivo: { backgroundColor: cor.texto },
  nomeDoAtalho: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
  parte: { gap: esp.md, paddingHorizontal: MARGEM },
  cartao: { borderRadius: 12, borderWidth: 1, borderColor: cor.linha, overflow: 'hidden', backgroundColor: cor.camada },
  ladoALado: { flexDirection: 'row' },
  capa: { width: '100%', aspectRatio: 16 / 9, backgroundColor: cor.camada2 },
  /** Com a letra grande, o texto fica mais alto que a foto: ela cresce junto. */
  capaAoLado: { flexGrow: 1, backgroundColor: cor.camada2 },
  texto: { padding: esp.md, gap: esp.xs },
  textoAoLado: { flex: 1, justifyContent: 'center', padding: esp.lg },
  linha: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.destaque },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.sm, marginTop: esp.xs },
});
