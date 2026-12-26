import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SITE } from '@/api/cliente';
import { convidarParaOPush } from '@/api/push';
import { disponivel, duracao, nomeDaCategoria, type Categoria, type Titulo } from '@/dominio/catalogo';
import type { ClipeDaFila } from '@/dominio/clipes';
import { useEstado } from '@/dominio/estado';
import { formatarTempo } from '@/dominio/formatos';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';

import { Botao, BotaoDeIcone, Texto, tocar, Toque } from './base';
import { useCompartilhar } from './compartilhar';
import { Icone } from './icones';
import { ALTURA_DA_BARRA, FOLGA_DA_BARRA, LARGURA_DO_TABLET } from './medidas';
import { cor, esp, fonte, tipo } from './tema';
import { VideoDoVimeo, type ComandoDoPlayer, type ControleDoVideo, type EventoDoPlayer } from './video-do-vimeo';

/** O clipe é em pé: 9 de largura para 16 de altura. */
const PROPORCAO = 9 / 16;
/** Sem o vídeo na tela depois disso, a pessoa vê o aviso e o "Tentar de novo". */
const ESPERA_DO_VIDEO = 15_000;
/** Enquanto o dedo arrasta a barra, o vídeo acompanha neste passo (cada pulo é um pedido ao Vimeo). */
const PASSO_DO_ARRASTO = 150;
const ALTURA_DO_TEMPO = 36;

export interface PropsDoClipe {
  item: ClipeDaFila;
  /** O clipe na tela; os outros ficam prontos, parados no primeiro quadro. */
  ativo: boolean;
  /** Se esta vaga já carrega o vídeo (o anterior, o atual e o próximo) ou só mostra a imagem. */
  comVideo: boolean;
  tocando: boolean;
  /** A pessoa parou o clipe (ou pediu menos movimento no aparelho): o play aparece no meio. */
  pausado: boolean;
  comSom: boolean;
  largura: number;
  altura: number;
  categorias: readonly Categoria[];
  aoTocarNoVideo: () => void;
  /** O aparelho não deixou o vídeo tocar sozinho. */
  aoRecusar: () => void;
  aoTrocarSom: () => void;
  aoMudarDeClipe: (passo: 1 | -1) => void;
}

/**
 * Uma das três vagas da tela Clipes, que se revezam entre os clipes da fila: o vídeo em pé enchendo a altura (nos
 * celulares compridos as laterais ficam de fora; no tablet sobra um vão preto de cada lado) e, por cima, o nome, os
 * temas e a frase, os botões do som, da Minha lista e de compartilhar, o círculo que abre o conteúdo e a barra do
 * tempo. A imagem do clipe fica por cima do vídeo até ele aparecer de verdade: ninguém vê um quadro preto.
 */
export function VagaDoClipe({
  item,
  ativo,
  comVideo,
  tocando,
  pausado,
  comSom,
  largura,
  altura,
  categorias,
  aoTocarNoVideo,
  aoRecusar,
  aoTrocarSom,
  aoMudarDeClipe,
}: PropsDoClipe) {
  const { id, clipe, titulo: t } = item;
  const margens = useSafeAreaInsets();
  const video = useRef<ControleDoVideo>(null);
  const [tentativa, setTentativa] = useState(0);
  /** O clipe cujo vídeo já está na tela, e o que não carregou. */
  const [noAr, setNoAr] = useState<string | null>(null);
  const [falhou, setFalhou] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const segurando = useRef(false);
  const fracao = useSharedValue(0);

  const comando: ComandoDoPlayer = {
    tipo: 'clipe',
    v: clipe.video.vimeo ?? '',
    h: clipe.video.hash ?? '',
    tocar: tocando,
    ligado: comSom,
    voltar: !ativo,
  };
  const mandar = () => video.current?.enviar(comando);
  const mudou = useEffectEvent(mandar);
  useEffect(() => mudou(), [id, tocando, comSom, ativo]);
  useEffect(() => fracao.set(0), [id, fracao]);

  const naTela = noAr === id;
  const semVideo = falhou === id;
  const esperando = ativo && tocando && !naTela && !semVideo;
  useEffect(() => {
    if (!esperando) return;
    const relogio = setTimeout(() => setFalhou(id), ESPERA_DO_VIDEO);
    return () => clearTimeout(relogio);
  }, [esperando, id]);

  function aoEvento(e: EventoDoPlayer) {
    // A página acabou de abrir (ou o vídeo ficou pronto): a vez deste clipe pode ter mudado enquanto isso.
    if (e.tipo === 'pagina') mandar();
    if (e.video && e.video !== clipe.video.vimeo) return;
    if (e.tipo === 'pronto') mandar();
    else if (e.tipo === 'tempo') {
      setNoAr(id);
      setFalhou(null);
      if (segurando.current || !e.duracao) return;
      const agora = Math.min(1, (e.segundos ?? 0) / e.duracao);
      // Recomeçou: a barra volta direto. Senão, desliza até o próximo aviso, que vem 4 vezes por segundo.
      fracao.set(agora < fracao.get() ? agora : withTiming(agora, { duration: 260, easing: Easing.linear }));
    } else if (e.tipo === 'pausado' && e.recusado && ativo) aoRecusar();
    // O que ainda não é a vez tenta de novo quando ela chegar (o comando seguinte abre o vídeo outra vez).
    else if (e.tipo === 'erro' && ativo) setFalhou(id);
  }

  const larguraDoVideo = Math.round(altura * PROPORCAO);
  const quadro = { width: larguraDoVideo, height: altura, left: Math.round((largura - larguraDoVideo) / 2) };
  // No tablet deitado o vídeo é uma coluna no meio: os textos e os botões ficam dentro dela, e não nas pontas da tela.
  // No celular deitado a coluna do vídeo é estreita demais para eles: aí passam um pouco dela.
  const coluna = largura > altura ? Math.min(largura, larguraDoVideo >= 400 ? larguraDoVideo : 480) : largura;
  const embaixo = margens.bottom + FOLGA_DA_BARRA + ALTURA_DA_BARRA;

  return (
    <View
      style={[StyleSheet.absoluteFill, estilos.vaga]}
      aria-hidden={!ativo}
      importantForAccessibility={ativo ? 'auto' : 'no-hide-descendants'}
    >
      <View style={[estilos.quadro, quadro]}>
        {comVideo ? (
          <VideoDoClipe
            key={tentativa}
            ref={video}
            v={clipe.video.vimeo ?? ''}
            h={clipe.video.hash ?? ''}
            parado={!tocando}
            aoEvento={aoEvento}
          />
        ) : null}
        {naTela && comVideo ? null : (
          <Animated.View key={id} exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, estilos.imagem]}>
            <ImagemDoClipe miniatura={clipe.miniatura ?? null} titulo={t} largura={larguraDoVideo} />
          </Animated.View>
        )}
      </View>

      <Toque
        style={estilos.toque}
        onPress={aoTocarNoVideo}
        accessibilityRole="button"
        accessibilityLabel={`Clipe de ${t.nome}, ${clipe.segundos} segundos`}
        accessibilityHint={pausado ? 'Toca o clipe' : 'Para o clipe'}
        accessibilityActions={[
          { name: 'activate', label: pausado ? 'Tocar' : 'Parar' },
          { name: 'proximo', label: 'Próximo clipe' },
          { name: 'anterior', label: 'Clipe anterior' },
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'activate') aoTocarNoVideo();
          else aoMudarDeClipe(e.nativeEvent.actionName === 'proximo' ? 1 : -1);
        }}
      />

      {esperando ? (
        <Animated.View entering={FadeIn.delay(900)} style={estilos.centro} pointerEvents="none">
          <ActivityIndicator size="large" color={cor.texto} />
        </Animated.View>
      ) : null}
      {pausado && ativo && !arrastando && !semVideo ? (
        <Animated.View
          entering={FadeIn.duration(140)}
          exiting={FadeOut.duration(140)}
          style={[estilos.centro, estilos.escurecido]}
          pointerEvents="none"
        >
          <Icone nome="play" tamanho={76} cheio />
        </Animated.View>
      ) : null}
      {semVideo ? (
        <View style={[estilos.centro, estilos.escurecido, { gap: esp.md }]} pointerEvents="box-none">
          <Texto style={estilos.falha}>O clipe não carregou. Confira a internet e tente de novo.</Texto>
          <Botao
            rotulo="Tentar de novo"
            icone="tentarDeNovo"
            tipo="secundario"
            aoTocar={() => {
              setNoAr(null);
              setFalhou(null);
              setTentativa((n) => n + 1);
            }}
          />
        </View>
      ) : null}

      <PorCima key={id} ativo={ativo}>
        <LinearGradient
          colors={['rgba(5,14,11,0.5)', 'rgba(5,14,11,0)']}
          style={[estilos.sombraDeCima, { height: margens.top + 48 }]}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['rgba(5,14,11,0)', 'rgba(5,14,11,0.55)', 'rgba(5,14,11,0.88)']}
          locations={[0, 0.5, 1]}
          style={[estilos.sombraDeBaixo, { height: embaixo + 260 }]}
          pointerEvents="none"
        />
        <View style={[estilos.coluna, { width: coluna, bottom: embaixo }]} pointerEvents="box-none">
          {arrastando ? null : (
            <View style={estilos.linha} pointerEvents="box-none">
              <Textos titulo={t} frase={clipe.frase} categorias={categorias} largura={coluna} />
              <Acoes titulo={t} comSom={comSom} aoTrocarSom={aoTrocarSom} tablet={largura >= LARGURA_DO_TABLET} />
            </View>
          )}
          <TempoDoClipe
            fracao={fracao}
            segundos={clipe.segundos}
            arrastando={arrastando}
            aoSegurar={() => {
              segurando.current = true;
              setArrastando(true);
              video.current?.enviar({ tipo: 'pause' });
            }}
            aoIr={(segundos) => video.current?.enviar({ tipo: 'ir', segundos })}
            aoSoltar={() => {
              segurando.current = false;
              setArrastando(false);
              if (tocando) video.current?.enviar({ tipo: 'play' });
            }}
          />
        </View>
      </PorCima>
    </View>
  );
}

/** Quantas vezes a imagem que falhou é pedida de novo, e de quanto em quanto tempo. */
const TENTATIVAS_DA_IMAGEM = 3;
const ESPERA_DA_IMAGEM = 2500;

/**
 * A imagem do clipe enquanto o vídeo não aparece. Por baixo, a capa do conteúdo desfocada, que o app quase sempre já
 * tem (é a do círculo): numa internet lenta, a tela nunca fica vazia. Primeiro entra a versão leve, depois a nítida.
 */
function ImagemDoClipe({
  miniatura,
  titulo: t,
  largura,
}: {
  miniatura: string | null;
  titulo: Titulo;
  largura: number;
}) {
  const [tentativa, setTentativa] = useState(0);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    if (!falhou || tentativa >= TENTATIVAS_DA_IMAGEM) return;
    const relogio = setTimeout(() => {
      setFalhou(false);
      setTentativa((n) => n + 1);
    }, ESPERA_DA_IMAGEM);
    return () => clearTimeout(relogio);
  }, [falhou, tentativa]);

  const nitida = fonteDaImagem(miniatura, largura);
  const fundo = nitida ? fonteDaImagem(t.foto, 92, 1) : fonteDaImagem(t.foto, largura, PROPORCAO);
  return (
    <>
      {fundo ? (
        <Image
          source={fundo}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={focoDa(t.foto)}
          blurRadius={nitida ? 24 : 0}
          accessible={false}
        />
      ) : null}
      {nitida ? (
        <Image
          key={tentativa}
          source={nitida}
          placeholder={fonteDaImagem(miniatura, 1)}
          placeholderContentFit="cover"
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          priority="high"
          onError={() => setFalhou(true)}
          accessible={false}
        />
      ) : null}
    </>
  );
}

/**
 * A página do player com o clipe de quando ela abriu. Os seguintes chegam por comando ("clipe"), na mesma página:
 * recarregar a cada troca custaria um quadro preto e a memória de outra página.
 */
function VideoDoClipe({
  v,
  h,
  parado,
  aoEvento,
  ref,
}: {
  v: string;
  h: string;
  parado: boolean;
  aoEvento: (e: EventoDoPlayer) => void;
  ref: React.Ref<ControleDoVideo>;
}) {
  const [endereco] = useState(
    () =>
      `${SITE}/player-do-app.html#${new URLSearchParams({
        v,
        ...(h ? { h } : {}),
        clipe: '1',
        ...(parado ? { parado: '1' } : {}),
      })}`,
  );
  return <VideoDoVimeo ref={ref} endereco={endereco} aoEvento={aoEvento} />;
}

/** O que fica por cima do vídeo: aparece quando o clipe chega e sai com ele, só depois de ele ter saído da tela. */
function PorCima({ ativo, children }: { ativo: boolean; children: React.ReactNode }) {
  const opacidade = useSharedValue(0);
  useEffect(() => {
    opacidade.set(ativo ? withTiming(1, { duration: 220 }) : withDelay(450, withTiming(0, { duration: 0 })));
  }, [ativo, opacidade]);
  const estilo = useAnimatedStyle(() => ({ opacity: opacidade.get() }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, estilo]} pointerEvents={ativo ? 'box-none' : 'none'}>
      {children}
    </Animated.View>
  );
}

const abrir = (t: Titulo) => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } });

/** O nome (que abre o conteúdo), os temas e a frase numa linha só, que "mais" abre inteira ali mesmo. */
function Textos({
  titulo: t,
  frase,
  categorias,
  largura,
}: {
  titulo: Titulo;
  frase: string;
  categorias: readonly Categoria[];
  largura: number;
}) {
  const [aberto, setAberto] = useState(false);
  const texto = frase || t.resumo;
  // O celular não diz se o texto foi cortado: a conta é pela largura média da letra.
  const corta = texto.length * 7.6 > largura - 130;
  const informacoes = [
    nomeDaCategoria(t, categorias),
    ...t.temas.slice(0, 2),
    disponivel(t) ? duracao(t) : t.estreia ? `Estreia em ${t.estreia}` : 'Em breve',
  ];
  return (
    <View style={estilos.textos} pointerEvents="box-none">
      <Toque accessibilityRole="link" accessibilityLabel={`Abrir ${t.nome}`} onPress={() => abrir(t)} hitSlop={6}>
        <Text style={[tipo.titulo, estilos.sombra]} numberOfLines={2}>
          {t.nome}
        </Text>
      </Toque>
      <Text style={[estilos.informacoes, estilos.sombra]} numberOfLines={aberto ? undefined : 1}>
        {informacoes.join('  •  ')}
      </Text>
      <Toque
        accessibilityRole={corta ? 'button' : 'text'}
        accessibilityState={corta ? { expanded: aberto } : undefined}
        accessibilityLabel={texto}
        disabled={!corta}
        onPress={() => setAberto((a) => !a)}
        hitSlop={{ top: 6, bottom: 14 }}
        style={estilos.linhaDaFrase}
      >
        <Text style={[estilos.frase, estilos.sombra]} numberOfLines={aberto ? 12 : 1}>
          {texto}
        </Text>
        {corta && !aberto ? <Text style={[estilos.mais, estilos.sombra]}>mais</Text> : null}
      </Toque>
    </View>
  );
}

/** A coluna da direita: o som, a Minha lista (ou o aviso da estreia), o compartilhar e o círculo do conteúdo. */
function Acoes({
  titulo: t,
  comSom,
  aoTrocarSom,
  tablet,
}: {
  titulo: Titulo;
  comSom: boolean;
  aoTrocarSom: () => void;
  tablet: boolean;
}) {
  const naLista = useEstado((e) => e.dados.lista.includes(t.id));
  const comLembrete = useEstado((e) => e.dados.lembretes.includes(t.id));
  const alternarLista = useEstado((e) => e.alternarLista);
  const alternarLembrete = useEstado((e) => e.alternarLembrete);
  const compartilhar = useCompartilhar();
  const lado = tablet ? 92 : 68;
  const capa = fonteDaImagem(t.foto, lado, 1);
  return (
    <View style={estilos.acoes} pointerEvents="box-none">
      <BotaoDeIcone
        icone={comSom ? 'comSom' : 'semSom'}
        rotulo={comSom ? 'Tirar o som' : 'Ligar o som'}
        fundo={FUNDO_DO_BOTAO}
        aoTocar={aoTrocarSom}
      />
      {disponivel(t) ? (
        <BotaoDeIcone
          icone={naLista ? 'check' : 'mais'}
          rotulo={naLista ? 'Tirar da Minha lista' : 'Pôr na Minha lista'}
          fundo={FUNDO_DO_BOTAO}
          aoTocar={() => {
            tocar();
            alternarLista(t.id);
          }}
        />
      ) : (
        <BotaoDeIcone
          icone={comLembrete ? 'check' : 'sino'}
          rotulo={comLembrete ? 'Você vai ser avisado da estreia. Tirar o aviso' : 'Me avise na estreia'}
          fundo={FUNDO_DO_BOTAO}
          aoTocar={() => {
            tocar();
            alternarLembrete(t.id);
            if (!comLembrete) convidarParaOPush('lembrete');
          }}
        />
      )}
      <BotaoDeIcone icone="compartilhar" rotulo="Compartilhar" fundo={FUNDO_DO_BOTAO} aoTocar={() => compartilhar(t)} />
      <Toque
        accessibilityRole="link"
        accessibilityLabel={`Ver ${t.nome}`}
        onPress={() => abrir(t)}
        style={[estilos.circulo, { width: lado, height: lado, borderRadius: lado / 2 }]}
      >
        {capa ? (
          <Image source={capa} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={focoDa(t.foto)} />
        ) : (
          <Icone nome="play" tamanho={26} cheio />
        )}
      </Toque>
    </View>
  );
}

/**
 * A barra do tempo, fina, com a duração à direita. Arrastar leva o clipe junto: o vídeo mostra o ponto debaixo do dedo
 * (com o tempo num balão) e o resto da tela some até soltar.
 */
function TempoDoClipe({
  fracao,
  segundos,
  arrastando,
  aoSegurar,
  aoIr,
  aoSoltar,
}: {
  fracao: SharedValue<number>;
  segundos: number;
  arrastando: boolean;
  aoSegurar: () => void;
  aoIr: (segundos: number) => void;
  aoSoltar: () => void;
}) {
  const [largura, setLargura] = useState(1);
  const [ponto, setPonto] = useState(0);
  const inicio = useRef({ x: 0, pagina: 0 });
  const ultimo = useRef(0);

  function levarPara(x: number, fim = false) {
    const f = Math.max(0, Math.min(1, x / largura));
    fracao.set(f);
    setPonto(f);
    const agora = Date.now();
    if (!fim && agora - ultimo.current < PASSO_DO_ARRASTO) return;
    ultimo.current = agora;
    aoIr(f * segundos);
  }
  const ondeEsta = (e: GestureResponderEvent) => inicio.current.x + (e.nativeEvent.pageX - inicio.current.pagina);

  const cheio = useAnimatedStyle(() => ({ width: `${fracao.get() * 100}%` }));
  const bolinha = useAnimatedStyle(() => ({ left: `${fracao.get() * 100}%` }));
  return (
    <View style={estilos.tempo}>
      <View
        style={estilos.areaDoTempo}
        onLayout={(e) => setLargura(e.nativeEvent.layout.width || 1)}
        accessibilityRole="adjustable"
        accessibilityLabel="Tempo do clipe"
        accessibilityValue={{ text: formatarTempo(segundos) }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          inicio.current = { x: e.nativeEvent.locationX, pagina: e.nativeEvent.pageX };
          aoSegurar();
          levarPara(inicio.current.x);
        }}
        onResponderMove={(e) => levarPara(ondeEsta(e))}
        onResponderRelease={(e) => {
          levarPara(ondeEsta(e), true);
          aoSoltar();
        }}
        onResponderTerminate={aoSoltar}
      >
        <View style={[estilos.trilho, arrastando && estilos.trilhoGrosso]} pointerEvents="none">
          <Animated.View style={[estilos.cheio, cheio]} />
        </View>
        <Animated.View style={[estilos.bolinha, arrastando && estilos.bolinhaGrande, bolinha]} pointerEvents="none" />
        {arrastando ? (
          <View
            style={[estilos.balao, { left: Math.max(0, Math.min(largura - 72, ponto * largura - 36)) }]}
            pointerEvents="none"
          >
            <Text style={estilos.textoDoBalao}>{formatarTempo(ponto * segundos)}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[estilos.duracao, estilos.sombra]}>{formatarTempo(segundos)}</Text>
    </View>
  );
}

const FUNDO_DO_BOTAO = 'rgba(38, 54, 48, 0.62)';

const estilos = StyleSheet.create({
  vaga: { overflow: 'hidden', backgroundColor: '#000' },
  quadro: { position: 'absolute', top: 0, overflow: 'hidden', backgroundColor: '#000' },
  imagem: { backgroundColor: cor.fundo },
  toque: { ...StyleSheet.absoluteFill },
  centro: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  escurecido: { backgroundColor: 'rgba(5, 14, 11, 0.32)' },
  falha: { color: cor.texto, textAlign: 'center', maxWidth: 280 },
  sombraDeCima: { position: 'absolute', top: 0, left: 0, right: 0 },
  sombraDeBaixo: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  coluna: { position: 'absolute', alignSelf: 'center', paddingHorizontal: esp.md },
  linha: { flexDirection: 'row', alignItems: 'flex-end', gap: esp.md, paddingBottom: esp.xxs },
  textos: { flex: 1, gap: 6, paddingBottom: esp.xxs },
  sombra: { textShadowColor: 'rgba(0, 0, 0, 0.55)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 },
  informacoes: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto },
  linhaDaFrase: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  frase: { flexShrink: 1, fontFamily: fonte.texto, fontSize: 15, lineHeight: 21, color: cor.texto },
  mais: { fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 21, color: cor.texto },
  acoes: { alignItems: 'center', gap: esp.sm },
  circulo: {
    marginTop: esp.xxs,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: cor.texto,
    backgroundColor: cor.camada2,
  },
  tempo: { flexDirection: 'row', alignItems: 'center', gap: esp.sm, height: ALTURA_DO_TEMPO },
  areaDoTempo: { flex: 1, height: ALTURA_DO_TEMPO, justifyContent: 'center' },
  trilho: { height: 2, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(237, 242, 239, 0.36)' },
  trilhoGrosso: { height: 4 },
  cheio: { height: '100%', backgroundColor: cor.texto },
  bolinha: {
    position: 'absolute',
    top: ALTURA_DO_TEMPO / 2 - 4,
    width: 8,
    height: 8,
    marginLeft: -4,
    borderRadius: 4,
    backgroundColor: cor.texto,
  },
  bolinhaGrande: { top: ALTURA_DO_TEMPO / 2 - 9, width: 18, height: 18, marginLeft: -9, borderRadius: 9 },
  balao: {
    position: 'absolute',
    bottom: ALTURA_DO_TEMPO + 6,
    width: 72,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(5, 14, 11, 0.82)',
  },
  textoDoBalao: { fontFamily: fonte.textoNegrito, fontSize: 17, lineHeight: 22, color: cor.texto },
  duracao: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto },
});
