import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useIsFocused, useLocalSearchParams, useNavigation } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  type GestureResponderEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SITE } from '@/api/cliente';
import { useCatalogo } from '@/api/consultas';
import { aulasDe, moduloDa, rotuloDaAula, umVideoSo, type Aula, type Titulo } from '@/dominio/catalogo';
import { passouCom, useEstado } from '@/dominio/estado';
import { formatarTempo } from '@/dominio/formatos';
import { sobreAAula } from '@/dominio/suporte';
import * as uso from '@/dominio/uso';
import { BarraDeProgresso, Botao, BotaoDeIcone, Falha, Texto, Toque } from '@/ui/base';
import { useCompartilhando, useCompartilhar } from '@/ui/compartilhar';
import { deitarTela, liberarGiro } from '@/ui/giro';
import { Icone } from '@/ui/icones';
import { pegarPonto } from '@/ui/ponto-do-video';
import { cor, esp, fonte, raio } from '@/ui/tema';
import { VideoDoVimeo, type ControleDoVideo, type EventoDoPlayer } from '@/ui/video-do-vimeo';

/** De quanto em quanto tempo o ponto onde a pessoa está vai para a conta (como no site). */
const GUARDAR_A_CADA = 15;
/** Os controles somem sozinhos depois deste tempo, com o vídeo tocando. */
const ESCONDER_EM = 4000;
/** As velocidades do player (as dos apps de vídeo e a dobrada, comum em cursos). */
const VELOCIDADES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const nomeDaVelocidade = (v: number) => `${String(v).replace('.', ',')}x`;
/** A contagem da próxima aula, no fim de uma aula. */
const PROXIMA_EM = 8;

export default function Assistir() {
  // em: o ponto do vídeo, em segundos (o "aos 02:14" de uma pergunta).
  const { id, aula: pedida, em } = useLocalSearchParams<{ id: string; aula?: string; em?: string }>();
  const { titulo, isPending, isError, error, refetch } = useCatalogo();
  const t = titulo(id);
  useTelaDeitada();

  if (!t) {
    return (
      <View style={[estilos.tela, { justifyContent: 'center' }]}>
        <SemBarraDoSistema />
        {isPending ? (
          <ActivityIndicator color={cor.texto} size="large" />
        ) : (
          <Falha
            mensagem={isError ? error.message : 'Este conteúdo não está mais no app.'}
            aoTentar={isError ? () => void refetch() : undefined}
          />
        )}
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={sair} style={estilos.voltarSolto} />
      </View>
    );
  }
  const aulas = aulasDe(t);
  const doProgresso = useEstado.getState().dados.progresso[t.id]?.aula;
  const inicial = aulas.find((a) => a.id === pedida) ?? aulas.find((a) => a.id === doProgresso) ?? aulas[0];
  if (!inicial) {
    return (
      <View style={[estilos.tela, { justifyContent: 'center' }]}>
        <Falha mensagem="Este conteúdo ainda não tem aulas." />
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={sair} style={estilos.voltarSolto} />
      </View>
    );
  }
  const ponto = em && inicial.id === pedida ? Math.max(0, Math.floor(Number(em) || 0)) : null;
  return <Sala titulo={t} aulaInicial={inicial} ponto={ponto} />;
}

function sair() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * O player ocupa a tela deitada; ao sair, ou com as perguntas da aula ou a folha de compartilhar abertas por cima, o
 * celular volta a ficar em pé e o tablet, a girar livre.
 */
function useTelaDeitada() {
  const comFolha = useCompartilhando((e) => e.aberta);
  useFocusEffect(
    useCallback(() => {
      if (comFolha) return;
      deitarTela();
      return liberarGiro;
    }, [comFolha]),
  );
}

/** A hora e a bateria só somem com o player na frente: a conversa ou as perguntas abertas por cima dele as mostram. */
function SemBarraDoSistema() {
  return useIsFocused() ? <StatusBar hidden /> : null;
}

type Fim = { tipo: 'proxima'; aula: Aula; avaliacao: number | null } | { tipo: 'concluiu'; avaliacao: number | null };

/**
 * A sala do player: o vídeo da aula, os controles por cima (como nos apps de vídeo: voltar, nome da aula, voltar e
 * avançar 10 segundos, play e pausa, a barra do tempo, compartilhar, as aulas e a próxima aula) e o fim da aula, com a
 * próxima começando sozinha. Guarda onde a pessoa parou a cada 15 segundos, ao pausar, ao trocar de aula e ao sair.
 */
function Sala({ titulo: t, aulaInicial, ponto }: { titulo: Titulo; aulaInicial: Aula; ponto: number | null }) {
  const margens = useSafeAreaInsets();
  const salvarProgresso = useEstado((e) => e.salvarProgresso);
  const [aula, setAula] = useState(aulaInicial);
  const [tocando, setTocando] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [tempo, setTempo] = useState(0);
  const [duracao, setDuracao] = useState(0);
  const [visiveis, setVisiveis] = useState(true);
  const [falha, setFalha] = useState<string | null>(null);
  const [fim, setFim] = useState<Fim | null>(null);
  const [painelDeAulas, setPainelDeAulas] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [velocidade, setVelocidade] = useState(1);
  const [mudaVelocidade, setMudaVelocidade] = useState(false);
  const [escolhendoVelocidade, setEscolhendoVelocidade] = useState(false);

  const video = useRef<ControleDoVideo>(null);
  const tempoRef = useRef(0);
  const duracaoRef = useRef(0);
  const tocandoRef = useRef(false);
  const ultimoGuardado = useRef(0);
  const acabou = useRef(false);

  const aulas = aulasDe(t);
  const indice = aulas.findIndex((a) => a.id === aula.id);
  const proxima = indice >= 0 ? aulas[indice + 1] : undefined;
  const rotulo = umVideoSo(t) ? t.nome : `${rotuloDaAula(t, aula)} · ${aula.nome}`;

  const [inicio] = useState(() => {
    if (ponto !== null) return ponto;
    const p = useEstado.getState().dados.progresso[t.id];
    return p && p.aula === aulaInicial.id ? p.segundos : 0;
  });
  const [inicioDaAula, setInicioDaAula] = useState(inicio);
  const endereco = aula.video?.vimeo
    ? `${SITE}/player-do-app.html#${new URLSearchParams({
        v: aula.video.vimeo,
        ...(aula.video.hash ? { h: aula.video.hash } : {}),
        t: String(Math.floor(inicioDaAula)),
      })}`
    : null;

  function guardar(fechou = false) {
    const d = duracaoRef.current;
    if (!d || acabou.current) return;
    // O vídeo não andou desde a última vez (ficou parado aberto): não passa por cima do que outro aparelho guardou.
    if (!fechou && tempoRef.current === ultimoGuardado.current) return;
    ultimoGuardado.current = tempoRef.current;
    salvarProgresso(t, aula.id, fechou ? d : tempoRef.current, d);
  }

  // Ao trocar de aula e ao sair: o tempo assistido vai para o painel e onde parou vai para a conta.
  // A função da aula que está saindo (atualizada depois de cada render, não durante).
  const guardarRef = useRef(guardar);
  useEffect(() => {
    guardarRef.current = guardar;
  });
  useEffect(
    () => () => {
      uso.parou();
      guardarRef.current();
    },
    [aula.id],
  );

  // O app foi para o fundo (atendeu uma ligação, trocou de app): pausa, como nos apps de vídeo.
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active') video.current?.enviar({ tipo: 'pause' });
    });
    return () => assinatura.remove();
  }, []);

  /** As perguntas da aula, em pé, por cima do player: o vídeo pausa e espera. */
  const navegacao = useNavigation();
  const continuaAoVoltar = useRef(false);
  function abrirPerguntas() {
    continuaAoVoltar.current = tocandoRef.current;
    video.current?.enviar({ tipo: 'pause' });
    router.push({
      pathname: '/perguntas/[id]',
      params: { id: t.id, aula: aula.id, em: String(Math.floor(tempoRef.current)), doPlayer: '1' },
    });
  }

  /** Um problema com o vídeo: o Suporte abre sabendo qual é a aula e em que minuto. */
  function relatar() {
    continuaAoVoltar.current = tocandoRef.current;
    video.current?.enviar({ tipo: 'pause' });
    router.push(sobreAAula(t.id, aula.id, tempoRef.current));
  }
  // Voltou das perguntas: vai ao ponto pedido (o "aos 02:14") e continua, se estava tocando.
  const irParaRef = useRef(irPara);
  useEffect(() => {
    irParaRef.current = irPara;
  });
  useFocusEffect(
    useCallback(() => {
      const pedido = pegarPonto();
      if (pedido !== null) irParaRef.current(pedido);
      if (pedido !== null || continuaAoVoltar.current) video.current?.enviar({ tipo: 'play' });
      continuaAoVoltar.current = false;
      return () => {
        // Outra tela entrou por cima (o "Ver" de um recado, uma notificação): o vídeo não segue tocando embaixo dela.
        if (!tocandoRef.current) return;
        continuaAoVoltar.current = true;
        video.current?.enviar({ tipo: 'pause' });
      };
    }, []),
  );

  /** Compartilhar esta aula: o vídeo espera a folha fechar e continua, se a pessoa não saiu por ela. */
  const compartilhar = useCompartilhar();
  const comFolha = useCompartilhando((e) => e.aberta);
  useEffect(() => {
    if (comFolha) {
      continuaAoVoltar.current = tocandoRef.current;
      video.current?.enviar({ tipo: 'pause' });
    } else if (continuaAoVoltar.current && !useCompartilhando.getState().saiu) {
      continuaAoVoltar.current = false;
      video.current?.enviar({ tipo: 'play' });
    }
  }, [comFolha]);

  // Os controles somem sozinhos com o vídeo tocando.
  useEffect(() => {
    if (!visiveis || !tocando || painelDeAulas || escolhendoVelocidade || fim) return;
    const relogio = setTimeout(() => setVisiveis(false), ESCONDER_EM);
    return () => clearTimeout(relogio);
  }, [visiveis, tocando, painelDeAulas, escolhendoVelocidade, fim]);

  function aoEvento(e: EventoDoPlayer) {
    switch (e.tipo) {
      case 'pronto':
        if (e.duracao) {
          duracaoRef.current = e.duracao;
          setDuracao(e.duracao);
        }
        setCarregando(false);
        setMudaVelocidade(!!e.velocidade);
        // A velocidade escolhida vale para as aulas seguintes.
        if (e.velocidade && velocidade !== 1) video.current?.enviar({ tipo: 'velocidade', valor: velocidade });
        break;
      case 'tempo':
        if (e.duracao) {
          duracaoRef.current = e.duracao;
          setDuracao(e.duracao);
        }
        tempoRef.current = e.segundos ?? 0;
        setTempo(tempoRef.current);
        // Só o vídeo tocando conta como assistido (o pulo para a frente, não).
        if (tocandoRef.current) uso.assistindo(t.id, aula.id);
        if (Math.abs(tempoRef.current - ultimoGuardado.current) >= GUARDAR_A_CADA) guardar();
        break;
      case 'tocando':
        // A aula ainda carregava quando a folha (ou outra tela) entrou por cima: o vídeo espera, sem tocar embaixo dela.
        if (useCompartilhando.getState().aberta || !navegacao.isFocused()) {
          continuaAoVoltar.current = true;
          video.current?.enviar({ tipo: 'pause' });
          break;
        }
        tocandoRef.current = true;
        continuaAoVoltar.current = false;
        setTocando(true);
        setCarregando(false);
        setFalha(null);
        break;
      case 'pausado':
        tocandoRef.current = false;
        setTocando(false);
        setCarregando(false);
        setVisiveis(true);
        uso.parou();
        guardar();
        break;
      case 'carregando':
        setCarregando(true);
        uso.esperando();
        break;
      case 'carregado':
        setCarregando(false);
        break;
      case 'fim':
        tocandoRef.current = false;
        setTocando(false);
        uso.parou();
        guardar(true);
        acabou.current = true;
        terminou();
        break;
      case 'erro':
        setCarregando(false);
        setFalha(e.mensagem ?? 'O vídeo não carregou. Tente de novo.');
        break;
    }
  }

  /** No fim da aula: a avaliação do módulo, se o módulo acabou e ela ainda não foi aprovada; a próxima aula; ou o fim. */
  function terminou() {
    const modulo = moduloDa(t, aula);
    const ultimaDoModulo = modulo ? modulo.aulas[modulo.aulas.length - 1]?.id === aula.id : false;
    const prova = modulo ? useEstado.getState().dados.provas[`${t.id}:${modulo.numero}`] : undefined;
    const avaliacao =
      modulo && ultimaDoModulo && modulo.perguntas?.length && !(prova && passouCom(prova.acertos, prova.total))
        ? modulo.numero
        : null;
    setVisiveis(true);
    setFim(proxima ? { tipo: 'proxima', aula: proxima, avaliacao } : { tipo: 'concluiu', avaliacao });
  }

  function trocar(nova: Aula) {
    if (nova.id === aula.id) return;
    uso.parou();
    guardar();
    const p = useEstado.getState().dados.progresso[t.id];
    acabou.current = false;
    tocandoRef.current = false;
    tempoRef.current = 0;
    duracaoRef.current = 0;
    ultimoGuardado.current = 0;
    setInicioDaAula(p && p.aula === nova.id ? p.segundos : 0);
    setAula(nova);
    setTempo(0);
    setDuracao(0);
    setTocando(false);
    setCarregando(true);
    setFalha(null);
    setFim(null);
    setPainelDeAulas(false);
    setVisiveis(true);
  }

  function irPara(segundos: number) {
    const d = duracaoRef.current;
    const destino = Math.max(0, d ? Math.min(segundos, d - 1) : segundos);
    tempoRef.current = destino;
    setTempo(destino);
    video.current?.enviar({ tipo: 'ir', segundos: destino });
  }

  const cabeONome = useWindowDimensions().width >= 740;

  const alternar = () => {
    video.current?.enviar({ tipo: tocando ? 'pause' : 'play' });
    setVisiveis(true);
  };

  return (
    <View style={estilos.tela}>
      <SemBarraDoSistema />
      {endereco ? (
        <VideoDoVimeo key={`${aula.id}-${tentativa}`} ref={video} endereco={endereco} aoEvento={aoEvento} />
      ) : null}

      {/* Toque no vídeo mostra ou esconde os controles. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => {
          setEscolhendoVelocidade(false);
          setVisiveis((v) => !v);
        }}
        accessibilityLabel={visiveis ? 'Esconder os controles' : 'Mostrar os controles'}
      />

      {carregando && !falha && !fim ? (
        <View style={estilos.centro} pointerEvents="none">
          <ActivityIndicator color={cor.texto} size="large" />
        </View>
      ) : null}

      {visiveis && !fim ? (
        <View
          style={[StyleSheet.absoluteFill, { paddingLeft: margens.left, paddingRight: margens.right }]}
          pointerEvents="box-none"
        >
          <View style={estilos.escurecer} pointerEvents="none" />
          <LinearGradient
            colors={['rgba(0,0,0,0.75)', 'rgba(0,0,0,0)']}
            style={estilos.sombraDeCima}
            pointerEvents="none"
          />
          <LinearGradient
            colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.8)']}
            style={estilos.sombraDeBaixo}
            pointerEvents="none"
          />
          <View style={[estilos.topo, { paddingTop: Math.max(margens.top, esp.xs) }]}>
            {/* As duas pontas têm a mesma largura: o nome fica no meio. */}
            <View style={cabeONome ? estilos.ponta : estilos.pontaEstreita}>
              <BotaoDeIcone icone="voltar" rotulo="Sair do player" aoTocar={sair} tamanho={26} />
            </View>
            <Text style={estilos.nomeDaAula} numberOfLines={1}>
              {rotulo}
            </Text>
            <View style={[cabeONome ? estilos.ponta : estilos.pontaEstreita, estilos.pontaDireita]}>
              <BotaoDeIcone icone="denunciar" rotulo="Relatar um problema com o vídeo" aoTocar={relatar} tamanho={22} />
              <Toque
                accessibilityRole="button"
                accessibilityLabel={umVideoSo(t) ? 'Compartilhar este conteúdo' : 'Compartilhar esta aula'}
                onPress={() => compartilhar(t, aula, Math.floor(tempoRef.current))}
                style={[estilos.botaoDeBaixo, !cabeONome && { paddingHorizontal: 13 }]}
              >
                <Icone nome="compartilhar" tamanho={22} />
                {cabeONome ? <Text style={estilos.textoDeBaixo}>Compartilhar</Text> : null}
              </Toque>
            </View>
          </View>

          {!falha ? (
            <View style={estilos.meio} pointerEvents="box-none">
              <BotaoDeDez sentido="voltar" aoTocar={() => irPara(tempoRef.current - 10)} />
              <Toque
                accessibilityRole="button"
                accessibilityLabel={tocando ? 'Pausar' : 'Tocar'}
                onPress={alternar}
                style={estilos.play}
              >
                <Icone nome={tocando ? 'pausar' : 'play'} tamanho={56} cheio />
              </Toque>
              <BotaoDeDez sentido="avancar" aoTocar={() => irPara(tempoRef.current + 10)} />
            </View>
          ) : null}

          <View style={[estilos.base, { paddingBottom: Math.max(margens.bottom, esp.sm) }]}>
            <BarraDoTempo tempo={tempo} duracao={duracao} aoIr={irPara} />
            {escolhendoVelocidade ? (
              <View style={estilos.botoesDeBaixo} accessibilityRole="radiogroup" accessibilityLabel="Velocidade">
                {VELOCIDADES.map((v) => (
                  <Toque
                    key={v}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: v === velocidade }}
                    accessibilityLabel={v === 1 ? '1x, a normal' : nomeDaVelocidade(v)}
                    onPress={() => {
                      video.current?.enviar({ tipo: 'velocidade', valor: v });
                      setVelocidade(v);
                      setEscolhendoVelocidade(false);
                    }}
                    style={[estilos.opcaoDeVelocidade, v === velocidade && estilos.velocidadeAtual]}
                  >
                    <Text style={[estilos.textoDeBaixo, v === velocidade && { color: cor.fundo }]}>
                      {nomeDaVelocidade(v)}
                    </Text>
                  </Toque>
                ))}
              </View>
            ) : (
              <View style={estilos.botoesDeBaixo}>
                {mudaVelocidade ? (
                  <Toque
                    accessibilityRole="button"
                    onPress={() => setEscolhendoVelocidade(true)}
                    style={estilos.botaoDeBaixo}
                  >
                    <Icone nome="velocidade" tamanho={22} />
                    <Text style={estilos.textoDeBaixo}>Velocidade ({nomeDaVelocidade(velocidade)})</Text>
                  </Toque>
                ) : null}
                {aulas.length > 1 ? (
                  <Toque accessibilityRole="button" onPress={() => setPainelDeAulas(true)} style={estilos.botaoDeBaixo}>
                    <Icone nome="aulas" tamanho={22} />
                    <Text style={estilos.textoDeBaixo}>Aulas</Text>
                  </Toque>
                ) : null}
                <Toque
                  accessibilityRole="button"
                  accessibilityHint="Pausa o vídeo e abre as perguntas desta aula"
                  onPress={abrirPerguntas}
                  style={estilos.botaoDeBaixo}
                >
                  <Icone nome="conversa" tamanho={22} />
                  <Text style={estilos.textoDeBaixo}>Perguntas</Text>
                </Toque>
                {proxima ? (
                  <Toque accessibilityRole="button" onPress={() => trocar(proxima)} style={estilos.botaoDeBaixo}>
                    <Icone nome="avancar" tamanho={22} cheio />
                    <Text style={estilos.textoDeBaixo}>Próxima aula</Text>
                  </Toque>
                ) : null}
              </View>
            )}
          </View>
        </View>
      ) : null}

      {falha ? (
        // Não segura o toque: o Sair do player, no alto, continua valendo.
        <View style={[estilos.centro, { gap: esp.md, padding: esp.xl }]} pointerEvents="box-none">
          <Texto style={{ color: cor.texto, textAlign: 'center' }}>{falha}</Texto>
          <Botao
            rotulo="Tentar de novo"
            icone="tentarDeNovo"
            tipo="secundario"
            aoTocar={() => {
              setFalha(null);
              setCarregando(true);
              setTentativa((n) => n + 1);
            }}
          />
          <Botao rotulo="Falar com o Suporte" icone="suporte" tipo="fantasma" aoTocar={relatar} />
        </View>
      ) : null}

      {fim ? (
        <FimDaAula
          fim={fim}
          titulo={t}
          aoProxima={(a) => trocar(a)}
          aoCompartilhar={() => compartilhar(t, fim.tipo === 'concluiu' ? undefined : aula)}
          aoRever={() => {
            acabou.current = false;
            setFim(null);
            irPara(0);
            video.current?.enviar({ tipo: 'play' });
          }}
        />
      ) : null}

      {painelDeAulas ? (
        <PainelDeAulas titulo={t} atual={aula} aoEscolher={trocar} aoFechar={() => setPainelDeAulas(false)} />
      ) : null}

      {!endereco ? (
        <View style={estilos.centro}>
          <Falha mensagem="Esta aula ainda não tem vídeo." />
        </View>
      ) : null}
    </View>
  );
}

function BotaoDeDez({ sentido, aoTocar }: { sentido: 'voltar' | 'avancar'; aoTocar: () => void }) {
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={sentido === 'voltar' ? 'Voltar 10 segundos' : 'Avançar 10 segundos'}
      onPress={aoTocar}
      style={estilos.dez}
    >
      <Icone nome={sentido === 'voltar' ? 'repetir' : 'tentarDeNovo'} tamanho={44} />
      <Text style={estilos.textoDoDez}>10</Text>
    </Toque>
  );
}

/** A barra do tempo: toque ou arraste para ir a outro ponto; o tempo que falta à direita. */
function BarraDoTempo({ tempo, duracao, aoIr }: { tempo: number; duracao: number; aoIr: (s: number) => void }) {
  const [largura, setLargura] = useState(1);
  const [arrastando, setArrastando] = useState<number | null>(null);
  // Onde o dedo encostou (na barra e na tela): o arrasto soma o quanto ele andou na tela.
  const inicio = useRef({ x: 0, pagina: 0 });
  const paraSegundos = (x: number) => Math.max(0, Math.min(1, x / largura)) * (duracao || 0);
  const ondeEsta = (e: GestureResponderEvent) => inicio.current.x + (e.nativeEvent.pageX - inicio.current.pagina);
  const gesto = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      inicio.current = { x: e.nativeEvent.locationX, pagina: e.nativeEvent.pageX };
      setArrastando(paraSegundos(inicio.current.x));
    },
    onResponderMove: (e: GestureResponderEvent) => setArrastando(paraSegundos(ondeEsta(e))),
    onResponderRelease: (e: GestureResponderEvent) => {
      aoIr(paraSegundos(ondeEsta(e)));
      setArrastando(null);
    },
    onResponderTerminate: () => setArrastando(null),
  };

  const mostrado = arrastando ?? tempo;
  const fracao = duracao ? mostrado / duracao : 0;
  return (
    <View style={estilos.linhaDoTempo}>
      <View
        style={estilos.areaDaBarra}
        onLayout={(e) => setLargura(e.nativeEvent.layout.width || 1)}
        accessibilityRole="adjustable"
        accessibilityLabel="Tempo da aula"
        accessibilityValue={{ text: `${formatarTempo(mostrado)} de ${formatarTempo(duracao)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => aoIr(tempo + (e.nativeEvent.actionName === 'increment' ? 10 : -10))}
        {...gesto}
      >
        <View pointerEvents="none" style={{ width: '100%' }}>
          <BarraDeProgresso fracao={fracao} style={estilos.trilho} />
          <View
            style={[
              estilos.bolinha,
              { left: `${Math.min(100, fracao * 100)}%` },
              arrastando !== null && estilos.bolinhaGrande,
            ]}
          />
        </View>
      </View>
      <Text style={estilos.tempo}>{duracao ? `-${formatarTempo(duracao - mostrado)}` : '--:--'}</Text>
    </View>
  );
}

/** O fim da aula: a próxima começa sozinha (com a contagem à vista), ou a avaliação do módulo, ou a conclusão. */
function FimDaAula({
  fim,
  titulo: t,
  aoProxima,
  aoCompartilhar,
  aoRever,
}: {
  fim: Fim;
  titulo: Titulo;
  aoProxima: (a: Aula) => void;
  aoCompartilhar: () => void;
  aoRever: () => void;
}) {
  const [faltam, setFaltam] = useState(PROXIMA_EM);
  // Quem foi compartilhar a aula não volta com outra tocando: a contagem para.
  const [compartilhou, setCompartilhou] = useState(false);
  const contando = fim.tipo === 'proxima' && fim.avaliacao === null && !compartilhou;
  useEffect(() => {
    if (!contando) return;
    if (faltam <= 0) {
      if (fim.tipo === 'proxima') aoProxima(fim.aula);
      return;
    }
    const relogio = setTimeout(() => setFaltam((n) => n - 1), 1000);
    return () => clearTimeout(relogio);
  }, [contando, faltam, fim, aoProxima]);

  const avaliar = (modulo: number) =>
    router.replace({ pathname: '/avaliacao/[id]/[modulo]', params: { id: t.id, modulo: String(modulo) } });

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Num celular deitado com a letra grande, o cartão passa da altura da tela: aí ele rola. */}
      <ScrollView style={estilos.fim} contentContainerStyle={estilos.dentroDoFim} bounces={false}>
        <View style={estilos.cartaoDoFim}>
          {fim.tipo === 'concluiu' ? (
            <>
              <Texto variante="mini" style={{ color: cor.destaque, textTransform: 'uppercase' }}>
                Conteúdo concluído
              </Texto>
              <Texto variante="subtitulo">Você terminou “{t.nome}”</Texto>
              <Texto>
                {fim.avaliacao
                  ? 'Falta a avaliação do último módulo para o certificado.'
                  : 'O certificado sai quando todas as avaliações estão aprovadas.'}
              </Texto>
            </>
          ) : (
            <>
              <Texto variante="mini" style={{ color: cor.destaque, textTransform: 'uppercase' }}>
                {fim.avaliacao ? `Fim do módulo ${fim.avaliacao}` : 'Próxima aula'}
              </Texto>
              <Texto variante="subtitulo" numberOfLines={2}>
                {fim.avaliacao ? 'Faça a avaliação do módulo' : `${rotuloDaAula(t, fim.aula)} · ${fim.aula.nome}`}
              </Texto>
            </>
          )}
          <View style={estilos.botoesDoFim}>
            {fim.avaliacao ? (
              <Botao rotulo="Fazer a avaliação" icone="avaliacoes" aoTocar={() => avaliar(fim.avaliacao!)} />
            ) : null}
            {fim.tipo === 'proxima' ? (
              <Botao
                rotulo={contando ? `Próxima aula em ${faltam}` : 'Próxima aula'}
                icone="play"
                tipo={fim.avaliacao ? 'secundario' : 'primario'}
                aoTocar={() => aoProxima(fim.aula)}
              />
            ) : (
              <Botao
                rotulo="Ver os certificados"
                icone="certificado"
                tipo={fim.avaliacao ? 'secundario' : 'primario'}
                aoTocar={() => router.replace('/certificados')}
              />
            )}
            <Botao
              // Quem terminou tudo recomenda o conteúdo, não só a última aula dele.
              rotulo={fim.tipo === 'concluiu' ? 'Compartilhar este conteúdo' : 'Compartilhar esta aula'}
              icone="compartilhar"
              tipo="secundario"
              aoTocar={() => {
                setCompartilhou(true);
                aoCompartilhar();
              }}
            />
            <Botao rotulo="Ver de novo" icone="repetir" tipo="fantasma" aoTocar={aoRever} />
          </View>
        </View>
      </ScrollView>
      <BotaoDeIcone icone="voltar" rotulo="Sair do player" aoTocar={sair} style={estilos.voltarSolto} />
    </View>
  );
}

/** As aulas do conteúdo, por módulo, num painel do lado (a aula atual marcada). */
function PainelDeAulas({
  titulo: t,
  atual,
  aoEscolher,
  aoFechar,
}: {
  titulo: Titulo;
  atual: Aula;
  aoEscolher: (a: Aula) => void;
  aoFechar: () => void;
}) {
  const margens = useSafeAreaInsets();
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={estilos.veuDoPainel} onPress={aoFechar} accessibilityLabel="Fechar as aulas" />
      <View style={[estilos.painel, { paddingTop: Math.max(margens.top, esp.md), paddingRight: margens.right }]}>
        <View style={estilos.cabecaDoPainel}>
          <Texto variante="subtitulo">Aulas</Texto>
          <BotaoDeIcone icone="fechar" rotulo="Fechar as aulas" aoTocar={aoFechar} />
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: esp.xl, gap: esp.xs }}>
          {(t.modulos ?? []).map((m) => (
            <View key={m.numero} style={{ gap: esp.xxs }}>
              <Texto variante="mini" style={{ textTransform: 'uppercase', marginTop: esp.sm }}>
                Módulo {m.numero} · {m.nome}
              </Texto>
              {m.aulas.map((a) => {
                const eAtual = a.id === atual.id;
                return (
                  <Toque
                    key={a.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: eAtual }}
                    onPress={() => aoEscolher(a)}
                    style={[estilos.aulaDoPainel, eAtual && estilos.aulaAtual]}
                  >
                    {eAtual ? <Icone nome="play" tamanho={16} cor={cor.destaque} cheio /> : null}
                    <Text style={[estilos.nomeNoPainel, eAtual && { color: cor.texto }]} numberOfLines={2}>
                      {a.numero}. {a.nome}
                    </Text>
                    {a.minutos ? <Texto variante="legenda">{a.minutos} min</Texto> : null}
                  </Toque>
                );
              })}
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#000' },
  centro: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  voltarSolto: { position: 'absolute', top: esp.md, left: esp.md },
  escurecer: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.3)' },
  sombraDeCima: { position: 'absolute', top: 0, left: 0, right: 0, height: 110 },
  sombraDeBaixo: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 150 },
  topo: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: esp.sm },
  ponta: { width: 216, alignItems: 'flex-start' },
  pontaEstreita: { width: 96, alignItems: 'flex-start' },
  pontaDireita: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  nomeDaAula: { flex: 1, textAlign: 'center', fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
  meio: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: esp.xxl,
  },
  play: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center' },
  dez: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
  textoDoDez: { position: 'absolute', fontFamily: fonte.textoNegrito, fontSize: 12, color: cor.texto, top: 25 },
  base: { paddingHorizontal: esp.lg, gap: esp.xs },
  linhaDoTempo: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  areaDaBarra: { flex: 1, height: 40, justifyContent: 'center' },
  trilho: { height: 4 },
  bolinha: {
    position: 'absolute',
    top: -6,
    width: 16,
    height: 16,
    marginLeft: -8,
    borderRadius: 8,
    backgroundColor: cor.destaque,
  },
  bolinhaGrande: { top: -10, width: 24, height: 24, marginLeft: -12, borderRadius: 12 },
  tempo: { fontFamily: fonte.textoMedio, fontSize: 13, color: cor.texto, minWidth: 52, textAlign: 'right' },
  botoesDeBaixo: { flexDirection: 'row', justifyContent: 'center', gap: esp.md },
  botaoDeBaixo: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, minHeight: 48, paddingHorizontal: esp.sm },
  opcaoDeVelocidade: {
    minHeight: 44,
    minWidth: 60,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: raio.pilula,
    borderWidth: 1,
    borderColor: cor.linhaForte,
  },
  velocidadeAtual: { backgroundColor: cor.texto, borderColor: cor.texto },
  textoDeBaixo: { fontFamily: fonte.textoForte, fontSize: 14, color: cor.texto },
  fim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)' },
  dentroDoFim: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: esp.lg },
  cartaoDoFim: {
    width: '100%',
    // Com a letra do aparelho, "Compartilhar este conteúdo" e "Ver de novo" cabem na mesma linha.
    maxWidth: 560,
    gap: esp.sm,
    paddingVertical: esp.lg,
    paddingHorizontal: 20,
    borderRadius: raio.folha,
    backgroundColor: 'rgba(11, 26, 22, 0.96)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: cor.linha,
  },
  botoesDoFim: { flexDirection: 'row', flexWrap: 'wrap', rowGap: esp.sm, columnGap: esp.xs, marginTop: esp.xs },
  veuDoPainel: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)' },
  painel: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: '46%',
    minWidth: 300,
    maxWidth: 440,
    backgroundColor: cor.camada,
    paddingLeft: esp.md,
  },
  cabecaDoPainel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  aulaDoPainel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    minHeight: 52,
    paddingHorizontal: esp.sm,
    marginRight: esp.md,
    borderRadius: raio.campo,
  },
  aulaAtual: { backgroundColor: cor.camada3 },
  nomeNoPainel: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14, color: cor.texto2 },
});
