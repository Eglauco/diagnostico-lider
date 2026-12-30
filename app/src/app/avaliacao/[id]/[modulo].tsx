import { useQueryClient } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, chaveNova, ErroDaApi } from '@/api/cliente';
import { useCatalogo } from '@/api/consultas';
import { foraDoPlano } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import type { ResultadoDaTentativa } from '@/api/tipos';
import { avaliacoesQueFaltam, depoisDaAvaliacao, vistasDe } from '@/dominio/aulas-vistas';
import { aulasDe, type Modulo, type Pergunta, type Titulo } from '@/dominio/catalogo';
import { notaDe, passouCom, useEstado } from '@/dominio/estado';
import { oQueFechou } from '@/dominio/planos';
import { BarraDeProgresso, Botao, BotaoDeIcone, Falha, Texto, tocar, Toque } from '@/ui/base';
import { voltar } from '@/ui/cabecalho';
import { Icone } from '@/ui/icones';
import { cor, esp, fonte, MARGEM, noPeDaTela, raio } from '@/ui/tema';

const LETRAS = 'ABCDEFGHIJ';
/** Os segundos que o servidor aceita, de uma pergunta e da avaliação inteira. */
const MAIOR_TEMPO = 86_400;

type Etapa = 'perguntas' | 'corrigindo' | 'erro' | 'nota';
type ErroDaNota = 'rede' | 'saiu' | 'invalida' | 'fechada';

/** O que vai para a correção (o mesmo formato do site): a alternativa marcada e o tempo de cada pergunta. */
interface TentativaPronta {
  chave: string;
  conteudo: string;
  modulo: number;
  duracao: number;
  aparelho: 'CELULAR';
  respostas: { pergunta: string; alternativa: string | null; segundos: number }[];
}

/**
 * As tentativas que terminaram sem nota (a rede caiu antes de a nota chegar), enquanto o app está aberto: ao voltar
 * à avaliação, as respostas voltam e a nota é pedida de novo com a mesma chave (o servidor não conta duas vezes).
 */
const SEM_NOTA = new Map<string, TentativaPronta>();

/**
 * A avaliação de um módulo, uma pergunta por tela (como os testes dos apps de estudo): as alternativas grandes, o
 * voltar para trocar a resposta, e no fim a nota, que o servidor dá (o app não sabe o gabarito). Vale a melhor
 * tentativa; as respostas certas não aparecem.
 */
export default function Avaliacao() {
  const { id, modulo: moduloDaRota } = useLocalSearchParams<{ id: string; modulo: string }>();
  const { titulo: tituloDe, isError: semCatalogo, isPending } = useCatalogo();
  const numero = Number(moduloDaRota);
  const titulo = tituloDe(id);
  const mod = titulo?.modulos?.find((m) => m.numero === numero) ?? null;

  // Do plano pago: quem mostra o que há ali dentro é a página do conteúdo.
  if (titulo && mod?.perguntasFechadas && !mod.perguntas?.length)
    return <Redirect href={{ pathname: '/conteudo/[id]', params: { id: titulo.id, avaliacao: String(mod.numero) } }} />;

  const problema = !titulo
    ? isPending
      ? null
      : semCatalogo
        ? 'Não deu para carregar os conteúdos. Confira a sua conexão e tente de novo.'
        : 'Esta avaliação não existe ou saiu do app.'
    : !mod?.perguntas?.length
      ? 'Este módulo ainda não tem avaliação.'
      : null;

  if (!titulo || !mod || problema) {
    return (
      <View style={estilos.tela}>
        <Topo titulo={titulo} numero={mod?.numero ?? null} />
        {problema ? (
          <Falha mensagem={problema} />
        ) : (
          <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
        )}
      </View>
    );
  }
  // A chave: outro módulo é outra avaliação, do zero (ou com a tentativa dele que ficou sem nota).
  return <Prova key={`${titulo.id}:${mod.numero}`} titulo={titulo} modulo={mod} />;
}

function Topo({ titulo, numero }: { titulo: Titulo | null; numero: number | null }) {
  const margens = useSafeAreaInsets();
  return (
    <View style={[estilos.topo, { paddingTop: margens.top }]}>
      <BotaoDeIcone icone="fechar" rotulo="Sair da avaliação" aoTocar={voltar} />
      <View style={{ flex: 1 }}>
        <Text style={estilos.tituloDoTopo} numberOfLines={1}>
          {numero ? `Avaliação do módulo ${numero}` : 'Avaliação'}
        </Text>
        {titulo ? (
          <Texto variante="mini" numberOfLines={1}>
            {titulo.nome}
          </Texto>
        ) : null}
      </View>
    </View>
  );
}

function Prova({ titulo, modulo: mod }: { titulo: Titulo; modulo: Modulo }) {
  const margens = useSafeAreaInsets();
  const cliente = useQueryClient();
  const { atualizar } = useSessao();
  const salvarProva = useEstado((e) => e.salvarProva);
  const progresso = useEstado((e) => e.dados.progresso[titulo.id]);
  const provas = useEstado((e) => e.dados.provas);
  const numero = mod.numero;
  const perguntas: Pergunta[] = mod.perguntas ?? [];

  // A tentativa deste módulo que ficou sem nota (a rede caiu): volta com as respostas e pede a nota de novo.
  const [guardada] = useState(() => SEM_NOTA.get(`${titulo.id}:${numero}`) ?? null);
  const [inicio] = useState(() => ({
    chave: guardada?.chave ?? chaveNova(),
    agora: Date.now(),
    respostas: Object.fromEntries(
      (guardada?.respostas ?? []).filter((r) => r.alternativa).map((r) => [r.pergunta, r.alternativa as string]),
    ),
    tempos: Object.fromEntries((guardada?.respostas ?? []).map((r) => [r.pergunta, r.segundos])),
  }));

  const [indice, setIndice] = useState(guardada ? Math.max(0, perguntas.length - 1) : 0);
  const [respostas, setRespostas] = useState<Record<string, string>>(inicio.respostas);
  const [etapa, setEtapa] = useState<Etapa>(guardada ? 'corrigindo' : 'perguntas');
  const [erro, setErro] = useState<ErroDaNota>('rede');
  const [resultado, setResultado] = useState<ResultadoDaTentativa | null>(null);

  const chave = useRef(inicio.chave);
  const comecou = useRef(inicio.agora);
  const desdeAPergunta = useRef(inicio.agora);
  const tempos = useRef<Record<string, number>>(inicio.tempos);
  const pronta = useRef<TentativaPronta | null>(guardada);
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);

  const pergunta = perguntas[indice] ?? null;
  const marcada = pergunta ? (respostas[pergunta.id] ?? null) : null;
  const ultima = indice >= perguntas.length - 1;

  const pedirAoAbrir = useEffectEvent(() => {
    if (guardada) void pedirNota(guardada);
  });
  useEffect(() => {
    pedirAoAbrir();
  }, []);

  function contarTempo() {
    const agora = Date.now();
    if (pergunta)
      tempos.current[pergunta.id] = (tempos.current[pergunta.id] ?? 0) + (agora - desdeAPergunta.current) / 1000;
    desdeAPergunta.current = agora;
  }

  function irPara(i: number) {
    contarTempo();
    setIndice(i);
    rolagem.current?.scrollTo({ y: 0, animated: false });
  }

  function avancar() {
    if (!marcada || etapa !== 'perguntas') return;
    if (!ultima) {
      irPara(indice + 1);
      return;
    }
    contarTempo();
    const redondo = (s: number) => Math.min(MAIOR_TEMPO, Math.max(0, Math.round(s)));
    corrigir({
      chave: chave.current,
      conteudo: titulo.id,
      modulo: numero,
      duracao: redondo((Date.now() - comecou.current) / 1000),
      aparelho: 'CELULAR',
      respostas: perguntas.map((p) => ({
        pergunta: p.id,
        alternativa: respostas[p.id] ?? null,
        segundos: redondo(tempos.current[p.id] ?? 0),
      })),
    });
  }

  function corrigir(tentativa: TentativaPronta) {
    setEtapa('corrigindo');
    void pedirNota(tentativa);
  }

  /** Manda as respostas e espera a nota (guardando a tentativa até ela chegar). */
  async function pedirNota(tentativa: TentativaPronta) {
    pronta.current = tentativa;
    const chaveDoModulo = `${tentativa.conteudo}:${tentativa.modulo}`;
    SEM_NOTA.set(chaveDoModulo, tentativa);
    try {
      const r = await api<ResultadoDaTentativa>('/api/portal/tentativas', { metodo: 'POST', corpo: tentativa });
      SEM_NOTA.delete(chaveDoModulo);
      salvarProva(tentativa.conteudo, tentativa.modulo, r.acertos, r.total);
      setResultado(r);
      setEtapa('nota');
      tocar(true);
      void cliente.invalidateQueries({ queryKey: ['jornada'] });
      void cliente.invalidateQueries({ queryKey: ['certificados'] });
      void cliente.invalidateQueries({ queryKey: ['ranking'] });
    } catch (e) {
      const status = e instanceof ErroDaApi ? e.status : 0;
      const fechou = foraDoPlano(e);
      if (fechou || status === 400 || status === 404) SEM_NOTA.delete(chaveDoModulo);
      setErro(fechou ? 'fechada' : status === 404 ? 'saiu' : status === 400 ? 'invalida' : 'rede');
      setEtapa('erro');
    }
  }

  /** Outra tentativa, do zero. */
  function refazer() {
    if (pronta.current && etapa !== 'nota') SEM_NOTA.delete(`${pronta.current.conteudo}:${pronta.current.modulo}`);
    pronta.current = null;
    chave.current = chaveNova();
    tempos.current = {};
    comecou.current = desdeAPergunta.current = Date.now();
    setRespostas({});
    setResultado(null);
    setIndice(0);
    setEtapa('perguntas');
  }

  const assistir = (aula?: string) =>
    router.replace({ pathname: '/assistir/[id]', params: aula ? { id: titulo.id, aula } : { id: titulo.id } });

  const topo = <Topo titulo={titulo} numero={numero} />;

  if (etapa === 'corrigindo') {
    return (
      <View style={estilos.tela}>
        {topo}
        <View style={estilos.centro} accessibilityLiveRegion="polite">
          <ActivityIndicator color={cor.destaque} size="large" />
          <Texto variante="subtitulo">Corrigindo…</Texto>
        </View>
      </View>
    );
  }

  if (etapa === 'erro') {
    const textos: Record<ErroDaNota, [string, string]> = {
      rede: [
        'A nota não chegou',
        'Suas respostas estão guardadas. Confira a conexão e peça a nota de novo: a tentativa não conta duas vezes.',
      ],
      saiu: ['Esta avaliação saiu do app', 'O módulo mudou ou saiu. Volte ao conteúdo para ver o que tem agora.'],
      invalida: [
        'As perguntas mudaram',
        'A avaliação foi atualizada enquanto você respondia. Faça de novo, do começo.',
      ],
      fechada: [oQueFechou('avaliacao'), 'O acesso da sua conta mudou enquanto você respondia.'],
    };
    const [tituloDoErro, texto] = textos[erro];
    return (
      <View style={estilos.tela}>
        {topo}
        <View style={[estilos.centro, { paddingHorizontal: MARGEM }]} role="alert">
          {erro === 'fechada' ? (
            <Icone nome="trancado" tamanho={40} cheio />
          ) : (
            <Icone nome="alerta" tamanho={40} cor={cor.erro} />
          )}
          <Texto variante="subtitulo" style={{ textAlign: 'center' }}>
            {tituloDoErro}
          </Texto>
          <Texto style={{ textAlign: 'center' }}>{texto}</Texto>
          <View style={{ gap: esp.sm, alignSelf: 'stretch' }}>
            {erro === 'rede' && pronta.current ? (
              <Botao
                rotulo="Pedir a nota de novo"
                icone="tentarDeNovo"
                aoTocar={() => corrigir(pronta.current!)}
                cheio
              />
            ) : null}
            {erro === 'rede' ? (
              <Botao
                rotulo="Revisar as respostas"
                tipo="secundario"
                aoTocar={() => {
                  setEtapa('perguntas');
                  desdeAPergunta.current = Date.now();
                }}
                cheio
              />
            ) : null}
            {erro === 'invalida' ? <Botao rotulo="Fazer de novo" aoTocar={refazer} cheio /> : null}
            {erro === 'saiu' || erro === 'fechada' ? (
              <Botao
                rotulo="Voltar ao conteúdo"
                aoTocar={() => {
                  // Os cadeados aparecem na página dele.
                  if (erro === 'fechada') void atualizar().catch(() => undefined);
                  router.replace({ pathname: '/conteudo/[id]', params: { id: titulo.id } });
                }}
                cheio
              />
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  if (etapa === 'nota' && resultado) {
    const passou = passouCom(resultado.acertos, resultado.total);
    // Com a avaliação aprovada: as aulas que faltam ver (também as que a pessoa pulou), as outras avaliações ou o certificado.
    const seguir = passou ? depoisDaAvaliacao(titulo, numero, vistasDe(titulo, progresso)) : null;
    const outras = avaliacoesQueFaltam(titulo, (modulo) => {
      const p = provas[`${titulo.id}:${modulo}`];
      return modulo === numero || (!!p && passouCom(p.acertos, p.total));
    });
    const nota = resultado.acertos === resultado.total ? 'Nenhum erro. Este módulo está na mão.' : 'Bom resultado.';
    const recado = passou
      ? `${nota} ${seguir?.recado ?? (outras ? `${outras}.` : 'Você fechou as avaliações deste conteúdo.')}`
      : 'Para passar, a nota precisa ser 7,0 ou mais. Reveja as aulas e tente de novo quando quiser: vale a melhor nota.';
    return (
      <View style={estilos.tela}>
        {topo}
        <ScrollView contentContainerStyle={[estilos.placar, { paddingBottom: margens.bottom + esp.xl }]}>
          <View
            style={[estilos.circulo, { borderColor: passou ? cor.sucesso : cor.erro }]}
            accessible
            accessibilityLabel={`Nota ${notaDe(resultado.acertos, resultado.total)}`}
          >
            <Text style={[estilos.nota, { color: passou ? cor.sucesso : cor.erro }]}>
              {notaDe(resultado.acertos, resultado.total)}
            </Text>
          </View>
          <Texto variante="subtitulo" style={{ textAlign: 'center' }}>
            {passou ? 'Módulo aprovado' : 'Ainda não foi desta vez'}
          </Texto>
          <Texto style={{ textAlign: 'center' }}>
            {resultado.acertos} de {resultado.total} acertos ·{' '}
            {resultado.numero === 1 ? '1ª tentativa' : `${resultado.numero}ª tentativa`}
          </Texto>
          <Texto style={{ textAlign: 'center' }}>{recado}</Texto>
          <View style={{ gap: esp.sm, alignSelf: 'stretch', marginTop: esp.md }}>
            {seguir ? <Botao rotulo={seguir.botao} icone="play" aoTocar={() => assistir(seguir.aula)} cheio /> : null}
            {passou && !seguir ? (
              <Botao
                rotulo="Ver os certificados"
                icone="certificado"
                aoTocar={() => router.replace('/certificados')}
                cheio
              />
            ) : null}
            {!passou ? (
              <Botao
                rotulo="Rever as aulas do módulo"
                icone="play"
                aoTocar={() => assistir(mod.aulas[0]?.id ?? aulasDe(titulo)[0]?.id)}
                cheio
              />
            ) : null}
            <Botao rotulo="Fazer de novo" icone="repetir" tipo="secundario" aoTocar={refazer} cheio />
            <Botao
              rotulo="Voltar ao conteúdo"
              tipo="fantasma"
              aoTocar={() => router.replace({ pathname: '/conteudo/[id]', params: { id: titulo.id } })}
              cheio
            />
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={estilos.tela}>
      {topo}
      <View style={estilos.progresso}>
        <Texto variante="mini" accessibilityLiveRegion="polite">
          Pergunta {indice + 1} de {perguntas.length}
        </Texto>
        <BarraDeProgresso fracao={(indice + (marcada ? 1 : 0)) / perguntas.length} />
      </View>
      <ScrollView ref={rolagem} contentContainerStyle={estilos.perguntas}>
        {pergunta ? (
          <>
            <Text style={estilos.enunciado} accessibilityRole="header">
              {pergunta.enunciado}
            </Text>
            <View style={{ gap: esp.sm }} accessibilityRole="radiogroup">
              {pergunta.alternativas.map((alt, i) => {
                const escolhida = marcada === alt.id;
                return (
                  <Toque
                    key={alt.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: escolhida }}
                    accessibilityLabel={`${LETRAS[i]}: ${alt.texto}`}
                    onPress={() => {
                      tocar();
                      setRespostas((r) => ({ ...r, [pergunta.id]: alt.id }));
                    }}
                    style={[estilos.alternativa, escolhida && estilos.escolhida]}
                  >
                    <View style={[estilos.letra, escolhida && estilos.letraEscolhida]}>
                      <Text style={[estilos.textoDaLetra, escolhida && { color: cor.sobreDestaque }]}>{LETRAS[i]}</Text>
                    </View>
                    <Text style={estilos.textoDaAlternativa}>{alt.texto}</Text>
                  </Toque>
                );
              })}
            </View>
          </>
        ) : null}
      </ScrollView>
      <View style={[estilos.rodape, { paddingBottom: noPeDaTela(margens.bottom, esp.md) }]}>
        {indice > 0 ? (
          <Botao rotulo="Voltar" tipo="secundario" aoTocar={() => irPara(indice - 1)} style={{ flex: 1 }} />
        ) : null}
        <Botao
          rotulo={ultima ? 'Ver a nota' : 'Próxima'}
          desligado={!marcada}
          aoTocar={avancar}
          style={{ flex: 2 }}
          dica={marcada ? undefined : 'Escolha uma alternativa para seguir'}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  topo: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, paddingRight: MARGEM, minHeight: 56 },
  tituloDoTopo: { fontFamily: fonte.textoForte, fontSize: 16, color: cor.texto },
  progresso: { paddingHorizontal: MARGEM, gap: esp.xs, paddingBottom: esp.sm },
  perguntas: { paddingHorizontal: MARGEM, paddingVertical: esp.md, gap: esp.lg },
  enunciado: { fontFamily: fonte.titulo, fontSize: 21, lineHeight: 27, color: cor.texto, letterSpacing: -0.2 },
  alternativa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.md,
    minHeight: 64,
    padding: esp.md,
    borderRadius: raio.campo,
    borderWidth: 1.5,
    borderColor: cor.linhaForte,
    backgroundColor: cor.camada,
  },
  escolhida: { borderColor: cor.destaque, backgroundColor: cor.camada2 },
  letra: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: cor.texto3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letraEscolhida: { backgroundColor: cor.destaque, borderColor: cor.destaque },
  textoDaLetra: { fontFamily: fonte.textoNegrito, fontSize: 14, color: cor.texto2 },
  textoDaAlternativa: { flex: 1, fontFamily: fonte.texto, fontSize: 16, lineHeight: 22, color: cor.texto },
  rodape: {
    flexDirection: 'row',
    gap: esp.sm,
    paddingHorizontal: MARGEM,
    paddingTop: esp.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: cor.linha,
    backgroundColor: cor.fundo,
  },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: esp.md },
  placar: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: esp.sm, paddingHorizontal: MARGEM },
  circulo: {
    width: 148,
    height: 148,
    borderRadius: 74,
    borderWidth: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: esp.sm,
  },
  nota: { fontFamily: fonte.display, fontSize: 52, letterSpacing: -1 },
});
