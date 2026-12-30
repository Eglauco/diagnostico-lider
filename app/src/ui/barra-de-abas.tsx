import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useSegments, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCatalogo, useContagemDeAvisos } from '@/api/consultas';
import { useAjustesDasMensagens } from '@/api/mensagens';
import { useSessao } from '@/api/sessao';
import { fonteDaImagem } from '@/dominio/imagens';

import { pedirFocoDaBusca, tocarNaAbaAtual, type Aba } from './abas';
import { tocar, Toque } from './base';
import { Icone, type NomeDoIcone } from './icones';
import { ALTURA_DA_BARRA, FOLGA_DA_BARRA, TELA_ESTREITA, useMedidas } from './medidas';
import { DUAS_COLUNAS } from './mensagens/larga';
import { cor, fonte, MARGEM } from './tema';

/** curto: o nome que cabe na barra com as cinco abas (o leitor de tela continua dizendo o inteiro). */
const ABAS: { aba: Aba; nome: string; curto?: string; icone: NomeDoIcone; destino: Href }[] = [
  { aba: 'index', nome: 'Início', icone: 'casa', destino: '/' },
  { aba: 'clipes', nome: 'Clipes', icone: 'clipes', destino: '/clipes' },
  { aba: 'comunidade', nome: 'Comunidade', icone: 'comunidade', destino: '/comunidade' },
  { aba: 'buscar', nome: 'Buscar', icone: 'buscar', destino: '/buscar' },
  { aba: 'jornada', nome: 'Minha jornada', curto: 'Jornada', icone: 'jornada', destino: '/jornada' },
];

/**
 * As páginas de dentro em que a barra continua à vista (a do conteúdo, as categorias, a Loja, o ranking). Fica de fora
 * onde há algo preso embaixo (a resposta de um post, o player, a prova) ou uma tarefa para terminar (escrever, perfil).
 * Das mensagens, só a lista (soALista).
 */
const COM_BARRA = new Set([
  '(abas)',
  'conteudo',
  'categoria',
  'novidades',
  'gratuitos',
  'avisos',
  'ranking',
  'certificados',
  'avaliacoes',
  'lider',
  'loja',
  'mensagens',
  'mentor',
  'mentores',
  'minhas-perguntas',
]);

/** Quanto cada aba ocupa, no máximo, nas telas largas. */
const LARGURA_DA_ABA = 92;
/** Até onde o nome da aba cresce com a letra do aparelho: mais do que isso não cabe na barra. */
const LETRA_DA_ABA = 1.3;

/** O teclado aberto esconde o que fica embaixo: não sobe junto nem cobre o que a pessoa escreve. */
export function useTecladoAberto(): boolean {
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

/** A barra das abas aparece na tela de agora (quem flutua por cima dela precisa saber). */
export function useBarraNaTela(): boolean {
  const segmentos = useSegments() as string[];
  const { width: larguraDaTela } = useWindowDimensions();
  const teclado = useTecladoAberto();
  // O mentor escrevendo a resposta: uma tarefa para terminar.
  const respondendo = segmentos[0] === 'mentor' && segmentos[1] === 'responder';
  // Nas mensagens, só a lista de quem já ativou: a conversa e as tarefas dela têm algo preso embaixo, como as boas-vindas
  // da primeira vez, e no tablet deitado a lista divide a tela com a conversa.
  const nasMensagens = segmentos[0] === 'mensagens';
  const { data: ajustes } = useAjustesDasMensagens(nasMensagens);
  const foraDaLista = nasMensagens && (!!segmentos[1] || larguraDaTela >= DUAS_COLUNAS || ajustes?.ligadas === null);
  // Antes de aceitar os Termos, as abas não existem: quem não aceita ainda abre os certificados.
  const semAceite = !!useSessao().pessoa?.aceitarTermos;
  return !teclado && !respondendo && !foraDaLista && !semAceite && COM_BARRA.has(segmentos[0] ?? '(abas)');
}

/**
 * A barra das abas, uma pílula que flutua perto da borda de baixo, como nos apps de vídeo: ícone e nome sempre
 * visíveis e a aba atual acesa. É desenhada na raiz, por cima das telas: continua no lugar ao abrir um conteúdo, e
 * tocar numa aba fecha as páginas abertas por cima dela. Na Minha jornada, a foto da pessoa no lugar do ícone e o
 * ponto dos avisos não lidos. A Clipes só entra quando algum conteúdo tem clipe: sem nenhum, seria uma tela vazia.
 */
export function BarraDeAbas() {
  const segmentos = useSegments() as string[];
  const margens = useSafeAreaInsets();
  const { largura } = useMedidas();
  const { fontScale } = useWindowDimensions();
  const naTela = useBarraNaTela();
  const { pessoa } = useSessao();
  const { data: contagem } = useContagemDeAvisos();
  const { titulos } = useCatalogo();
  const temClipes = titulos.some((t) => t.clipes?.length);
  const abas = ABAS.filter((a) => a.aba !== 'clipes' || temClipes);
  const foto = fonteDaImagem(pessoa?.foto, 28);

  const naAba = segmentos[0] === '(abas)';
  const daRota = naAba ? ((segmentos[1] ?? 'index') as Aba) : null;
  const [aba, setAba] = useState<Aba>('index');
  if (daRota && daRota !== aba) setAba(daRota);

  if (!naTela) return null;

  const embaixo = margens.bottom + FOLGA_DA_BARRA;
  // Num celular as abas não cabem com a largura toda: cada uma fica do tamanho do nome dela, para "Comunidade" sair inteiro.
  // Com a letra do aparelho aumentada, a barra cresce junto.
  const larga = Math.round(abas.length * LARGURA_DA_ABA * Math.max(1, Math.min(fontScale, LETRA_DA_ABA)));
  const apertada = largura - MARGEM * 2 < larga;
  const comCurto = abas.length > 4 || (fontScale > 1.1 && largura < TELA_ESTREITA);
  return (
    <View style={estilos.area} pointerEvents="box-none">
      <LinearGradient
        colors={['rgba(5,14,11,0)', 'rgba(5,14,11,0.9)']}
        locations={[0, 0.85]}
        style={{ height: embaixo + ALTURA_DA_BARRA + 24 }}
        pointerEvents="none"
      />
      <View
        // Refeita quando o formato muda (um celular dobrável que abre): o Android não refaz a conta das abas sozinho.
        key={apertada ? 'do-nome' : 'iguais'}
        style={[estilos.barra, { bottom: embaixo, width: Math.min(largura - MARGEM * 2, larga) }]}
        accessibilityRole="tablist"
      >
        {abas.map((a) => {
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
              style={[estilos.aba, apertada ? estilos.doNome : estilos.igual, ativa && estilos.ativa]}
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
              <Text
                style={[estilos.nome, { color: corDaAba }, ativa && estilos.nomeAtivo]}
                numberOfLines={1}
                maxFontSizeMultiplier={LETRA_DA_ABA}
              >
                {(comCurto && a.curto) || a.nome}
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
  aba: { flexGrow: 1, minWidth: 48, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 27 },
  igual: { flexBasis: 0 },
  doNome: { flexBasis: 'auto' },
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
