import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { memo, useCallback, useMemo, useRef } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { usePlano, useSinal } from '@/api/planos';
import { ateOndeFoi, falaDaAula, fracaoDaAula, lugarDaAula, posicaoAtual, tempoDaAula } from '@/dominio/aulas-na-ordem';
import { aulasDe, fotoDaAula, nomeEmPartes, type Titulo } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';
import { focoDa, fonteDaImagem } from '@/dominio/imagens';
import { oQueNaoAbre, oQueOToqueMostra } from '@/dominio/planos';

import { BarraDeProgresso, Texto, Toque } from './base';
import { Icone } from './icones';
import { medidasDaAula, useMedidas } from './medidas';
import { mostrarPlano } from './planos/abrir';
import { SeloDoPlano } from './planos/selo-do-plano';
import { cor, esp, fonte, MARGEM } from './tema';

/** Quando a fileira abre no meio, quanto da aula anterior fica à mostra: é o que diz que dá para voltar. */
const PEDACO_DA_ANTERIOR = { celular: 30, tablet: 40 };
/** Quanto cada letra do nome de uma aula ocupa, em partes do corpo dela. As outras: 0,61 (minúscula) e 0,72 (maiúscula). */
const LARGURAS: [letras: string, largura: number][] = [
  ['ijlI.,:', 0.27],
  ['frt', 0.4],
  ['()', 0.44],
  ['s-', 0.5],
  ['vyz', 0.53],
  ['acekx', 0.57],
  ['w', 0.8],
  ['mM', 0.93],
  ['W', 1.09],
];
const ESPACO = 0.19;

function larguraDaPalavra(palavra: string): number {
  const letras = [...palavra.normalize('NFD').replace(/[\u0300-\u036f]/g, '')];
  const larguraDe = (l: string) =>
    LARGURAS.find(([quais]) => quais.includes(l))?.[1] ?? (l === l.toLowerCase() ? 0.61 : 0.72);
  return letras.reduce((soma, l) => soma + larguraDe(l), 0);
}

/** Quantas linhas um nome ocupa numa largura (em partes do corpo da letra), sem quebrar palavra. */
function linhasDe(nome: string, largura: number): number {
  let linhas = 1;
  let usada = 0;
  for (const palavra of nome.split(' ').map(larguraDaPalavra)) {
    const junto = usada + ESPACO + palavra;
    if (!usada) usada = palavra;
    else if (junto <= largura) usada = junto;
    else {
      linhas++;
      usada = palavra;
    }
  }
  return linhas;
}

/**
 * As aulas de um conteúdo na ordem, como os episódios de uma série: o nome abre a página dele, e cada aula já toca. Para quem começou, a
 * fileira abre na aula em que parou. No conteúdo que o plano da pessoa não abre, a aula mostra o que o plano pago abre. A do site:
 * frontend/src/app/portal/fileira/fileira-de-aulas.ts.
 */
export function FileiraDeAulas({ titulo: t }: { titulo: Titulo }) {
  const { largura, tablet } = useMedidas();
  const { fontScale } = useWindowDimensions();
  const { largura: larguraDaAula, vao } = medidasDaAula(largura);
  const progresso = useEstado((e) => e.dados.progresso[t.id]);
  const plano = usePlano();
  const sinal = useSinal(t);
  const lista = useRef<FlatList>(null);

  const [nome, complemento] = nomeEmPartes(t.nome);
  const { frase, andou } = ateOndeFoi(t, progresso);
  const aulas = useMemo(() => aulasDe(t), [t]);
  const passo = larguraDaAula + vao;

  // A fileira tem a altura do nome mais comprido desde o começo: sem isso, a tela pularia quando ele entrasse, com o dedo no meio dela.
  const maximo = fontScale > 1.1 ? 6 : 4;
  const { corpo, altura } = tablet ? { corpo: 15, altura: 20 } : { corpo: 14, altura: 19 };
  const linhas = useMemo(() => {
    const cabe = larguraDaAula / (corpo * fontScale);
    return Math.min(maximo, Math.max(1, ...aulas.map((a) => linhasDe(a.nome, cabe))));
  }, [aulas, corpo, fontScale, larguraDaAula, maximo]);

  const atual = posicaoAtual(t, progresso);
  const pedaco = tablet ? PEDACO_DA_ANTERIOR.tablet : PEDACO_DA_ANTERIOR.celular;
  const inicio = atual ? MARGEM + atual * passo - vao - pedaco : 0;
  // No aparelho, a fileira já nasce ali (contentOffset). Isto é para o navegador e para quem volta de uma aula, porque o Início continua
  // montado atrás dela. Se a pessoa não avançou, a fileira fica onde ela deixou.
  const mostrado = useRef(0);
  useFocusEffect(
    useCallback(() => {
      if (mostrado.current === inicio) return;
      mostrado.current = inicio;
      lista.current?.scrollToOffset({ offset: inicio, animated: false });
    }, [inicio]),
  );

  const fechada = !!t.bloqueado;
  const naoAbre = fechada ? oQueNaoAbre(plano) : '';
  const dica = fechada ? oQueOToqueMostra(plano) : 'Assiste a esta aula';
  const aoTocar = useCallback(
    (aula: string) =>
      t.bloqueado ? mostrarPlano(t, 'aula') : router.push({ pathname: '/assistir/[id]', params: { id: t.id, aula } }),
    [t],
  );

  return (
    <View style={[estilos.fileira, tablet && estilos.fileiraNoTablet]} accessibilityLabel={`Aulas de ${t.nome}`}>
      <Toque
        accessibilityRole="link"
        accessibilityLabel={[complemento ? `${nome}: ${complemento}` : nome, sinal?.falado, frase]
          .filter(Boolean)
          .join(', ')}
        accessibilityHint="Abre a página do conteúdo"
        onPress={() => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } })}
        style={estilos.cabeca}
      >
        <View style={{ flex: 1 }}>
          <View style={estilos.linhaDoNome}>
            <Texto variante="fileira" style={[estilos.nome, tablet && estilos.nomeNoTablet]} numberOfLines={2}>
              {nome}
            </Texto>
            <SeloDoPlano titulo={t} comPalavra grande={tablet} />
          </View>
          <Texto variante="legenda" style={andou && estilos.andou} numberOfLines={1}>
            {frase}
          </Texto>
        </View>
        <Icone nome="direita" tamanho={18} cor={cor.texto2} />
      </Toque>
      <FlatList
        ref={lista}
        horizontal
        data={aulas}
        keyExtractor={(a) => a.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={estilos.lista}
        contentOffset={{ x: inicio, y: 0 }}
        getItemLayout={(_, index) => ({ length: passo, offset: MARGEM + passo * index, index })}
        initialNumToRender={atual + Math.ceil(largura / passo) + 1}
        windowSize={5}
        renderItem={({ item: aula }) => {
          const fracao = fracaoDaAula(t, aula, progresso);
          return (
            <View style={{ width: passo }}>
              <CartaoDaAula
                id={aula.id}
                foto={fotoDaAula(t, aula)}
                lugar={lugarDaAula(t, aula)}
                nome={aula.nome}
                tempo={tempoDaAula(aula)}
                fala={falaDaAula(aula, fracao, naoAbre)}
                dica={dica}
                fracao={fracao}
                fechada={fechada}
                dourada={!!plano}
                largura={larguraDaAula}
                tablet={tablet}
                maximoDeLinhas={maximo}
                alturaDoNome={Math.ceil(linhas * altura * fontScale)}
                aoTocar={aoTocar}
              />
            </View>
          );
        }}
      />
    </View>
  );
}

/** Só textos e números: a fileira redesenha a cada avanço da aula, e um cartão que não mudou fica como está, com a imagem dele. */
const CartaoDaAula = memo(function CartaoDaAula({
  id,
  foto,
  lugar,
  nome,
  tempo,
  fala,
  dica,
  fracao,
  fechada,
  dourada,
  largura,
  tablet,
  maximoDeLinhas,
  alturaDoNome,
  aoTocar,
}: {
  id: string;
  foto: string;
  lugar: string;
  nome: string;
  tempo: string;
  fala: string;
  dica: string;
  fracao: number | null;
  fechada: boolean;
  /** O cadeado do plano pago é dourado; no app que não fala de planos, ele não tem cor. */
  dourada: boolean;
  largura: number;
  tablet: boolean;
  maximoDeLinhas: number;
  alturaDoNome: number;
  aoTocar: (aula: string) => void;
}) {
  const miniatura = fonteDaImagem(foto, largura, 16 / 9);
  const parou = fracao !== null && fracao < 1;
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={[`${lugar.replace(' · ', ', ')}: ${nome}`, fala].filter(Boolean).join(', ')}
      accessibilityHint={dica}
      onPress={() => aoTocar(id)}
      style={{ width: largura }}
    >
      <View style={[estilos.quadro, { height: Math.round((largura * 9) / 16) }]}>
        {miniatura ? (
          <Image
            source={miniatura}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition={focoDa(foto)}
            transition={180}
            recyclingKey={id}
            accessible={false}
          />
        ) : null}
        <LinearGradient colors={['rgba(5, 14, 11, 0)', 'rgba(5, 14, 11, 0.62)']} style={estilos.sombra} />
        <View style={[estilos.tempo, parou && estilos.tempoComBarra]}>
          <Icone
            nome={fechada ? 'trancado' : 'play'}
            tamanho={tablet ? 13 : 11}
            cor={fechada && dourada ? cor.plano : cor.texto}
            cheio
          />
          <Text style={[estilos.textoDoTempo, tablet && estilos.textoDoTempoNoTablet]}>{tempo}</Text>
        </View>
        {fracao === 1 ? (
          <View style={estilos.vista}>
            <Icone nome="check" tamanho={13} cor={cor.sucesso} negrito />
          </View>
        ) : null}
        {parou ? <BarraDeProgresso fracao={fracao} style={estilos.barra} /> : null}
      </View>
      <Texto variante="legenda" style={[estilos.lugar, !tablet && estilos.lugarNoCelular]} numberOfLines={1}>
        {lugar}
      </Texto>
      <Text
        style={[estilos.nomeDaAula, tablet && estilos.nomeDaAulaNoTablet, { minHeight: alturaDoNome }]}
        numberOfLines={maximoDeLinhas}
      >
        {nome}
      </Text>
    </Toque>
  );
});

const estilos = StyleSheet.create({
  fileira: { gap: 7, marginTop: 4 },
  fileiraNoTablet: { gap: esp.xs, marginTop: esp.xs },
  cabeca: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    minHeight: 48,
    paddingHorizontal: MARGEM,
  },
  linhaDoNome: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  nome: { flexShrink: 1 },
  nomeNoTablet: { fontSize: 24, lineHeight: 32 },
  andou: { color: cor.destaque },
  lista: { paddingLeft: MARGEM, paddingRight: MARGEM / 2 },
  quadro: { overflow: 'hidden', borderRadius: 7, backgroundColor: cor.camada2 },
  sombra: { position: 'absolute', right: 0, bottom: 0, left: 0, height: '46%' },
  tempo: { position: 'absolute', bottom: 7, left: 7, flexDirection: 'row', alignItems: 'center', gap: 5 },
  tempoComBarra: { bottom: 10 },
  textoDoTempo: { fontFamily: fonte.textoNegrito, fontSize: 12.5, lineHeight: 16, color: cor.texto },
  textoDoTempoNoTablet: { fontSize: 13.5, lineHeight: 18 },
  vista: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5, 14, 11, 0.72)',
  },
  barra: { position: 'absolute', right: 0, bottom: 0, left: 0, height: 4, borderRadius: 0 },
  lugar: { marginTop: esp.xs },
  lugarNoCelular: { fontSize: 12.5, lineHeight: 17 },
  nomeDaAula: { marginTop: 1, fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: cor.texto },
  nomeDaAulaNoTablet: { fontSize: 15, lineHeight: 20 },
});
