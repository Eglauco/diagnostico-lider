import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Text as TextoSvg } from 'react-native-svg';

import { usePlano, useSinal } from '@/api/planos';
import { duracao, imagemDe, nomeEmPartes, type Titulo } from '@/dominio/catalogo';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';
import { oQueNaoAbre, oQueOToqueMostra } from '@/dominio/planos';

import { BarraDeProgresso, tocar, Toque } from './base';
import { Icone } from './icones';
import { PROPORCAO_DO_CARTAZ, useMedidas } from './medidas';
import { mostrarPlano } from './planos/abrir';
import { Cadeado, SeloDoPlano } from './planos/selo-do-plano';
import { cor, fonte, raio } from './tema';

/** A partir desta largura, o cartaz é o do tablet: selos e nome maiores. */
const GRANDE = 150;

/** Quanto cada letra ocupa no tipo dos nomes, em partes do corpo dela. As outras: até 0,66 (minúscula) e 0,75 (maiúscula). */
const LARGURAS: Record<string, number> = {
  i: 0.3,
  j: 0.3,
  l: 0.3,
  f: 0.43,
  t: 0.43,
  r: 0.46,
  w: 0.92,
  m: 0.97,
  I: 0.31,
  J: 0.39,
  L: 0.52,
  M: 0.97,
  W: 1.04,
};

function larguraDaPalavra(palavra: string): number {
  const letras = [...palavra.normalize('NFD').replace(/[\u0300-\u036f]/g, '')];
  return letras.reduce((soma, l) => soma + (LARGURAS[l] ?? (l === l.toUpperCase() ? 0.75 : 0.66)), 0);
}

/**
 * O tamanho do nome por cima da capa: proporcional ao cartaz e menor quando a palavra mais comprida não cabe na
 * largura ("Desempenho" nunca quebra no meio).
 */
function tamanhoDoNome(nome: string, largura: number): number {
  const maior = Math.max(1, ...nome.split(/\s+/).map(larguraDaPalavra));
  return Math.max(11, Math.floor(Math.min(largura * 0.142, (largura - 14) / maior)));
}

/**
 * A arte de um cartaz: o pôster do conteúdo, na proporção exata dele, o nome por cima (a imagem não traz o nome desenhado, como as
 * artes dos filmes), o "Top 10" no canto de cima e o selo preso à borda de baixo, como nos apps de vídeo. No outro canto de
 * cima, para quem está no plano gratuito, o cadeado ou o "Grátis" (semSinal: quem usa já diz isso em volta). O que está
 * impresso nela não cresce com a letra do aparelho: o tamanho é o maior que cabe sem partir uma palavra.
 */
export function ArteDoCartaz({
  titulo: t,
  largura,
  noTop10,
  semCantosEmbaixo,
  semSinal,
}: {
  titulo: Titulo;
  largura: number;
  noTop10?: boolean;
  semCantosEmbaixo?: boolean;
  semSinal?: boolean;
}) {
  const altura = largura / PROPORCAO_DO_CARTAZ;
  const foto = imagemDe(t, 'poster');
  const capa = fonteDaImagem(foto, largura, PROPORCAO_DO_CARTAZ);
  const grande = largura >= GRANDE;
  const [nome] = nomeEmPartes(t.nome);
  const corpo = tamanhoDoNome(nome, largura);
  const alturaDoSelo = t.selo ? (grande ? 28 : 20) : 0;
  return (
    <View
      style={[
        estilos.capa,
        { width: largura, height: altura },
        semCantosEmbaixo && { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
      ]}
    >
      {capa ? (
        <Image
          source={capa}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={focoDa(foto)}
          transition={180}
          recyclingKey={t.id}
          accessible={false}
        />
      ) : null}
      <LinearGradient colors={['rgba(5,14,11,0)', 'rgba(5,14,11,0.9)']} style={estilos.veu} />
      {/* O espaço fica numa View: no navegador, o corte em 4 linhas vazaria para o espaço do próprio texto. */}
      <View style={{ paddingHorizontal: 6, paddingBottom: alturaDoSelo + (grande ? 14 : 8) }}>
        <Text
          style={[estilos.nome, { fontSize: corpo, lineHeight: Math.round(corpo * 1.04) }]}
          numberOfLines={4}
          allowFontScaling={false}
        >
          {nome}
        </Text>
      </View>
      {t.selo ? (
        <View style={estilos.areaDoSelo}>
          <View style={[estilos.selo, grande && estilos.seloGrande]}>
            <Text
              style={[estilos.textoDoSelo, grande && estilos.textoDoSeloGrande]}
              numberOfLines={1}
              allowFontScaling={false}
            >
              {t.selo}
            </Text>
          </View>
        </View>
      ) : null}
      {noTop10 ? (
        <View style={[estilos.top10, grande && estilos.top10Grande]} aria-hidden>
          <Text style={[estilos.textoTop, grande && { fontSize: 9, lineHeight: 10 }]} allowFontScaling={false}>
            TOP
          </Text>
          <Text style={[estilos.numeroTop, grande && { fontSize: 15, lineHeight: 16 }]} allowFontScaling={false}>
            10
          </Text>
        </View>
      ) : null}
      {semSinal ? null : (
        <SeloDoPlano
          titulo={t}
          grande={grande}
          soCadeado={noTop10 && !grande}
          style={[estilos.doPlano, grande && estilos.doPlanoGrande]}
        />
      )}
    </View>
  );
}

/** O nome para o leitor de tela, na ordem do que se vê: o nome, o plano, a duração e o selo. */
function useRotulo(t: Titulo, extra?: string | null): string {
  return [t.nome, useSinal(t)?.falado, duracao(t), t.selo, extra].filter(Boolean).join(', ');
}

const abrir = (t: Titulo) => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } });

/** O cartaz de um conteúdo nas fileiras e nas grades. Toque abre a página do conteúdo. */
export function Cartaz({
  titulo: t,
  largura,
  noTop10,
  semSinal,
}: {
  titulo: Titulo;
  largura?: number;
  noTop10?: boolean;
  semSinal?: boolean;
}) {
  const { cartaz } = useMedidas();
  const rotulo = useRotulo(t);
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityHint="Abre a página do conteúdo"
      onPress={() => abrir(t)}
      style={{ width: largura ?? cartaz }}
    >
      <ArteDoCartaz titulo={t} largura={largura ?? cartaz} noTop10={noTop10} semSinal={semSinal} />
    </Toque>
  );
}

/**
 * O número do Top 10, em partes da largura do cartaz: o espaço à esquerda do cartaz, quanto do número aparece nele e a
 * folga até o próximo. A posição é a dos apps de vídeo (22/12/2026), com o número um pouco maior: ele é alinhado pela
 * esquerda, que aparece sempre inteira, e o que sobra some atrás do cartaz. O "1" da nossa fonte é estreito e o "10"
 * é largo.
 */
const NUMERO_DO_TOP = { espaco: 0.37, visivel: 0.35 };
const NUMERO_UM = { espaco: 0.37, visivel: 0.2 };
const NUMERO_DEZ = { espaco: 0.64, visivel: 0.62 };
export const FOLGA_DO_TOP = 0.165;
/** O branco que a fonte deixa antes de cada algarismo, em partes do corpo da letra. */
const BRANCO_DA_FONTE = 0.025;

/** O cartaz numerado (o Top 10 e a ordem que o painel escolheu): o número grande, só o contorno, saindo de trás do cartaz pelo lado esquerdo. */
export function CartazNumerado({ titulo: t, posicao }: { titulo: Titulo; posicao: number }) {
  const { cartaz, alturaDoCartaz } = useMedidas();
  const medida = posicao >= 10 ? NUMERO_DEZ : posicao === 1 ? NUMERO_UM : NUMERO_DO_TOP;
  const espaco = cartaz * medida.espaco;
  const corpo = alturaDoCartaz * 0.68;
  const rotulo = useRotulo(t);
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={`${posicao}º: ${rotulo}`}
      accessibilityHint="Abre a página do conteúdo"
      onPress={() => abrir(t)}
      style={{ width: espaco + cartaz, height: alturaDoCartaz }}
    >
      <View style={estilos.numero} aria-hidden>
        <Svg width={espaco + cartaz * 0.35} height={alturaDoCartaz}>
          <TextoSvg
            x={espaco - cartaz * medida.visivel - corpo * BRANCO_DA_FONTE}
            y={alturaDoCartaz - 5}
            textAnchor="start"
            fontFamily={fonte.display}
            fontSize={corpo}
            letterSpacing={posicao >= 10 ? -cartaz * 0.06 : 0}
            fill={cor.camada}
            stroke={cor.texto}
            strokeWidth={1.25}
          >
            {String(posicao)}
          </TextoSvg>
        </Svg>
      </View>
      <View style={{ marginLeft: espaco }}>
        <ArteDoCartaz titulo={t} largura={cartaz} />
      </View>
    </Toque>
  );
}

/**
 * O cartaz do "Continuar assistindo": tocar na capa já continua de onde parou; embaixo, a barra do quanto foi visto,
 * o "i" que abre a página do conteúdo e os três pontos com o resto (Minha lista, avaliar, tirar da fileira). Se o plano que
 * abria o conteúdo acabou, o cadeado fica no lugar do play, e o toque mostra o que volta a abrir.
 */
export function CartazParaContinuar({
  titulo: t,
  fracao,
  noTop10,
  aoMenu,
}: {
  titulo: Titulo;
  fracao: number;
  noTop10?: boolean;
  aoMenu: () => void;
}) {
  const { cartaz, alturaDoCartaz } = useMedidas();
  const grande = cartaz >= GRANDE;
  const visto = `${Math.round(fracao * 100)}% visto`;
  const rotulo = useRotulo(t, visto);
  const plano = usePlano();
  const fechado = !!t.bloqueado;
  return (
    <View style={[estilos.continuar, { width: cartaz }]}>
      <Toque
        accessibilityRole="button"
        accessibilityLabel={fechado ? [t.nome, oQueNaoAbre(plano), visto].join(', ') : `Continuar ${rotulo}`}
        accessibilityHint={fechado ? oQueOToqueMostra(plano) : 'Continua de onde você parou'}
        onPress={() => (fechado ? mostrarPlano(t) : router.push({ pathname: '/assistir/[id]', params: { id: t.id } }))}
      >
        <ArteDoCartaz titulo={t} largura={cartaz} noTop10={noTop10} semCantosEmbaixo semSinal />
        <View style={[estilos.centro, { paddingBottom: alturaDoCartaz * 0.24 }]} pointerEvents="none">
          {fechado && plano ? (
            <Cadeado tamanho={grande ? 52 : 42} />
          ) : (
            <View style={[estilos.play, grande && estilos.playGrande, fechado && estilos.semPlay]}>
              <Icone nome={fechado ? 'trancado' : 'play'} tamanho={grande ? 22 : 18} cheio />
            </View>
          )}
        </View>
      </Toque>
      <BarraDeProgresso fracao={fracao} style={estilos.barra} />
      <View style={estilos.pe}>
        <Toque
          accessibilityRole="button"
          accessibilityLabel={`Informações de ${t.nome}`}
          hitSlop={{ top: 4, bottom: 8 }}
          onPress={() => abrir(t)}
          style={estilos.botaoDoPe}
        >
          <Icone nome="info" tamanho={24} />
        </Toque>
        <View style={estilos.divisa} />
        <Toque
          accessibilityRole="button"
          accessibilityLabel={`Mais opções de ${t.nome}`}
          hitSlop={{ top: 4, bottom: 8 }}
          onPress={() => {
            tocar();
            aoMenu();
          }}
          style={estilos.botaoDoPe}
        >
          <Icone nome="maisOpcoes" tamanho={24} negrito />
        </Toque>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  capa: { borderRadius: raio.cartaz, overflow: 'hidden', backgroundColor: cor.camada2, justifyContent: 'flex-end' },
  veu: { position: 'absolute', left: 0, right: 0, bottom: 0, top: '40%' },
  nome: {
    fontFamily: fonte.display,
    color: cor.texto,
    letterSpacing: -0.2,
    textAlign: 'center',
    textShadowColor: 'rgba(5, 14, 11, 0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  areaDoSelo: { position: 'absolute', left: 4, right: 4, bottom: 0, alignItems: 'center' },
  selo: {
    maxWidth: '100%',
    minHeight: 20,
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    backgroundColor: cor.destaque,
  },
  seloGrande: { minHeight: 28, paddingHorizontal: 10 },
  textoDoSelo: {
    fontFamily: fonte.textoNegrito,
    fontSize: 11,
    lineHeight: 14,
    color: cor.sobreDestaque,
    textAlign: 'center',
  },
  textoDoSeloGrande: { fontSize: 15, lineHeight: 19 },
  top10: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 21,
    paddingVertical: 3,
    alignItems: 'center',
    backgroundColor: cor.destaque,
    borderBottomRightRadius: 5,
  },
  top10Grande: { width: 27, paddingVertical: 4 },
  textoTop: { fontFamily: fonte.textoNegrito, fontSize: 7, lineHeight: 8, color: cor.sobreDestaque },
  numeroTop: { fontFamily: fonte.display, fontSize: 12, lineHeight: 13, color: cor.sobreDestaque },
  doPlano: { position: 'absolute', top: 5, right: 5 },
  doPlanoGrande: { top: 8, right: 8 },
  numero: { position: 'absolute', left: 0, bottom: 0 },
  continuar: { backgroundColor: cor.camada, borderRadius: raio.cartaz, overflow: 'hidden' },
  centro: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  play: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: cor.texto,
    backgroundColor: 'rgba(5, 14, 11, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 2,
  },
  playGrande: { width: 48, height: 48, borderRadius: 24 },
  semPlay: { paddingLeft: 0 },
  barra: { height: 4, marginHorizontal: 6, marginTop: 6 },
  pe: { flexDirection: 'row', alignItems: 'center', height: 40 },
  botaoDoPe: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center' },
  divisa: { width: 1, height: 18, backgroundColor: cor.linhaForte },
});
