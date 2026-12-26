import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCatalogo } from '@/api/consultas';
import { convidarParaOPush } from '@/api/push';
import { useSessao } from '@/api/sessao';
import { andamentoDe, fracaoDaAula, rotuloDoPlay } from '@/dominio/andamento';
import {
  disponivel,
  duracao,
  formatarMinutos,
  formatoDo,
  fotoDaAula,
  indicadoPara,
  iniciais,
  NIVEIS,
  NOME_DA_FAIXA,
  semelhantes,
  tamanhoDoArquivo,
  umVideoSo,
  type Aula,
  type Mentor,
  type Modulo,
  type Titulo,
} from '@/dominio/catalogo';
import { notaDe, passouCom, useEstado } from '@/dominio/estado';
import { fonteDaImagem } from '@/dominio/imagens';
import { rotaDaPaginaDoMentor } from '@/dominio/mentores';
import { Avaliar } from '@/ui/avaliar';
import { Avatar } from '@/ui/avatar';
import { AcaoVertical, BarraDeProgresso, Botao, BotaoDeIcone, Falha, Texto, tocar, Toque } from '@/ui/base';
import { voltar as voltarParaAntes } from '@/ui/cabecalho';
import { useCompartilhar } from '@/ui/compartilhar';
import { Escolha } from '@/ui/escolha';
import { Grade } from '@/ui/grade';
import { Icone } from '@/ui/icones';
import { Marca } from '@/ui/marca';
import { useEspacoDaBarra, useMedidas } from '@/ui/medidas';
import { Previa } from '@/ui/previa';
import { cor, esp, fonte, MARGEM, raio, tipo } from '@/ui/tema';

type Aba = 'aulas' | 'semelhantes';

/** A linha do voltar, no alto. */
const ALTURA_DO_TOPO = 56;
/** No tablet deitado, a parte da largura que fica com a prévia: o resto é das informações. */
const PARTE_DA_PREVIA = 0.6;
/** O vão entre as duas colunas de aulas do tablet deitado. */
const VAO_ENTRE_AULAS = esp.lg;

/**
 * A página de um conteúdo, como a de um título nos apps de vídeo: o trailer tocando sem som, o nome, a linha de
 * informações, o botão grande (Assistir, Continuar ou Ver de novo), o resumo, as ações (Minha lista, Avaliar,
 * Compartilhar) e as abas Aulas (por módulo, com a escolha do módulo como a de temporada) e Conteúdos semelhantes. Tudo
 * na largura toda da tela. No tablet deitado, a prévia sozinha encheria a tela: as informações ficam ao lado dela, e as
 * aulas, em duas colunas.
 */
export default function PaginaDoConteudo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { largura, tablet, deitado } = useMedidas();
  const espacoDaBarra = useEspacoDaBarra();
  const margens = useSafeAreaInsets();
  const { titulo, titulos, catalogo, top10, isPending, isError, error, refetch } = useCatalogo();
  const { pessoa } = useSessao();
  const compartilhar = useCompartilhar();
  const t = titulo(id);
  const progresso = useEstado((e) => (t ? e.dados.progresso[t.id] : undefined));
  const naLista = useEstado((e) => (t ? e.dados.lista.includes(t.id) : false));
  const comLembrete = useEstado((e) => (t ? e.dados.lembretes.includes(t.id) : false));
  const alternarLista = useEstado((e) => e.alternarLista);
  const alternarLembrete = useEstado((e) => e.alternarLembrete);
  const [aba, setAba] = useState<Aba>('aulas');
  const rolagem = useSharedValue(0);
  const aoRolar = useAnimatedScrollHandler((e) => {
    rolagem.value = e.contentOffset.y;
  });
  const barraSolida = useAnimatedStyle(() => ({ opacity: interpolate(rolagem.value, [120, 200], [0, 1], 'clamp') }));

  const parecidos = useMemo(() => (t ? semelhantes(t, titulos.filter(disponivel), 12) : []), [t, titulos]);

  const ladoALado = tablet && deitado;

  // O topo: o voltar sobre a capa e, ao rolar, a barra sólida com o nome do conteúdo (como nos apps de vídeo).
  const voltar = (
    <View style={[estilos.topo, { paddingTop: margens.top }]} pointerEvents="box-none">
      <Animated.View style={[StyleSheet.absoluteFill, estilos.fundoDoTopo, barraSolida]} pointerEvents="none" />
      <View style={estilos.linhaDoTopo} pointerEvents="box-none">
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltarParaAntes} fundo="rgba(5, 14, 11, 0.6)" />
        {t ? (
          <Animated.Text style={[estilos.nomeNoTopo, barraSolida]} numberOfLines={1} aria-hidden>
            {t.nome}
          </Animated.Text>
        ) : null}
      </View>
    </View>
  );

  if (!t) {
    return (
      <View style={[estilos.tela, { paddingTop: margens.top + 64 }]}>
        {voltar}
        {isPending ? null : isError ? (
          <Falha mensagem={error.message} aoTentar={() => void refetch()} />
        ) : (
          <Falha mensagem="Este conteúdo não está mais no app." />
        )}
      </View>
    );
  }

  const andamento = andamentoDe(t, progresso);
  const pronto = disponivel(t);
  const posicaoNoTop = top10.has(t.id) ? [...top10].indexOf(t.id) + 1 : 0;
  const faixa = pessoa?.faixa && indicadoPara(t, pessoa.faixa) ? NOME_DA_FAIXA[pessoa.faixa] : null;
  const categoria = catalogo?.categorias?.find((c) => c.id === t.categoria);
  const variosVideos = !umVideoSo(t);
  const abaAtual: Aba = variosVideos ? aba : 'semelhantes';
  const assistir = (aula?: string | null) =>
    router.push({ pathname: '/assistir/[id]', params: aula ? { id: t.id, aula } : { id: t.id } });

  return (
    <View style={estilos.tela}>
      <Animated.ScrollView
        onScroll={aoRolar}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: margens.top, paddingBottom: espacoDaBarra }}
        showsVerticalScrollIndicator={false}
      >
        <View style={ladoALado && estilos.ladoALado}>
          <Previa
            key={t.id}
            titulo={t}
            largura={ladoALado ? Math.round(largura * PARTE_DA_PREVIA) : largura}
            aoAssistir={pronto ? () => assistir(andamento?.aulaId) : null}
            rotuloDoPlay={`${rotuloDoPlay(progresso)}: ${t.nome}`}
          />

          <View style={[estilos.corpo, ladoALado && estilos.corpoAoLado]}>
            {t.original ? (
              <View style={estilos.original} accessible accessibilityLabel="Conteúdo original Alê Prates">
                <Marca soSimbolo altura={24} muda />
                <Text style={estilos.textoDoOriginal}>ORIGINAL ALÊ PRATES</Text>
              </View>
            ) : null}
            <Texto variante="titulo" accessibilityRole="header" style={tablet ? estilos.nomeNoTablet : estilos.nome}>
              {t.nome}
            </Texto>

            <View style={estilos.meta}>
              {faixa ? <Text style={[estilos.textoDaMeta, { color: cor.sucesso }]}>Indicado para você</Text> : null}
              <Text style={estilos.textoDaMeta}>{t.ano}</Text>
              <View style={estilos.etiqueta}>
                <Text style={estilos.textoDaEtiqueta}>N{t.nivel}</Text>
              </View>
              <Text style={estilos.textoDaMeta}>{duracao(t)}</Text>
              {categoria ? <Text style={estilos.textoDaMeta}>{categoria.nome}</Text> : null}
              <View style={estilos.etiqueta}>
                <Text style={estilos.textoDaEtiqueta}>Certificado</Text>
              </View>
            </View>

            {posicaoNoTop ? (
              <View style={estilos.linhaDoTop}>
                <View style={estilos.seloTop}>
                  <Text style={estilos.seloTopPequeno}>TOP</Text>
                  <Text style={estilos.seloTopNumero}>10</Text>
                </View>
                <Texto variante="corpoForte">{posicaoNoTop}º no app hoje</Texto>
              </View>
            ) : null}

            {pronto ? (
              <Botao
                rotulo={rotuloDoPlay(progresso)}
                icone="play"
                cheio
                aoTocar={() => assistir(andamento?.aulaId)}
                dica={andamento?.rotulo ? `Continua da aula ${andamento.rotulo}, ${andamento.nome}` : undefined}
              />
            ) : (
              <Botao
                rotulo={comLembrete ? 'Você vai ser avisado' : 'Me avise na estreia'}
                icone={comLembrete ? 'check' : 'sino'}
                cheio
                aoTocar={() => {
                  tocar();
                  alternarLembrete(t.id);
                  if (!comLembrete) convidarParaOPush('lembrete');
                }}
              />
            )}

            {andamento ? (
              <View style={estilos.andamento}>
                <BarraDeProgresso fracao={andamento.fracao} style={{ flex: 1 }} />
                <Texto variante="legenda">
                  {andamento.total ? `${andamento.vistos} de ${formatarMinutos(andamento.total)}` : ''}
                </Texto>
              </View>
            ) : null}

            {!pronto ? (
              <Texto variante="corpoForte" style={{ color: cor.destaque }}>
                {t.estreia ? `Estreia em ${t.estreia}` : 'Estreia em breve'}
              </Texto>
            ) : null}

            {andamento?.rotulo ? (
              <Texto variante="corpoForte">
                {andamento.rotulo} “{andamento.nome}”
              </Texto>
            ) : null}
            <Texto style={{ color: cor.texto }}>{andamento?.resumo ?? t.resumo}</Texto>
            <Texto variante="legenda">
              Nível {t.nivel}: {NIVEIS[t.nivel]}
            </Texto>
            {t.mentores.map((nome) => (
              <LinhaDoMentor key={nome} nome={nome} mentor={catalogo?.mentores.find((m) => m.nome === nome)} />
            ))}

            <View style={estilos.acoes}>
              <AcaoVertical
                icone={naLista ? 'check' : 'mais'}
                rotulo="Minha lista"
                ativo={naLista}
                dica={naLista ? 'Tira da Minha lista' : 'Põe na Minha lista'}
                aoTocar={() => {
                  tocar();
                  alternarLista(t.id);
                }}
              />
              <Avaliar tituloId={t.id} />
              <AcaoVertical icone="compartilhar" rotulo="Compartilhar" aoTocar={() => compartilhar(t)} />
            </View>
          </View>
        </View>

        <View style={estilos.abas} accessibilityRole="tablist">
          {variosVideos ? (
            <AbaDaPagina rotulo="Aulas" ativa={abaAtual === 'aulas'} aoTocar={() => setAba('aulas')} />
          ) : null}
          <AbaDaPagina
            rotulo="Conteúdos semelhantes"
            ativa={abaAtual === 'semelhantes'}
            aoTocar={() => setAba('semelhantes')}
          />
        </View>

        {abaAtual === 'aulas' ? (
          <Aulas titulo={t} aoAssistir={(aula) => assistir(aula.id)} />
        ) : (
          <Grade titulos={parecidos} top10={top10} />
        )}
        {umVideoSo(t) && pronto && t.modulos?.[0]?.aulas[0] ? (
          <View style={{ paddingHorizontal: MARGEM, marginTop: esp.lg, gap: esp.sm }}>
            <Toque
              accessibilityRole="link"
              onPress={() => abrirPerguntas(t.id, t.modulos![0].aulas[0].id)}
              style={estilos.avaliacao}
            >
              <Icone nome="conversa" tamanho={26} />
              <View style={{ flex: 1, gap: 2 }}>
                <Texto variante="corpoForte">Perguntas</Texto>
                <Texto variante="legenda">Tire uma dúvida com o mentor e veja as respostas</Texto>
              </View>
              <Icone nome="direita" tamanho={18} cor={cor.texto2} />
            </Toque>
            {t.modulos[0].perguntas?.length ? <LinhaDaAvaliacao titulo={t} modulo={t.modulos[0]} /> : null}
          </View>
        ) : null}
      </Animated.ScrollView>
      {voltar}
    </View>
  );
}

/** Quem ensina: a foto e o nome, com o caminho para a página do mentor. */
function LinhaDoMentor({ nome, mentor: m }: { nome: string; mentor: Mentor | undefined }) {
  const conteudo = (
    <>
      <Avatar foto={m?.foto} inicial={iniciais(nome)} tamanho={40} fundo={cor.camada3} />
      <View style={{ flex: 1 }}>
        <Texto variante="legenda">Com</Texto>
        <Texto variante="corpoForte" numberOfLines={1}>
          {nome}
        </Texto>
      </View>
    </>
  );
  if (!m) return <View style={estilos.mentor}>{conteudo}</View>;
  return (
    <Toque
      accessibilityRole="link"
      accessibilityLabel={`Com ${nome}${m.especialidade ? `, ${m.especialidade}` : ''}`}
      accessibilityHint="Abre a página do mentor"
      onPress={() => router.push(rotaDaPaginaDoMentor(m.id))}
      style={estilos.mentor}
    >
      {conteudo}
      <Icone nome="direita" tamanho={18} cor={cor.texto2} />
    </Toque>
  );
}

const abrirPerguntas = (id: string, aula: string) => router.push({ pathname: '/perguntas/[id]', params: { id, aula } });

function AbaDaPagina({ rotulo, ativa, aoTocar }: { rotulo: string; ativa: boolean; aoTocar: () => void }) {
  return (
    <Toque accessibilityRole="tab" accessibilityState={{ selected: ativa }} onPress={aoTocar} style={estilos.aba}>
      <View style={[estilos.marcaDaAba, ativa && { backgroundColor: cor.destaque }]} />
      <Text style={[estilos.rotuloDaAba, ativa && { color: cor.texto }]}>{rotulo}</Text>
    </Toque>
  );
}

/** As aulas do módulo escolhido (com a escolha do módulo quando há mais de um) e a avaliação do módulo. */
function Aulas({ titulo: t, aoAssistir }: { titulo: Titulo; aoAssistir: (aula: Aula) => void }) {
  const { largura, tablet, deitado } = useMedidas();
  const progresso = useEstado((e) => e.dados.progresso[t.id]);
  const modulos = t.modulos ?? [];
  const doProgresso = modulos.find((m) => m.aulas.some((a) => a.id === progresso?.aula))?.numero;
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);
  const numero = escolhido ?? doProgresso ?? modulos[0]?.numero ?? 1;
  const modulo = modulos.find((m) => m.numero === numero) ?? modulos[0];
  if (!modulo) return null;
  const emDuasColunas = tablet && deitado;
  const larguraDaAula = emDuasColunas ? Math.floor((largura - MARGEM * 2 - VAO_ENTRE_AULAS) / 2) : undefined;
  const larguraDaMiniatura = emDuasColunas ? 168 : tablet ? 200 : 132;

  return (
    <View style={{ paddingHorizontal: MARGEM, gap: esp.md }}>
      {modulos.length > 1 ? (
        <>
          <Toque
            accessibilityRole="button"
            accessibilityLabel={`Módulo ${modulo.numero}: ${modulo.nome}. Trocar de módulo`}
            onPress={() => setEscolhendo(true)}
            style={estilos.escolherModulo}
          >
            <Text style={estilos.textoDoModulo}>Módulo {modulo.numero}</Text>
            <Icone nome="baixo" tamanho={16} />
          </Toque>
          <Escolha
            aberta={escolhendo}
            rotulo="Módulos"
            aoFechar={() => setEscolhendo(false)}
            opcoes={modulos.map((m) => ({
              chave: String(m.numero),
              rotulo: `Módulo ${m.numero}`,
              ativa: m.numero === modulo.numero,
              aoEscolher: () => setEscolhido(m.numero),
            }))}
          />
        </>
      ) : null}
      <Texto variante="corpoForte">{modulo.nome}</Texto>
      <View style={[estilos.aulas, emDuasColunas && estilos.aulasEmDuasColunas]}>
        {modulo.aulas.map((aula) => {
          const fracao = fracaoDaAula(t, aula, progresso);
          const miniatura = fonteDaImagem(fotoDaAula(t, aula), larguraDaMiniatura, 16 / 9);
          return (
            <View key={aula.id} style={{ gap: esp.xs, width: larguraDaAula }}>
              <Toque
                accessibilityRole="button"
                accessibilityLabel={`Aula ${aula.numero}: ${aula.nome}, ${aula.minutos} minutos${fracao === 1 ? ', vista' : ''}`}
                accessibilityHint="Assiste a esta aula"
                onPress={() => aoAssistir(aula)}
                style={estilos.aula}
              >
                <View style={[estilos.miniatura, { width: larguraDaMiniatura }]}>
                  {miniatura ? (
                    <Image
                      source={miniatura}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                      recyclingKey={aula.id}
                      accessible={false}
                    />
                  ) : null}
                  <View style={estilos.playDaAula}>
                    <Icone nome="play" tamanho={16} cheio />
                  </View>
                  {fracao !== null ? <BarraDeProgresso fracao={fracao} style={estilos.barraDaAula} /> : null}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[estilos.nomeDaAula, tablet && { fontSize: 17, lineHeight: 22 }]} numberOfLines={3}>
                    {aula.numero}. {aula.nome}
                  </Text>
                  <View style={estilos.sobONome}>
                    {aula.minutos ? <Texto variante="legenda">{aula.minutos} min</Texto> : null}
                    {fracao === 1 ? <Icone nome="check" tamanho={16} cor={cor.sucesso} negrito /> : null}
                  </View>
                </View>
                {disponivel(t) ? (
                  <Toque
                    accessibilityRole="link"
                    accessibilityLabel={`Perguntas da aula ${aula.numero}: ${aula.nome}`}
                    onPress={() => abrirPerguntas(t.id, aula.id)}
                    style={estilos.perguntas}
                  >
                    <Icone nome="conversa" tamanho={22} cor={cor.texto2} />
                    <Text style={estilos.textoDasPerguntas}>Perguntas</Text>
                  </Toque>
                ) : null}
              </Toque>
              {aula.resumo ? (
                <Texto variante="legenda" style={{ color: cor.texto2 }} numberOfLines={3}>
                  {aula.resumo}
                </Texto>
              ) : null}
              {aula.materiais?.map((m) => (
                <Toque
                  key={m.url}
                  accessibilityRole="link"
                  accessibilityLabel={`Material de apoio: ${m.nome}, ${formatoDo(m)}, ${tamanhoDoArquivo(m.bytes)}`}
                  onPress={() => void WebBrowser.openBrowserAsync(m.url)}
                  style={estilos.material}
                >
                  <Icone nome="material" tamanho={20} cor={cor.texto2} />
                  <Text style={estilos.nomeDoMaterial} numberOfLines={1}>
                    {m.nome}
                  </Text>
                  <Texto variante="legenda">
                    {formatoDo(m)} · {tamanhoDoArquivo(m.bytes)}
                  </Texto>
                </Toque>
              ))}
            </View>
          );
        })}
      </View>
      {modulo.perguntas?.length ? <LinhaDaAvaliacao titulo={t} modulo={modulo} /> : null}
    </View>
  );
}

/** A avaliação do módulo: quantas perguntas e a melhor nota (aprovada com 7,0). */
function LinhaDaAvaliacao({ titulo: t, modulo }: { titulo: Titulo; modulo: Modulo }) {
  const prova = useEstado((e) => e.dados.provas[`${t.id}:${modulo.numero}`]);
  const passou = prova ? passouCom(prova.acertos, prova.total) : false;
  const perguntas = modulo.perguntas?.length ?? 0;
  return (
    <Toque
      accessibilityRole="button"
      onPress={() =>
        router.push({ pathname: '/avaliacao/[id]/[modulo]', params: { id: t.id, modulo: String(modulo.numero) } })
      }
      style={estilos.avaliacao}
    >
      <Icone nome="avaliacoes" tamanho={26} cor={passou ? cor.sucesso : cor.texto} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto variante="corpoForte">Avaliação do módulo {modulo.numero}</Texto>
        <Texto variante="legenda">
          {perguntas} {perguntas === 1 ? 'pergunta' : 'perguntas'}
          {prova ? ` · nota ${notaDe(prova.acertos, prova.total)}${passou ? ', aprovada' : ''}` : ' · aprova com 7,0'}
        </Texto>
      </View>
      <Icone nome="direita" tamanho={18} cor={cor.texto2} />
    </Toque>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  topo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start' },
  corpoAoLado: { flex: 1, paddingHorizontal: esp.lg },
  linhaDoTopo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    height: ALTURA_DO_TOPO,
    paddingLeft: esp.xxs,
  },
  fundoDoTopo: {
    backgroundColor: cor.fundo,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: cor.linha,
  },
  nomeNoTopo: { flex: 1, fontFamily: fonte.titulo, fontSize: 17, color: cor.texto, marginRight: esp.md },
  corpo: { paddingHorizontal: MARGEM, gap: esp.sm, marginTop: esp.sm },
  nome: { fontSize: 26, lineHeight: 30 },
  nomeNoTablet: { fontSize: 32, lineHeight: 37 },
  original: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  textoDoOriginal: { ...tipo.mini, color: cor.texto2, letterSpacing: 1.6 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: esp.sm, rowGap: 4 },
  textoDaMeta: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.texto2 },
  etiqueta: { borderWidth: 1, borderColor: cor.linhaForte, borderRadius: 3, paddingHorizontal: 5, paddingVertical: 1 },
  textoDaEtiqueta: { fontFamily: fonte.textoForte, fontSize: 11, color: cor.texto2 },
  linhaDoTop: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  seloTop: { width: 26, paddingVertical: 2, alignItems: 'center', backgroundColor: cor.destaque, borderRadius: 3 },
  seloTopPequeno: { fontFamily: fonte.textoNegrito, fontSize: 7, lineHeight: 8, color: cor.sobreDestaque },
  seloTopNumero: { fontFamily: fonte.display, fontSize: 12, lineHeight: 13, color: cor.sobreDestaque },
  andamento: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  mentor: { flexDirection: 'row', alignItems: 'center', gap: esp.sm, minHeight: 56 },
  acoes: { flexDirection: 'row', justifyContent: 'flex-start', gap: esp.xs, marginTop: esp.xs, marginLeft: -esp.xs },
  abas: {
    flexDirection: 'row',
    gap: esp.lg,
    paddingHorizontal: MARGEM,
    marginTop: esp.lg,
    marginBottom: esp.md,
    borderTopWidth: 2,
    borderTopColor: cor.linha,
  },
  aba: { minHeight: 48, justifyContent: 'center' },
  marcaDaAba: {
    position: 'absolute',
    top: -2,
    left: 0,
    right: 0,
    height: 4,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  rotuloDaAba: { fontFamily: fonte.textoNegrito, fontSize: 16, color: cor.texto3, paddingTop: esp.xs },
  escolherModulo: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    minHeight: 44,
    paddingHorizontal: esp.md,
    backgroundColor: cor.camada2,
    borderRadius: raio.botao,
  },
  textoDoModulo: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
  aulas: { gap: esp.md },
  aulasEmDuasColunas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: VAO_ENTRE_AULAS, rowGap: esp.md },
  aula: { flexDirection: 'row', alignItems: 'center', gap: esp.sm, minHeight: 72 },
  miniatura: {
    aspectRatio: 16 / 9,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: cor.camada2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playDaAula: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(5, 14, 11, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(237, 242, 239, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 2,
  },
  barraDaAula: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 },
  sobONome: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  perguntas: { minWidth: 60, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  textoDasPerguntas: { fontFamily: fonte.textoMedio, fontSize: 11, lineHeight: 14, color: cor.texto2 },
  nomeDaAula: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  material: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    minHeight: 44,
    paddingHorizontal: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  nomeDoMaterial: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14, color: cor.texto },
  avaliacao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 64,
    padding: esp.md,
    borderRadius: raio.campo,
    borderWidth: 1,
    borderColor: cor.linha,
    backgroundColor: cor.camada,
  },
});
