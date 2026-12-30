import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { denunciaDe, useDenunciados } from '@/api/comunidade';
import { useCatalogo, useInicioDaComunidade, usePaginaDoMentor } from '@/api/consultas';
import { useSituacaoCom } from '@/api/mensagens';
import { deixarRecado, useMinhasPerguntas, useRecado } from '@/api/perguntas';
import { useSessao } from '@/api/sessao';
import { conteudosDoMentor, idDaRotaDoMentor, primeiroNome, principalDoMentor } from '@/dominio/catalogo';
import { idsParaContinuar, useEstado } from '@/dominio/estado';
import { recadoDaDenuncia } from '@/dominio/comunidade';
import { contagem } from '@/dominio/formatos';
import {
  aulaParaPerguntar,
  caminhoPelosConteudos,
  daParaPerguntar,
  linksDoMentor,
  paragrafosDoSobre,
  quantosConcluiu,
  type ParteDoMentor,
} from '@/dominio/mentores';
import { podePerguntar as podePerguntarNoApp } from '@/dominio/perguntas';
import { BotaoDeIcone, Botao, Falha, Texto, Toque, Vazio } from '@/ui/base';
import { DialogoDeBloqueio, type AlvoParaBloquear } from '@/ui/bloquear';
import { Cabecalho, voltar } from '@/ui/cabecalho';
import { CapaDoMentor } from '@/ui/capa-do-mentor';
import { FolhaDeDenuncia, type AlvoParaDenunciar } from '@/ui/denunciar';
import { Folha } from '@/ui/folha';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { ALTURA_DO_INDICE, IndiceDoMentor, type ItemDoIndice } from '@/ui/indice-do-mentor';
import { useEspacoDaBarra, useLarguraDaColuna, useMedidas } from '@/ui/medidas';
import { MenuDaPergunta, type PerguntaTocada } from '@/ui/menu-da-pergunta';
import { abrirConversa } from '@/ui/mensagens/abrir';
import { useMensagensNoAr } from '@/ui/mensagens/icone';
import {
  ConteudosDoMentor,
  ConviteParaPerguntar,
  DuvidasDoMentor,
  MentorNaComunidade,
  OutrosMentores,
  SobreOMentor,
} from '@/ui/partes-do-mentor';
import { Recado } from '@/ui/perguntas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/** A linha do voltar e do ⋯ sobre a foto. */
const ALTURA_DO_TOPO = 56;
/** Até quando o toque num item do índice segura a marca nele, enquanto a página desce. */
const ROLAGEM_LONGA = 900;
/** Quem chegou numa parte pedida continua nela enquanto o resto da página termina de entrar. */
const CHEGANDO = 2500;

/**
 * A página de um mentor, a única dele no app (a do site: portal/paginas/mentor-pagina.ts; decisão do dono, 22/12/2026):
 * a capa com o rosto e os botões de assistir e de perguntar; o índice fixo; os conteúdos, com o caminho da pessoa por
 * eles; as dúvidas que ele respondeu nas aulas; o que ele faz na comunidade; o "Sobre"; e os outros mentores. Quem toca
 * no mentor na comunidade chega aqui já na parte dela (parte=comunidade).
 *
 * A capa, os conteúdos e o "Sobre" vêm do catálogo; as dúvidas e a comunidade, de GET /comunidade/mentores/{id}. Uma
 * parte sem nada não aparece, nem no índice: o mentor sem acesso fica sem a comunidade e sem o Perguntar. O "Mandar
 * mensagem" (no ⋯ e na parte da comunidade) só aparece se ele ligou as mensagens: as dúvidas das aulas continuam no
 * Perguntar.
 */
export default function PaginaDoMentor() {
  const { id, parte } = useLocalSearchParams<{ id: string; parte?: ParteDoMentor }>();
  const idDoMentor = idDaRotaDoMentor(id);
  const { catalogo, titulos, titulo, titulosDe, isPending, isError, error, isRefetching, refetch } = useCatalogo();
  const consulta = usePaginaDoMentor(idDoMentor);
  const inicio = useInicioDaComunidade().data;
  const { pessoa } = useSessao();
  const progresso = useEstado((e) => e.dados.progresso);
  const denunciados = useDenunciados((s) => s.itens);
  const recado = useRecado((r) => r.recado);
  const { largura } = useMedidas();
  // Com o tablet deitado, a foto da capa e as fileiras vão até a borda da tela: o resto fica na coluna.
  const coluna = useLarguraDaColuna();
  const recuo = (largura - coluna) / 2;
  const naColuna = { width: coluna, alignSelf: 'center' } as const;
  const margens = useSafeAreaInsets();
  const espacoDaBarra = useEspacoDaBarra();
  const [agora] = useState(Date.now);

  const [menu, setMenu] = useState(false);
  const [duvidaTocada, setDuvidaTocada] = useState<PerguntaTocada | null>(null);
  const [denunciar, setDenunciar] = useState<AlvoParaDenunciar | null>(null);
  const [bloqueio, setBloqueio] = useState<AlvoParaBloquear | null>(null);
  const [bloqueou, setBloqueou] = useState(false);

  // ——— A rolagem: o índice marca a parte que está na tela, e o toque nele desce até a parte ———
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const vistaDaCapa = useRef<ComponentRef<typeof View>>(null);
  const vistas = useRef<Partial<Record<ParteDoMentor, ComponentRef<typeof View>>>>({});
  /** Em que altura da página cada parte começa. */
  const lugares = useRef<Partial<Record<ParteDoMentor, number>>>({});
  const pedida = useRef<ParteDoMentor | null>(parte ?? null);
  const segurando = useRef(0);
  const alturaDaCapa = useRef(0);
  const tela = useRef({ y: 0, visivel: 0 });
  const altoDaPagina = useRef(0);
  const [atual, setAtual] = useState<ParteDoMentor | null>(null);
  const [preso, setPreso] = useState(false);

  useEffect(() => {
    const relogio = setTimeout(() => (pedida.current = null), CHEGANDO);
    return () => clearTimeout(relogio);
  }, []);
  useEffect(() => () => deixarRecado(null), []);

  const m = catalogo?.mentores.find((x) => x.id === idDoMentor);
  const dados = useMemo(() => {
    if (!m) return null;
    const conteudos = conteudosDoMentor(m, titulos);
    const continuar = titulosDe(idsParaContinuar(progresso));
    return {
      conteudos,
      itens: caminhoPelosConteudos(conteudos, progresso, new Set(continuar.map((t) => t.id)), catalogo),
      feitos: quantosConcluiu(conteudos, progresso),
      principal: principalDoMentor(conteudos, continuar),
      comAula: conteudos.filter(daParaPerguntar),
      temSobre: paragrafosDoSobre(m).length > 0 || linksDoMentor(m).length > 0,
    };
  }, [m, titulos, titulosDe, progresso, catalogo]);

  // O código do perfil dele na comunidade: denunciado, o servidor deixa de mandar o perfil, e o recado continua.
  const [codigo, setCodigo] = useState<string | null>(null);
  const doServidor = consulta.data?.perfil ?? null;
  if (doServidor && doServidor.membro.codigo !== codigo) setCodigo(doServidor.membro.codigo);
  const comMensagens = useMensagensNoAr() && !!doServidor && !consulta.data?.suaPagina;
  const { data: situacao } = useSituacaoCom(doServidor?.membro.codigo, comMensagens);
  // A página não diz de quem é cada dúvida: as minhas saem das minhas perguntas, e nelas não há o que denunciar.
  const perguntaNoApp = podePerguntarNoApp(pessoa);
  const minhas = useMinhasPerguntas(perguntaNoApp && !!consulta.data?.duvidas.length).data?.perguntas;

  if (!m || !dados) {
    return (
      <View style={estilos.tela}>
        <Cabecalho titulo="Mentor" />
        {isPending ? (
          <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
        ) : isError ? (
          <Falha mensagem={error.message} aoTentar={() => void refetch()} />
        ) : (
          <Vazio
            icone="perfil"
            titulo="Não encontramos este mentor"
            texto="Os conteúdos desta pessoa podem ter saído do app. Busque por um tema ou por outro mentor."
            acao={<Botao rotulo="Buscar" icone="buscar" tipo="secundario" aoTocar={() => router.navigate('/buscar')} />}
          />
        )}
      </View>
    );
  }

  const nome = primeiroNome(m.nome);
  const pagina = consulta.data;
  const sua = !!pagina?.suaPagina;
  const denunciou = denunciaDe(denunciados, 'perfil', codigo);
  const perfil = denunciou || bloqueou ? null : doServidor;
  const duvidas = pagina?.duvidas ?? [];
  const temas = (sua ? inicio?.meuPerfil?.temas : null) ?? perfil?.temas ?? [];
  const perguntavel = !!pagina?.responde && !sua && perguntaNoApp && dados.comAula.length > 0;
  const naComunidade = perfil && (sua || perfil.conversas.length || perfil.respostas.length) ? perfil : null;
  const entrou = !inicio || inicio.aceitouRegras || inicio.somenteLeitura;
  const podeDenunciar = !!perfil && !sua && !!inicio && !inicio.somenteLeitura;
  const mandarPara = perfil && comMensagens && situacao?.recebe ? perfil.membro.codigo : null;
  const aoMandar = mandarPara ? () => abrirConversa(mandarPara) : null;

  const partes: ItemDoIndice[] = [];
  if (dados.conteudos.length) partes.push({ id: 'conteudos', nome: 'Conteúdos' });
  if (duvidas.length) partes.push({ id: 'duvidas', nome: 'Dúvidas' });
  if (naComunidade) partes.push({ id: 'comunidade', nome: 'Comunidade' });
  if (dados.temSobre) partes.push({ id: 'sobre', nome: 'Sobre' });
  const temIndice = partes.length > 1;

  function descerAte(qual: ParteDoMentor, animado: boolean) {
    const y = lugares.current[qual];
    if (y === undefined) return;
    segurando.current = Date.now() + (animado ? ROLAGEM_LONGA : 120);
    setAtual(qual);
    rolagem.current?.scrollTo({ y: Math.max(0, y - (temIndice ? ALTURA_DO_INDICE : 0)), animated: animado });
  }

  function montou(qual: ParteDoMentor, vista: ComponentRef<typeof View> | null) {
    if (vista) vistas.current[qual] = vista;
    else delete vistas.current[qual];
  }

  /**
   * A página mudou de tamanho (uma parte entrou, saiu ou cresceu): mede de novo onde cada uma começa, desce até a pedida
   * na chegada e acerta a marca do índice, sem esperar a pessoa rolar. Atrás de outra tela não há o que medir: fica para
   * quando ela voltar para a frente.
   */
  function remedir(alto: number) {
    if (alto) altoDaPagina.current = alto;
    vistaDaCapa.current?.measureInWindow((_x, topo, _largura, altura) => {
      if (!altura) return;
      for (const p of partes)
        vistas.current[p.id]?.measureInWindow((_x2, y) => {
          lugares.current[p.id] = y - topo;
        });
      setTimeout(() => {
        const qual = pedida.current;
        if (qual && vistas.current[qual]) descerAte(qual, false);
        else if (tela.current.visivel) marcar(altoDaPagina.current);
      }, 40);
    });
  }

  /** Marca no índice a parte que está na tela (no fim da página, a última). */
  function marcar(alto: number) {
    const { y, visivel } = tela.current;
    if (Date.now() < segurando.current) return;
    const noFim = y > 0 && y + visivel >= alto - 24;
    const linha = y + ALTURA_DO_INDICE + visivel * 0.25;
    let naTela: ParteDoMentor | null = partes[0]?.id ?? null;
    for (const p of partes) if ((lugares.current[p.id] ?? Infinity) <= linha) naTela = p.id;
    setAtual(noFim ? (partes.at(-1)?.id ?? null) : naTela);
  }

  function aoRolar(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    if (!layoutMeasurement.height) return;
    tela.current = { y: contentOffset.y, visivel: layoutMeasurement.height };
    setPreso(contentOffset.y >= alturaDaCapa.current - ALTURA_DO_TOPO);
    marcar(contentSize.height);
  }

  function perguntarAoMentor() {
    const daVez = dados!.comAula.find((t) => t.id === dados!.principal?.titulo.id) ?? dados!.comAula[0];
    router.push({
      pathname: '/perguntar',
      params: { mentor: m!.id, conteudo: daVez.id, aula: aulaParaPerguntar(daVez, progresso)?.id ?? '' },
    });
  }

  const botaoDaCapa = perguntavel
    ? { rotulo: 'Perguntar', nome: `Perguntar a ${nome}`, aoTocar: perguntarAoMentor }
    : sua
      ? { rotulo: 'Responder', nome: 'Responder perguntas', aoTocar: () => router.push('/mentor') }
      : null;

  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]}>
      <AoVoltarParaAFrente fazer={() => remedir(altoDaPagina.current)} />
      <AoPedirUmaParte parte={parte} descer={(qual) => descerAte(qual, true)} />
      <ScrollView
        ref={rolagem}
        stickyHeaderIndices={temIndice ? [1] : undefined}
        onScroll={aoRolar}
        onContentSizeChange={(_largura, alto) => remedir(alto)}
        onScrollBeginDrag={() => {
          pedida.current = null;
          segurando.current = 0;
        }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: espacoDaBarra + esp.md }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching || consulta.isRefetching}
            onRefresh={() => {
              void refetch();
              void consulta.refetch();
            }}
            tintColor={cor.texto}
            colors={[cor.destaque]}
            progressBackgroundColor={cor.camada2}
          />
        }
      >
        <View
          ref={vistaDaCapa}
          onLayout={(e) => {
            alturaDaCapa.current = e.nativeEvent.layout.height || alturaDaCapa.current;
          }}
        >
          <CapaDoMentor
            mentor={m}
            largura={largura}
            coluna={coluna}
            linha={dados.conteudos.length ? contagem(dados.conteudos.length, 'conteúdo', 'conteúdos') : ''}
            conteudo={dados.principal}
            aoAssistir={(t, toca) =>
              router.push({ pathname: toca ? '/assistir/[id]' : '/conteudo/[id]', params: { id: t.id } })
            }
            acao={botaoDaCapa}
          />
        </View>

        {temIndice ? (
          <IndiceDoMentor
            largura={coluna}
            partes={partes}
            atual={partes.some((p) => p.id === atual) ? atual : partes[0].id}
            preso={preso}
            aoIr={(qual) => {
              pedida.current = null;
              descerAte(qual, true);
            }}
          />
        ) : null}

        <View style={naColuna}>
          {sua ? (
            <Nota
              icone="mostrar"
              texto="Esta é a sua página, como os líderes veem. A foto, a bio e os links quem muda é a equipe da plataforma."
            />
          ) : null}

          {dados.conteudos.length ? (
            <Parte id="conteudos" aoMontar={montou}>
              <ConteudosDoMentor itens={dados.itens} nome={nome} feitos={dados.feitos} />
            </Parte>
          ) : null}
        </View>

        {duvidas.length ? (
          <Parte id="duvidas" aoMontar={montou}>
            <DuvidasDoMentor
              mentor={m}
              duvidas={duvidas}
              largura={coluna}
              recuo={recuo}
              daParaDenunciar={(d) => perguntaNoApp && !minhas?.some((p) => p.id === d)}
              aoMenu={setDuvidaTocada}
            />
          </Parte>
        ) : null}

        <View style={naColuna}>
          <ConviteParaPerguntar
            nome={nome}
            temas={temas}
            sua={sua && !!perfil && entrou}
            podePerguntar={perguntavel}
            aoPerguntar={perguntarAoMentor}
            aoEditar={() => router.push('/perfil-na-comunidade')}
            junto={duvidas.length > 0}
          />

          {naComunidade ? (
            <Parte id="comunidade" aoMontar={montou}>
              <MentorNaComunidade
                perfil={naComunidade}
                nome={nome}
                sua={sua}
                entrou={entrou}
                agora={agora}
                nomeDoConteudo={(c) => titulo(c)?.nome ?? null}
                aoMandar={aoMandar}
                aoMenu={podeDenunciar ? () => setMenu(true) : null}
              />
            </Parte>
          ) : null}
          {denunciou ? (
            <Nota icone="denunciar" texto={recadoDaDenuncia('perfil', denunciou)} />
          ) : bloqueou ? (
            <Nota
              icone="bloquear"
              texto={`Você bloqueou ${nome} na comunidade. Os conteúdos continuam aqui.`}
              acao={{ rotulo: 'Ver as pessoas bloqueadas', aoTocar: () => router.push('/pessoas-bloqueadas') }}
            />
          ) : null}

          {consulta.isError && !pagina ? (
            <Nota
              icone="alerta"
              texto={`As dúvidas e as conversas de ${nome} não abriram agora.`}
              acao={{ rotulo: 'Tentar de novo', aoTocar: () => void consulta.refetch() }}
            />
          ) : consulta.isPending ? (
            <ActivityIndicator
              color={cor.texto2}
              style={{ marginTop: esp.xl }}
              accessibilityLabel={`Abrindo as dúvidas e as conversas de ${nome}`}
            />
          ) : null}

          {dados.temSobre ? (
            <Parte id="sobre" aoMontar={montou}>
              <SobreOMentor mentor={m} />
            </Parte>
          ) : null}
        </View>
        <OutrosMentores mentores={catalogo?.mentores ?? []} menos={m.id} recuo={recuo} />
      </ScrollView>

      <TopoDaPagina
        nome={m.nome}
        topo={margens.top}
        escondido={temIndice && preso}
        solido={!temIndice && preso}
        aoMenu={podeDenunciar || aoMandar ? () => setMenu(true) : null}
      />

      {recado ? (
        <View style={[estilos.recado, { bottom: espacoDaBarra - esp.md }]}>
          <Recado texto={recado} aoFechar={() => deixarRecado(null)} />
          <Toque
            accessibilityRole="link"
            onPress={() => {
              deixarRecado(null);
              router.push('/minhas-perguntas');
            }}
            style={estilos.verMinhas}
          >
            <Text style={estilos.textoDoLink}>Ver as minhas perguntas</Text>
          </Toque>
        </View>
      ) : null}

      <Folha
        aberta={menu}
        titulo={m.nome}
        itens={[
          ...(aoMandar
            ? [{ chave: 'mensagem', rotulo: 'Mandar mensagem', icone: 'conversa' as const, aoTocar: aoMandar }]
            : []),
          ...(podeDenunciar
            ? [
                {
                  chave: 'denunciar',
                  rotulo: 'Denunciar o perfil',
                  icone: 'denunciar' as const,
                  perigo: true,
                  aoTocar: () => setDenunciar(codigo ? { tipo: 'perfil', id: codigo } : null),
                },
                {
                  chave: 'bloquear',
                  rotulo: `Bloquear ${nome} na comunidade`,
                  icone: 'bloquear' as const,
                  perigo: true,
                  aoTocar: () => setBloqueio(codigo ? { codigo, nome: m.nome } : null),
                },
              ]
            : []),
        ]}
        aoFechar={() => setMenu(false)}
      />
      <FolhaDeDenuncia alvo={denunciar} aoFechar={() => setDenunciar(null)} />
      <MenuDaPergunta pergunta={duvidaTocada} aoFechar={() => setDuvidaTocada(null)} />
      {/* A comunidade dele some para você; os conteúdos e as dúvidas das aulas continuam. */}
      <DialogoDeBloqueio alvo={bloqueio} aoFechar={() => setBloqueio(null)} aoBloquear={() => setBloqueou(true)} />
    </View>
  );
}

/** Avisa quando a tela volta para a frente (a pessoa fechou a que estava por cima). */
function AoVoltarParaAFrente({ fazer }: { fazer: () => void }) {
  const naFrente = useIsFocused();
  const avisar = useEffectEvent(fazer);
  useEffect(() => {
    if (naFrente) avisar();
  }, [naFrente]);
  return null;
}

/** Um link pediu uma parte com a página já aberta (na chegada, quem desce é a medição, quando as partes entram). */
function AoPedirUmaParte({ parte, descer }: { parte?: ParteDoMentor; descer: (parte: ParteDoMentor) => void }) {
  const pedir = useEffectEvent(descer);
  useEffect(() => {
    if (parte) pedir(parte);
  }, [parte]);
  return null;
}

/** Uma parte da página, que o índice mede para descer até ela. */
function Parte({
  id,
  aoMontar,
  children,
}: {
  id: ParteDoMentor;
  aoMontar: (id: ParteDoMentor, vista: ComponentRef<typeof View> | null) => void;
  children: ReactNode;
}) {
  return (
    // Sem collapsable, o Android pode juntar esta vista à de cima, e não haveria o que medir.
    <View ref={(v) => aoMontar(id, v)} collapsable={false}>
      {children}
    </View>
  );
}

/**
 * O voltar e o ⋯ sobre a foto. Quando o índice chega ao alto, saem (o índice traz o voltar); sem índice, viram uma barra
 * com o nome, como na página do conteúdo.
 */
function TopoDaPagina({
  nome,
  topo,
  escondido,
  solido,
  aoMenu,
}: {
  nome: string;
  topo: number;
  escondido: boolean;
  solido: boolean;
  aoMenu: (() => void) | null;
}) {
  const saindo = useAnimatedStyle(() => ({ opacity: withTiming(escondido ? 0 : 1, { duration: 160 }) }), [escondido]);
  const barra = useAnimatedStyle(() => ({ opacity: withTiming(solido ? 1 : 0, { duration: 160 }) }), [solido]);
  return (
    <Animated.View
      style={[estilos.topo, { top: topo }, saindo]}
      pointerEvents={escondido ? 'none' : 'box-none'}
      aria-hidden={escondido}
    >
      <Animated.View style={[StyleSheet.absoluteFill, estilos.fundoDoTopo, barra]} pointerEvents="none" />
      <View style={estilos.linhaDoTopo} pointerEvents={escondido ? 'none' : 'box-none'}>
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltar} fundo="rgba(5, 14, 11, 0.6)" />
        <Animated.Text style={[estilos.nomeNoTopo, barra]} numberOfLines={1} aria-hidden>
          {nome}
        </Animated.Text>
        {aoMenu ? (
          <BotaoDeIcone
            icone="reticencias"
            rotulo="Mais opções desta página"
            aoTocar={aoMenu}
            fundo="rgba(5, 14, 11, 0.6)"
          />
        ) : null}
      </View>
    </Animated.View>
  );
}

/** Um aviso da própria página (a sua página, a denúncia, o bloqueio, o que não abriu). */
function Nota({
  icone,
  texto,
  acao,
}: {
  icone: NomeDoIcone;
  texto: string;
  acao?: { rotulo: string; aoTocar: () => void };
}) {
  return (
    <View style={estilos.nota} role="status">
      <Icone nome={icone} tamanho={20} cor={cor.texto2} />
      <View style={{ flex: 1 }}>
        <Texto style={{ fontSize: 14, lineHeight: 20 }}>{texto}</Texto>
        {acao ? (
          <Toque accessibilityRole="button" onPress={acao.aoTocar} style={estilos.acaoDaNota}>
            <Text style={estilos.textoDoLink}>{acao.rotulo}</Text>
          </Toque>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  topo: { position: 'absolute', left: 0, right: 0 },
  fundoDoTopo: {
    backgroundColor: cor.fundo,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: cor.linha,
  },
  linhaDoTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    height: ALTURA_DO_TOPO,
    paddingHorizontal: esp.xs,
  },
  nomeNoTopo: { pointerEvents: 'none', flex: 1, fontFamily: fonte.titulo, fontSize: 17, color: cor.texto },
  nota: {
    flexDirection: 'row',
    gap: esp.sm,
    marginTop: esp.lg,
    marginHorizontal: MARGEM,
    padding: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  acaoDaNota: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', marginBottom: -esp.sm },
  textoDoLink: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.destaque },
  recado: {
    position: 'absolute',
    left: MARGEM,
    right: MARGEM,
    alignSelf: 'center',
    maxWidth: 560,
    borderRadius: raio.campo,
    backgroundColor: cor.camada3,
  },
  verMinhas: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center', paddingHorizontal: esp.md },
});
