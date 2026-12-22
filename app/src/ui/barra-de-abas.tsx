import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useSegments, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useContagemDeAvisos } from '@/api/consultas';
import { useSessao } from '@/api/sessao';
import { fonteDaImagem } from '@/dominio/imagens';

import { pedirFocoDaBusca, tocarNaAbaAtual, type Aba } from './abas';
import { tocar, Toque } from './base';
import { Icone, type NomeDoIcone } from './icones';
import { ALTURA_DA_BARRA, FOLGA_DA_BARRA, useMedidas } from './medidas';
import { cor, fonte, MARGEM } from './tema';

const ABAS: { aba: Aba; nome: string; icone: NomeDoIcone; destino: Href }[] = [
  { aba: 'index', nome: 'Início', icone: 'casa', destino: '/' },
  { aba: 'comunidade', nome: 'Comunidade', icone: 'comunidade', destino: '/comunidade' },
  { aba: 'buscar', nome: 'Buscar', icone: 'buscar', destino: '/buscar' },
  { aba: 'jornada', nome: 'Minha jornada', icone: 'jornada', destino: '/jornada' },
];

/**
 * As páginas de dentro em que a barra continua à vista (a do conteúdo, as categorias, a Loja, o ranking). Fica de fora
 * onde há algo preso embaixo (a resposta de um post, o player, a prova) ou uma tarefa para terminar (escrever, perfil).
 */
const COM_BARRA = new Set([
  '(abas)',
  'conteudo',
  'categoria',
  'novidades',
  'avisos',
  'ranking',
  'certificados',
  'avaliacoes',
  'lider',
  'loja',
]);

const LARGURA_MAXIMA = 372;

/** O teclado aberto esconde a barra: ela não sobe junto nem cobre o que a pessoa escreve. */
function useTecladoAberto(): boolean {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    const abriu = Keyboard.addListener('keyboardDidShow', () => setAberto(true));
    const fechou = Keyboard.addListener('keyboardDidHide', () => setAberto(false));
    return () => {
      abriu.remove();
      fechou.remove();
    };
  }, []);
  return aberto;
}

/**
 * A barra das quatro abas, uma pílula que flutua perto da borda de baixo, como nos apps de vídeo: ícone e nome sempre
 * visíveis e a aba atual acesa. É desenhada na raiz, por cima das telas: continua no lugar ao abrir um conteúdo, e
 * tocar numa aba fecha as páginas abertas por cima dela. Na Minha jornada, a foto da pessoa no lugar do ícone e o
 * ponto dos avisos não lidos.
 */
export function BarraDeAbas() {
  const segmentos = useSegments() as string[];
  const margens = useSafeAreaInsets();
  const { largura } = useMedidas();
  const teclado = useTecladoAberto();
  const { pessoa } = useSessao();
  const { data: contagem } = useContagemDeAvisos();
  const foto = fonteDaImagem(pessoa?.foto, 28);

  const naAba = segmentos[0] === '(abas)';
  const daRota = naAba ? ((segmentos[1] ?? 'index') as Aba) : null;
  const [aba, setAba] = useState<Aba>('index');
  if (daRota && daRota !== aba) setAba(daRota);

  if (teclado || !COM_BARRA.has(segmentos[0] ?? '(abas)')) return null;

  const embaixo = margens.bottom + FOLGA_DA_BARRA;
  return (
    <View style={estilos.area} pointerEvents="box-none">
      <LinearGradient
        colors={['rgba(5,14,11,0)', 'rgba(5,14,11,0.9)']}
        locations={[0, 0.85]}
        style={{ height: embaixo + ALTURA_DA_BARRA + 24 }}
        pointerEvents="none"
      />
      <View
        style={[estilos.barra, { bottom: embaixo, width: Math.min(largura - MARGEM * 2, LARGURA_MAXIMA) }]}
        accessibilityRole="tablist"
      >
        {ABAS.map((a) => {
          const ativa = a.aba === aba;
          const corDaAba = ativa ? cor.texto : cor.texto2;
          const comAviso = a.aba === 'jornada' && (contagem?.naoLidos ?? 0) > 0;
          return (
            <Toque
              key={a.aba}
              accessibilityRole="tab"
              accessibilityState={{ selected: ativa }}
              accessibilityLabel={comAviso ? `${a.nome}, com avisos novos` : a.nome}
              onPress={() => {
                if (ativa && naAba) {
                  tocarNaAbaAtual(a.aba);
                  return;
                }
                tocar();
                if (a.aba === 'buscar' && !ativa) pedirFocoDaBusca();
                router.dismissTo(a.destino);
              }}
              style={[estilos.aba, ativa && estilos.ativa]}
            >
              <View>
                {a.aba === 'jornada' && foto ? (
                  <View style={[estilos.foto, ativa && estilos.fotoAtiva]}>
                    <Image source={foto} style={StyleSheet.absoluteFill} contentFit="cover" />
                  </View>
                ) : (
                  <Icone nome={a.icone} tamanho={24} cor={corDaAba} cheio={ativa} />
                )}
                {comAviso ? <View style={estilos.ponto} /> : null}
              </View>
              <Text style={[estilos.nome, { color: corDaAba }, ativa && estilos.nomeAtivo]} numberOfLines={1}>
                {a.nome}
              </Text>
            </Toque>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  area: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  barra: {
    position: 'absolute',
    alignSelf: 'center',
    height: ALTURA_DA_BARRA,
    borderRadius: ALTURA_DA_BARRA / 2,
    padding: 5,
    flexDirection: 'row',
    backgroundColor: 'rgba(27, 45, 39, 0.95)',
    borderWidth: 1,
    borderColor: cor.linha,
  },
  aba: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 27 },
  ativa: { backgroundColor: 'rgba(237, 242, 239, 0.13)' },
  nome: { fontFamily: fonte.textoMedio, fontSize: 11, lineHeight: 14 },
  nomeAtivo: { fontFamily: fonte.textoForte },
  foto: {
    width: 24,
    height: 24,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: cor.camada2,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  fotoAtiva: { borderColor: cor.texto },
  ponto: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: cor.destaque,
    borderWidth: 2,
    borderColor: '#1B2D27',
  },
});
