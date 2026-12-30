import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router, useFocusEffect, useIsFocused, useLocalSearchParams, useNavigation } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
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

import { useCatalogo } from '@/api/consultas';
import { foraDoPlano, pedirBilhete, usePlano } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import { posicaoAtual } from '@/dominio/aulas-na-ordem';
import {
  assistirAsQueFaltam,
  avaliacoesQueFaltam,
  depoisDaAula,
  eRevisao,
  quantasFaltam,
  vistasDe,
  type DepoisDaAula,
} from '@/dominio/aulas-vistas';
import { aulasDe, rotuloDaAula, umVideoSo, type Aula, type Titulo } from '@/dominio/catalogo';
import { passouCom, useEstado } from '@/dominio/estado';
import { formatarTempo } from '@/dominio/formatos';
import { conviteDo, estaEmPausa, oQueNaoAbre } from '@/dominio/planos';
import { sobreAAula } from '@/dominio/suporte';
import * as uso from '@/dominio/uso';
import { paginaDoPlayer, qualVideo } from '@/dominio/video';
import { BarraDeProgresso, Botao, BotaoDeIcone, Falha, Texto, Toque } from '@/ui/base';
import { useCompartilhando, useCompartilhar } from '@/ui/compartilhar';
import { deitarTela, liberarGiro } from '@/ui/giro';
import { Icone } from '@/ui/icones';
import { mostrarPlano, useFolhaDoPlano } from '@/ui/planos/abrir';
import { PlayerDoVideo, type ControleDoVideo, type EventoDoPlayer } from '@/ui/player-do-video';
import { pegarPonto } from '@/ui/ponto-do-video';
import { cor, esp, fonte, raio } from '@/ui/tema';
import { useVoltarDoAndroid } from '@/ui/voltar-do-android';

/** De quanto em quanto tempo o ponto onde a pessoa está vai para a conta (como no site). */
const GUARDAR_A_CADA = 15;
/** Os controles somem sozinhos depois deste tempo, com o vídeo tocando. */
const ESCONDER_EM = 4000;
/** As velocidades do player (as dos apps de vídeo e a dobrada, comum em cursos). */
const VELOCIDADES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const nomeDaVelocidade = (v: number) => `${String(v).replace('.', ',')}x`;
/** A contagem da próxima aula, no fim de uma aula. */
const PROXIMA_EM = 8;
/** O plano mudou depois que o app leu o catálogo. */
const NAO_ABRE_MAIS = 'Esta aula não está mais aberta na sua conta.';

export default function Assistir() {
  // em: o ponto do vídeo, em segundos (o "aos 02:14" de uma pergunta).
  const { id, aula: pedida, em } = useLocalSearchParams<{ id: string; aula?: string; em?: string }>();
  const { titulo, isPending, isError, error, refetch } = useCatalogo();
  const t = titulo(id);
  // Sem a aula no link, vale a em que a pessoa parou: quem abre o app por um aviso espera a conta dizer qual é.
  const sabeOndeParou = useEstado((e) => e.carregado);
  const esperando = !!t && !pedida && aulasDe(t).length > 1 && !sabeOndeParou;

  if (!t || esperando) {
    return (
      <View style={[estilos.tela, { justifyContent: 'center' }]}>
        <SemBarraDoSistema />
        {isPending || esperando ? (
          <ActivityIndicator color={cor.texto} size="large" />
        ) : (
          <Falha
            mensagem={isError ? error.message : 'Este conteúdo não está no app.'}
            aoTentar={isError ? () => void refetch() : undefined}
          />
        )}
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={sair} style={estilos.voltarSolto} />
      </View>
    );
  }
  return <Entrada key={`${t.id}:${pedida ?? ''}`} titulo={t} pedida={pedida} em={em} />;
}

/**
 * Por qual aula começar: a do link, a em que a pessoa parou ou a primeira (também para quem já terminou: é rever). Num conteúdo que o plano dela não abre, quem mostra o que há
 * ali dentro é a página dele: todo link para uma aula passa por aqui (o de uma conversa, o de um aviso, o Continuar). A escolha é uma
 * só: o plano que acaba no meio de uma aula deixa a pessoa terminar.
 */
function Entrada({ titulo: t, pedida, em }: { titulo: Titulo; pedida?: string; em?: string }) {
  const [{ inicial, fechado }] = useState(() => {
    const aulas = aulasDe(t);
    const parou = aulas[posicaoAtual(t, useEstado.getState().dados.progresso[t.id])];
    return {
      inicial: aulas.find((a) => a.id === pedida) ?? parou,
      fechado: !!t.bloqueado,
    };
  });
  if (!inicial) {
    return (
      <View style={[estilos.tela, { justifyContent: 'center' }]}>
        <Falha mensagem="Este conteúdo ainda não tem aulas." />
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={sair} style={estilos.voltarSolto} />
      </View>
    );
  }
  if (fechado) return <Redirect href={{ pathname: '/conteudo/[id]', params: { id: t.id, fechada: inicial.id } }} />;
  const ponto = em && inicial.id === pedida ? Math.max(0, Math.floor(Number(em) || 0)) : null;
  return <Sala titulo={t} aulaInicial={inicial} ponto={ponto} />;
}

function sair() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/** Para a página do conteúdo, onde estão as aulas (de volta a ela, se foi de lá que a pessoa veio). */
const paraOConteudo = (id: string) => router.dismissTo({ pathname: '/conteudo/[id]', params: { id } });

/**
 * O player ocupa a tela deitada; ao sair, ou com as perguntas da aula ou uma folha (a de compartilhar, a do plano) abertas por
 * cima, o celular volta a ficar em pé e o tablet, a girar livre.
 */
function useTelaDeitada() {
  const compartilhando = useCompartilhando((e) => e.aberta);
  const vendoOPlano = useFolhaDoPlano((e) => e.aberta);
  const comFolha = compartilhando || vendoOPlano;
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

/** De onde uma aula começa: de onde a pessoa parou nela. Quem parou no fim começa do início. */
function ondeComeca(t: Titulo, aula: Aula): number {
  const p = useEstado.getState().dados.progresso[t.id];
  return p?.aula === aula.id && p.segundos < p.duracao - 2 ? p.segundos : 0;
}

/** A avaliação de um módulo já foi aprovada. */
function aprovou(t: Titulo, modulo: number): boolean {
  const prova = useEstado.getState().dados.provas[`${t.id}:${modulo}`];
  return !!prova && passouCom(prova.acertos, prova.total);
}

/** O que vem depois da aula (sem próxima, a pessoa viu todas) e o módulo que ela completou, se falta a avaliação dele. */
type Fim = Omit<DepoisDaAula, 'modulo'> & { avaliacao: number | null };

/**
 * A sala do player: o vídeo da aula, os controles por cima (como nos apps de vídeo: voltar, nome da aula, voltar e
 * avançar 10 segundos, play e pausa, a barra do tempo, compartilhar, as aulas e a próxima aula) e o fim da aula, com a
 * próxima começando sozinha. Guarda onde a pessoa parou a cada 15 segundos, ao pausar, ao trocar de aula e ao sair.
 */
function Sala({ titulo: t, aulaInicial, ponto }: { titulo: Titulo; aulaInicial: Aula; ponto: number | null }) {
  useTelaDeitada();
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
  // O que está por cima do vídeo fecha primeiro: só o "voltar" seguinte sai da aula.
  useVoltarDoAndroid(painelDeAulas || escolhendoVelocidade, () => {
    setPainelDeAulas(false);
    setEscolhendoVelocidade(false);
  });

  const video = useRef<ControleDoVideo>(null);
  const tempoRef = useRef(0);
  const duracaoRef = useRef(0);
  const tocandoRef = useRef(false);
  const ultimoGuardado = useRef(0);
  const acabou = useRef(false);
  /** Está revendo esta aula: no fim, a próxima é a seguinte, e não a que falta. */
  const revisao = useRef(false);

  const aulas = aulasDe(t);
  const indice = aulas.findIndex((a) => a.id === aula.id);
  const proxima = indice >= 0 ? aulas[indice + 1] : undefined;
  const rotulo = umVideoSo(t) ? t.nome : `${rotuloDaAula(t, aula)} · ${aula.nome}`;

  const [inicio] = useState(() => ponto ?? ondeComeca(t, aulaInicial));
  const [inicioDaAula, setInicioDaAula] = useState(inicio);

  // As aulas de um conteúdo do plano pago tocam com uma permissão que o servidor dá a quem pode assistir e que vale por minutos; as
  // outras, pelo código do vídeo. O que o catálogo dizia ao abrir vale até o fim: uma leitura nova dele não recomeça o vídeo.
  const [exclusivo] = useState(!!t.exclusivo);
  const [exigida, setExigida] = useState(false);
  const comBilhete = exigida || exclusivo;
  const abertura = `${aula.id}-${tentativa}`;
  const [bilhete, setBilhete] = useState<{ de: string; valor: string } | null>(null);
  const jaRenovou = useRef(false);
  const { atualizar } = useSessao();
  /** O servidor não deu a permissão. Se é por causa do plano, a sessão é lida de novo, e os cadeados aparecem nas outras telas. */
  const semPermissao = useEffectEvent((e: unknown) => {
    const fechou = foraDoPlano(e);
    setCarregando(false);
    setFalha(fechou ? NAO_ABRE_MAIS : (e as Error).message);
    if (fechou) void atualizar().catch(() => undefined);
  });
  useEffect(() => {
    if (!comBilhete) return;
    let vivo = true;
    pedirBilhete(t.id, aula.id).then(
      (valor) => {
        if (vivo) setBilhete({ de: abertura, valor });
      },
      (e: unknown) => {
        if (vivo) semPermissao(e);
      },
    );
    return () => {
      vivo = false;
    };
  }, [comBilhete, abertura, t.id, aula.id]);

  const semVideo = !comBilhete && !aula.video;
  const doVideo = comBilhete
    ? bilhete?.de === abertura && { b: bilhete.valor, d: aula.segundos ?? 0 }
    : aula.video && qualVideo(aula.video, aula.segundos);
  const endereco = doVideo ? paginaDoPlayer({ ...doVideo, t: Math.floor(inicioDaAula) }) : null;

  /** Abre o vídeo de novo, no ponto em que ele estava. */
  function reabrir() {
    if (tempoRef.current > 1) setInicioDaAula(tempoRef.current);
    setFalha(null);
    setCarregando(true);
    setTentativa((n) => n + 1);
  }

  /** O plano que abria este conteúdo acabou com o player aberto. */
  const plano = usePlano();
  const fechou = !!t.bloqueado;
  const tinhaFechado = useRef(fechou);
  const abriuDeNovo = useEffectEvent(() => {
    if (falha === NAO_ABRE_MAIS) reabrir();
  });
  useEffect(() => {
    // Assinou por cima da aula que tinha parado: ela volta do ponto em que estava.
    if (tinhaFechado.current && !fechou) abriuDeNovo();
    tinhaFechado.current = fechou;
  }, [fechou]);

  function guardar(fechou = false) {
    const d = duracaoRef.current;
    if (!d || acabou.current) return;
    // O vídeo não andou desde a última vez (ficou parado aberto): não passa por cima do que outro aparelho guardou.
    if (!fechou && tempoRef.current === ultimoGuardado.current) return;
    ultimoGuardado.current = tempoRef.current;
    salvarProgresso(t, aula.id, fechou ? d : tempoRef.current, d, revisao.current);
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

  const compartilhar = useCompartilhar();
  /** Uma folha por cima (a de compartilhar, a do plano): o vídeo espera ela fechar e continua, se a pessoa não saiu por ela. */
  const compartilhando = useCompartilhando((e) => e.aberta);
  const vendoOPlano = useFolhaDoPlano((e) => e.aberta);
  const folha = compartilhando ? useCompartilhando : vendoOPlano ? useFolhaDoPlano : null;
  const folhaDeAntes = useRef(folha);
  useEffect(() => {
    const antes = folhaDeAntes.current;
    folhaDeAntes.current = folha;
    if (folha) {
      if (!antes) continuaAoVoltar.current = tocandoRef.current;
      video.current?.enviar({ tipo: 'pause' });
    } else if (antes && continuaAoVoltar.current && !antes.getState().saiu) {
      continuaAoVoltar.current = false;
      video.current?.enviar({ tipo: 'play' });
    }
  }, [folha]);

  // Os controles somem sozinhos com o vídeo tocando.
  useEffect(() => {
    if (!visiveis || !tocando || falha || painelDeAulas || escolhendoVelocidade || fim) return;
    const relogio = setTimeout(() => setVisiveis(false), ESCONDER_EM);
    return () => clearTimeout(relogio);
  }, [visiveis, tocando, falha, painelDeAulas, escolhendoVelocidade, fim]);

  function aoEvento(e: EventoDoPlayer) {
    switch (e.tipo) {
      case 'pronto':
        if (e.duracao) {
          duracaoRef.current = e.duracao;
          setDuracao(e.duracao);
        }
        revisao.current = eRevisao(t, useEstado.getState().dados.progresso[t.id], aula.id);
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
        if (useCompartilhando.getState().aberta || useFolhaDoPlano.getState().aberta || !navegacao.isFocused()) {
          continuaAoVoltar.current = true;
          video.current?.enviar({ tipo: 'pause' });
          break;
        }
        tocandoRef.current = true;
        continuaAoVoltar.current = false;
        jaRenovou.current = false;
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
        // A internet voltou, e o vídeo voltou sozinho.
        setFalha(null);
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
        // A permissão venceu (o aparelho reabriu a página muito depois), ou a aula virou exclusiva enquanto o app estava aberto:
        // pede uma nova sozinho, uma vez.
        if ((e.vencido || (e.fechada && !comBilhete)) && !jaRenovou.current) {
          jaRenovou.current = true;
          setExigida(true);
          reabrir();
          break;
        }
        setCarregando(false);
        setVisiveis(true);
        setFalha(e.fechada ? NAO_ABRE_MAIS : (e.mensagem ?? 'O vídeo não carregou. Tente de novo.'));
        break;
    }
  }

  /** No fim da aula: a avaliação do módulo que ela completou, se ainda não foi aprovada; a próxima aula, ou as que faltam; ou o fim. */
  function terminou() {
    const vistas = vistasDe(t, useEstado.getState().dados.progresso[t.id]);
    const { modulo, ...depois } = depoisDaAula(t, aula.id, vistas, revisao.current);
    revisao.current = true;
    const avaliacao = modulo?.perguntas?.length && !aprovou(t, modulo.numero) ? modulo.numero : null;
    setVisiveis(true);
    setFim({ ...depois, avaliacao });
  }

  function trocar(nova: Aula) {
    if (nova.id === aula.id) return;
    if (fechou) {
      setPainelDeAulas(false);
      mostrarPlano(t, 'aula', { noPlayer: true });
      return;
    }
    uso.parou();
    guardar();
    acabou.current = false;
    tocandoRef.current = false;
    tempoRef.current = 0;
    duracaoRef.current = 0;
    ultimoGuardado.current = 0;
    setInicioDaAula(ondeComeca(t, nova));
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
      {endereco ? <PlayerDoVideo key={abertura} ref={video} endereco={endereco} aoEvento={aoEvento} /> : null}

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

      {/* A internet que cai no meio da aula deixa uma imagem parada: o aviso precisa se ler por cima de qualquer uma. */}
      {falha ? <View style={estilos.atrasDaFalha} pointerEvents="none" /> : null}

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

          {/* Sem vídeo, o meio é do aviso da falha, e não há tempo para andar. */}
          <View style={estilos.meio} pointerEvents="box-none">
            {!falha ? (
              <>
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
              </>
            ) : null}
          </View>

          <View style={[estilos.base, { paddingBottom: Math.max(margens.bottom, esp.sm) }]}>
            {!falha ? <BarraDoTempo tempo={tempo} duracao={duracao} aoIr={irPara} /> : null}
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
                  <Toque
                    accessibilityRole="button"
                    accessibilityLabel={fechou ? `Próxima aula, ${oQueNaoAbre(plano)}` : 'Próxima aula'}
                    onPress={() => trocar(proxima)}
                    style={estilos.botaoDeBaixo}
                  >
                    <Icone
                      nome={fechou ? 'trancado' : 'avancar'}
                      tamanho={22}
                      cor={fechou && plano ? cor.plano : cor.texto}
                      cheio
                    />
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
          {falha === NAO_ABRE_MAIS ? (
            <>
              {plano && !plano.completo ? (
                <Botao
                  rotulo={conviteDo(plano)}
                  icone="trancado"
                  tipo="plano"
                  aoTocar={() => mostrarPlano(t, 'aula', { noPlayer: true })}
                />
              ) : null}
              <Botao rotulo="Voltar ao conteúdo" tipo="secundario" aoTocar={() => paraOConteudo(t.id)} />
            </>
          ) : (
            <Botao rotulo="Tentar de novo" icone="tentarDeNovo" tipo="secundario" aoTocar={reabrir} />
          )}
          <Botao rotulo="Falar com o Suporte" icone="suporte" tipo="fantasma" aoTocar={relatar} />
        </View>
      ) : null}

      {fim ? (
        <FimDaAula
          fim={fim}
          titulo={t}
          aoProxima={(a) => trocar(a)}
          aoCompartilhar={() => compartilhar(t, fim.proxima ? aula : undefined)}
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

      {semVideo ? (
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

/**
 * O fim da aula: a próxima começa sozinha (com a contagem à vista), ou a avaliação do módulo, ou a conclusão. Quem chega ao fim tendo
 * pulado aulas vê quantas faltam para concluir e volta para elas quando quiser, sem contagem. Se o plano acabou no meio desta aula, ela
 * terminou, e a próxima já é dele: sem contagem e sem pressa, com o caminho para desbloquear.
 */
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
  const { proxima, volta, faltam, avaliacao } = fim;
  const [contagem, setContagem] = useState(PROXIMA_EM);
  // Quem foi compartilhar a aula não volta com outra tocando: a contagem para.
  const [compartilhou, setCompartilhou] = useState(false);
  const plano = usePlano();
  const pausada = estaEmPausa(plano);
  const fechada = !!proxima && !!t.bloqueado;
  const contando = !!proxima && !volta && avaliacao === null && !compartilhou && !fechada;
  const semNota = avaliacoesQueFaltam(t, (modulo) => aprovou(t, modulo));
  useEffect(() => {
    if (!contando || !proxima) return;
    if (contagem <= 0) {
      aoProxima(proxima);
      return;
    }
    const relogio = setTimeout(() => setContagem((n) => n - 1), 1000);
    return () => clearTimeout(relogio);
  }, [contando, contagem, proxima, aoProxima]);

  const avaliar = (modulo: number) =>
    router.replace({ pathname: '/avaliacao/[id]/[modulo]', params: { id: t.id, modulo: String(modulo) } });

  return (
    <View style={StyleSheet.absoluteFill}>
      {/* Num celular deitado com a letra grande, o cartão passa da altura da tela: aí ele rola. */}
      <ScrollView style={estilos.fim} contentContainerStyle={estilos.dentroDoFim} bounces={false}>
        <View style={estilos.cartaoDoFim}>
          {!proxima ? (
            <>
              <Texto variante="mini" style={{ color: cor.destaque, textTransform: 'uppercase' }}>
                Conteúdo concluído
              </Texto>
              <Texto variante="subtitulo">Você terminou “{t.nome}”</Texto>
              <Texto>{semNota ? `${semNota} para o certificado.` : 'O seu certificado já está pronto.'}</Texto>
            </>
          ) : (
            <>
              <Texto
                variante="mini"
                style={{ color: fechada && plano ? cor.plano : cor.destaque, textTransform: 'uppercase' }}
              >
                {fechada && plano
                  ? `A seguir, com o ${plano.pago}`
                  : avaliacao
                    ? `Fim do módulo ${avaliacao}`
                    : volta
                      ? quantasFaltam(faltam)
                      : 'Próxima aula'}
              </Texto>
              <Texto variante="subtitulo" numberOfLines={2}>
                {avaliacao ? 'Faça a avaliação do módulo' : `${rotuloDaAula(t, proxima)} · ${proxima.nome}`}
              </Texto>
              {!fechada ? null : pausada ? (
                <Texto>
                  O pagamento da sua assinatura não foi aprovado. Tudo volta a abrir assim que ele for feito.
                </Texto>
              ) : !plano ? (
                <Texto>Ela não abre na sua conta.</Texto>
              ) : proxima.resumo ? (
                <Texto numberOfLines={3}>{proxima.resumo}</Texto>
              ) : null}
            </>
          )}
          <View style={estilos.botoesDoFim}>
            {avaliacao ? (
              <Botao rotulo="Fazer a avaliação" icone="avaliacoes" aoTocar={() => avaliar(avaliacao)} />
            ) : null}
            {fechada && plano ? (
              <>
                {pausada ? (
                  <Botao rotulo="Ver o meu plano" aoTocar={() => router.replace('/meu-plano')} />
                ) : (
                  <Botao rotulo={conviteDo(plano)} icone="trancado" tipo="plano" aoTocar={() => aoProxima(proxima)} />
                )}
                <Botao rotulo="Ver os gratuitos" tipo="secundario" aoTocar={() => router.replace('/gratuitos')} />
              </>
            ) : fechada ? (
              <>
                <Botao rotulo="Ver o que está aberto" aoTocar={() => router.replace('/gratuitos')} />
                <Botao rotulo="Voltar para as aulas" tipo="secundario" aoTocar={() => paraOConteudo(t.id)} />
              </>
            ) : proxima ? (
              <Botao
                rotulo={
                  contando
                    ? `Próxima aula em ${contagem}`
                    : !volta
                      ? 'Próxima aula'
                      : avaliacao
                        ? assistirAsQueFaltam(faltam)
                        : 'Assistir agora'
                }
                icone="play"
                tipo={avaliacao ? 'secundario' : 'primario'}
                aoTocar={() => aoProxima(proxima)}
              />
            ) : (
              <Botao
                rotulo="Ver os certificados"
                icone="certificado"
                tipo={avaliacao ? 'secundario' : 'primario'}
                aoTocar={() => router.replace('/certificados')}
              />
            )}
            <Botao
              // Quem terminou tudo recomenda o conteúdo, não só a última aula dele.
              rotulo={proxima ? 'Compartilhar esta aula' : 'Compartilhar este conteúdo'}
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

/** As aulas do conteúdo, por módulo, num painel do lado (a aula atual e as já vistas marcadas). */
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
  const plano = usePlano();
  const progresso = useEstado((e) => e.dados.progresso[t.id]);
  const vistas = vistasDe(t, progresso);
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
                const fechada = !!t.bloqueado && !eAtual;
                const vista = vistas.has(a.id);
                return (
                  <Toque
                    key={a.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${a.numero}. ${a.nome}${a.minutos ? `, ${a.minutos} minutos` : ''}${vista ? ', já vista' : ''}${fechada ? `, ${oQueNaoAbre(plano)}` : ''}`}
                    accessibilityState={{ selected: eAtual }}
                    onPress={() => aoEscolher(a)}
                    style={[estilos.aulaDoPainel, eAtual && estilos.aulaAtual]}
                  >
                    {eAtual ? <Icone nome="play" tamanho={16} cor={cor.destaque} cheio /> : null}
                    {fechada ? <Icone nome="trancado" tamanho={16} cor={plano ? cor.plano : cor.texto2} cheio /> : null}
                    <Text style={[estilos.nomeNoPainel, eAtual && { color: cor.texto }]} numberOfLines={2}>
                      {a.numero}. {a.nome}
                    </Text>
                    {vista ? <Icone nome="check" tamanho={16} cor={cor.destaque} /> : null}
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
  atrasDaFalha: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.88)' },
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
