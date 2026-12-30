import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useCatalogo } from '@/api/consultas';
import { useSessao } from '@/api/sessao';
import {
  aulasDe,
  disponivel,
  indicadoPara,
  NOME_DA_FAIXA,
  nomeEmPartes,
  type Mentor,
  type Titulo,
} from '@/dominio/catalogo';
import { numero } from '@/dominio/formatos';
import { focoDa, fonteDaImagem } from '@/dominio/imagens';
import { algunsNomes, contasDe, temasDaDimensao } from '@/dominio/o-que-abre';

import { Texto, Toque } from '../base';
import { Icone } from '../icones';
import { Marca } from '../marca';
import { cor, esp, fonte } from '../tema';
import { PreviaDoCertificado } from './previa-do-certificado';

/** As capas de "para o que o seu diagnóstico pediu" têm esta forma. */
const DA_CAPA = 16 / 10;

/**
 * As vantagens do plano pago, mostradas com o que é da pessoa e do catálogo: os conteúdos que o diagnóstico dela pede, o certificado já com
 * o nome dela, os nomes dos materiais, os rostos dos mentores. Os desenhos são cenário; o texto diz tudo. As do site:
 * portal/planos/por-dentro-do-plano.ts.
 */
export function PorDentroDoPlano({
  pago,
  veioDe,
  largura,
}: {
  pago: string;
  /** O conteúdo que trouxe a pessoa: é o nome dele que vai no certificado de exemplo. */
  veioDe: Titulo | null;
  /** O espaço que as peças ocupam. */
  largura: number;
}) {
  const { catalogo, titulos } = useCatalogo();
  const { pessoa } = useSessao();
  const d = useMemo(() => {
    const todos = titulos.filter(disponivel);
    // Do mais visto ao menos visto; também para quem já o tem por cortesia.
    const abre = todos.filter((t) => t.bloqueado || t.exclusivo).sort((a, b) => b.popularidade - a.popularidade);
    const materiais = [...new Set([...abre, ...todos])]
      .flatMap(aulasDe)
      .flatMap((a) => [...(a.materiaisFechados ?? []), ...(a.materiais ?? [])]);
    const nomes = new Set(abre.flatMap((t) => t.mentores));
    return {
      abre,
      contas: contasDe(todos),
      materiais,
      mentores: (catalogo?.mentores ?? []).filter((m) => m.foto && nomes.has(m.nome)).slice(0, 5),
      noCertificado: (abre[0] ?? todos[0])?.nome ?? '',
      emBreve: titulos.filter((t) => !disponivel(t) && t.foto).slice(0, 2),
    };
  }, [titulos, catalogo?.mentores]);

  /** O que o diagnóstico dela pede, com os conteúdos que o plano abre sobre isso (nulo: sem diagnóstico, ou nada sobre isso). */
  const momento = useMemo(() => {
    const temas = temasDaDimensao(catalogo?.temas, pessoa);
    const sobre = d.abre.filter((t) => t.temas.some((tema) => temas.includes(tema)));
    if (pessoa?.dimensaoFraca && sobre.length)
      return {
        quantos: sobre.length,
        para: 'para o que o seu diagnóstico pediu',
        texto: `Ele apontou ${pessoa.dimensaoFraca} como o seu ponto de atenção. Estes trabalham isso.`,
        titulos: sobre.slice(0, 4),
      };
    const daFaixa = d.abre.filter((t) => indicadoPara(t, pessoa?.faixa));
    if (pessoa?.faixa && daFaixa.length)
      return {
        quantos: daFaixa.length,
        para: `para quem está ${NOME_DA_FAIXA[pessoa.faixa]}`,
        texto: 'Foi onde o seu diagnóstico colocou você. Comece por estes.',
        titulos: daFaixa.slice(0, 4),
      };
    return null;
  }, [catalogo?.temas, pessoa, d.abre]);

  const celular = largura < 600;
  const largo = largura >= 1000;
  const vao = celular ? esp.sm : esp.md;
  const metade = Math.floor((largura - vao) / 2);
  const terco = Math.floor((largura - 2 * vao) / 3);
  /** As de cima, com o papel, são mais largas no tablet deitado; a que sobra sozinha na linha ocupa a linha toda. */
  const deCima = celular ? largura : metade;
  const deBaixo = celular ? largura : largo ? terco : metade;

  return (
    <View style={{ gap: esp.md }}>
      <Texto variante="titulo" accessibilityRole="header">
        Por dentro do {pago}
      </Texto>
      <View style={[estilos.pecas, { gap: vao }]}>
        {momento ? <Momento {...momento} largura={largura} emLinha={largo} celular={celular} /> : null}

        <Peca
          largura={deCima}
          nome="Um certificado para cada conteúdo"
          texto="Com o seu nome e um código que qualquer pessoa confere. Pronto para mostrar no LinkedIn."
        >
          <PreviaDoCertificado conteudo={veioDe?.nome ?? d.noCertificado} />
        </Peca>

        {d.materiais.length ? (
          <Peca
            largura={deCima}
            conta={d.contas.materiais}
            nome={`${d.contas.materiais === 1 ? 'material' : 'materiais'} para levar com você`}
            texto={`${algunsNomes(d.materiais.map((m) => m.nome))}.`}
          >
            <Leque materiais={d.materiais} />
          </Peca>
        ) : null}

        {d.contas.avaliacoes ? (
          <Peca
            largura={deBaixo}
            conta={d.contas.avaliacoes}
            nome={`${d.contas.avaliacoes === 1 ? 'avaliação' : 'avaliações'}, com a nota na hora`}
            texto="Você vê o que ficou e o que vale rever. Dá para refazer."
          >
            <Prova />
          </Peca>
        ) : null}

        {d.mentores.length ? (
          <Peca
            largura={deBaixo}
            nome="Pergunte a quem ensina"
            texto="A dúvida sai de dentro da aula, e você escolhe se o seu nome aparece."
          >
            <Conversa mentores={d.mentores} />
          </Peca>
        ) : null}

        <Peca
          largura={deBaixo}
          nome="O que ainda vai chegar já é seu"
          texto="Todo conteúdo novo abre no dia da estreia, sem pagar nada a mais."
        >
          {/* Em duas colunas, ela fica sozinha na última linha e vai de um lado ao outro. */}
          <Estreias titulos={d.emBreve} largura={largo ? terco : largura} />
        </Peca>
      </View>
    </View>
  );
}

/** Uma vantagem: o desenho em cima, que se desfaz no fundo da peça, e o que ela é. A luz vem do alto, à direita, em todas. */
function Peca({
  largura,
  conta,
  nome,
  texto,
  children,
}: {
  largura: number;
  conta?: number;
  nome: string;
  texto: string;
  children: ReactNode;
}) {
  return (
    // Em width, e não em flexBasis: ao girar o tablet, o React Native continua com o flexBasis de antes.
    <View style={[estilos.peca, { width: largura }]}>
      <LinearGradient
        colors={['rgba(242, 166, 90, 0.28)', 'rgba(242, 166, 90, 0)']}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.35, y: 0.7 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={estilos.vista} aria-hidden pointerEvents="none">
        {children}
        <LinearGradient colors={['rgba(11, 26, 22, 0)', cor.camada]} style={estilos.desfaz} />
      </View>
      <View style={estilos.texto}>
        <Nome conta={conta} nome={nome} />
        <Texto style={estilos.diz}>{texto}</Texto>
      </View>
    </View>
  );
}

const Nome = ({ conta, nome }: { conta?: number; nome: string }) => (
  <Text style={estilos.nome} accessibilityRole="header">
    {conta ? <Text style={{ color: cor.planoClaro }}>{numero(conta)} </Text> : null}
    {nome}
  </Text>
);

/** Para o momento da pessoa: as capas do que o diagnóstico dela pede. Cada uma abre a página do conteúdo. */
function Momento({
  quantos,
  para,
  texto,
  titulos,
  largura,
  emLinha,
  celular,
}: {
  quantos: number;
  para: string;
  texto: string;
  titulos: Titulo[];
  largura: number;
  emLinha: boolean;
  celular: boolean;
}) {
  const folga = esp.md;
  const vao = esp.xs;
  const das = emLinha ? Math.floor(largura * 0.66) : largura - 2 * folga;
  const colunas = celular ? 2 : 4;
  const daCapa = Math.floor((das - (colunas - 1) * vao) / colunas);
  return (
    <View style={[estilos.peca, { width: largura, padding: folga, gap: folga }, emLinha && estilos.emLinha]}>
      <LinearGradient
        colors={['rgba(242, 166, 90, 0.3)', 'rgba(242, 166, 90, 0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.7, y: 0.9 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[{ gap: 5 }, emLinha && { flex: 1 }]}>
        <Nome conta={quantos} nome={`${quantos === 1 ? 'conteúdo' : 'conteúdos'} ${para}`} />
        <Texto style={estilos.diz}>{texto}</Texto>
      </View>
      <View style={[estilos.capas, { width: das, gap: vao }]}>
        {titulos.map((t) => {
          const foto = fonteDaImagem(t.foto, daCapa, DA_CAPA);
          return (
            <Toque
              key={t.id}
              accessibilityRole="button"
              accessibilityLabel={t.nome}
              accessibilityHint="Abre a página do conteúdo"
              onPress={() => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } })}
              style={[estilos.capa, { width: daCapa }]}
            >
              {foto ? (
                <Image
                  source={foto}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  contentPosition={focoDa(t.foto)}
                  recyclingKey={t.id}
                  accessible={false}
                />
              ) : null}
              <LinearGradient colors={['rgba(5, 14, 11, 0)', 'rgba(5, 14, 11, 0.9)']} style={estilos.veu} />
              <Text style={estilos.nomeDaCapa} numberOfLines={2}>
                {nomeEmPartes(t.nome)[0]}
              </Text>
            </Toque>
          );
        })}
      </View>
    </View>
  );
}

function tipoDe(tipo: string): string {
  if (tipo.includes('sheet') || tipo.includes('excel')) return 'Planilha';
  if (tipo.includes('word')) return 'Documento';
  if (tipo.includes('presentation') || tipo.includes('powerpoint')) return 'Slides';
  return tipo.includes('pdf') ? 'PDF' : 'Arquivo';
}

/** O leque dos materiais: três folhas, de tipos diferentes quando o catálogo tem. A do meio fica por cima. */
function Leque({ materiais }: { materiais: { nome: string; tipo: string }[] }) {
  const vistos = new Set<string>();
  const porTipo = materiais.filter((m) => {
    const tipo = tipoDe(m.tipo);
    return !vistos.has(tipo) && vistos.add(tipo);
  });
  const folhas = [...porTipo, ...materiais.filter((m) => !porTipo.includes(m))].slice(0, 3);
  return folhas.map((m, i) => (
    <View
      key={m.nome}
      style={[
        estilos.folha,
        folhas.length === 1
          ? { transform: [{ rotate: '-3deg' }] }
          : i === 2
            ? { top: 22 }
            : { transform: [{ rotate: i ? '17deg' : '-17deg' }] },
      ]}
    >
      <View style={estilos.tipo}>
        <Text style={estilos.textoDoTipo}>{tipoDe(m.tipo)}</Text>
      </View>
      <Text style={estilos.nomeDaFolha} numberOfLines={3}>
        {m.nome}
      </Text>
      {[1, 1, 1, 0.6].map((parte, l) => (
        <View key={l} style={[estilos.linhaDaFolha, { width: `${parte * 100}%` }]} />
      ))}
    </View>
  ));
}

const RAIO = 42;
const VOLTA = 2 * Math.PI * RAIO;

/** Três respostas, a certa marcada, e a nota. */
function Prova() {
  return (
    <View style={estilos.prova}>
      {[0.62, 0.62, 0.44].map((parte, i) => (
        <View key={i} style={[estilos.alternativa, i === 1 && { backgroundColor: 'rgba(91, 227, 160, 0.2)' }]}>
          <View style={[estilos.bolinha, i === 1 && estilos.certa]}>
            {i === 1 ? <Icone nome="check" tamanho={13} cor={cor.sobreDestaque} negrito /> : null}
          </View>
          <View
            style={[
              estilos.resposta,
              { width: `${parte * 100}%` },
              i === 1 && { backgroundColor: 'rgba(237, 242, 239, 0.62)' },
            ]}
          />
        </View>
      ))}
      <View style={estilos.nota}>
        <Svg width={112} height={112} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
          <Circle cx="50" cy="50" r={RAIO} fill="none" stroke="rgba(237, 242, 239, 0.14)" strokeWidth={8} />
          <Circle
            cx="50"
            cy="50"
            r={RAIO}
            fill="none"
            stroke={cor.sucesso}
            strokeWidth={8}
            strokeLinecap="round"
            strokeDasharray={`${VOLTA * 0.9} ${VOLTA}`}
            transform="rotate(-90 50 50)"
          />
        </Svg>
        <Text style={estilos.textoDaNota}>9,0</Text>
      </View>
    </View>
  );
}

/** A pergunta e os rostos de quem responde. */
const Conversa = ({ mentores }: { mentores: Mentor[] }) => (
  <View style={estilos.conversa}>
    <View style={estilos.balao}>
      <Text style={estilos.pergunta}>Como cobrar quem já foi meu colega?</Text>
    </View>
    <View style={{ flexDirection: 'row' }}>
      {mentores.map((m, i) => {
        const foto = fonteDaImagem(m.foto, 60, 1);
        return (
          <View key={m.id} style={[estilos.rosto, i > 0 && { marginLeft: -13 }]}>
            {foto ? (
              <Image
                source={foto}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                contentPosition={focoDa(m.foto)}
                recyclingKey={m.id}
                accessible={false}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  </View>
);

function DaEstreia({ titulo: t, largura }: { titulo?: Titulo; largura: number }) {
  const foto = t && fonteDaImagem(t.foto, largura, 16 / 9);
  return foto ? (
    <Image
      source={foto}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      contentPosition={focoDa(t.foto)}
      transition={200}
    />
  ) : null;
}

/** O que ainda vai estrear: as capas dos "em breve" chegando ou, sem nenhum, a da frente com a marca. Na peça larga, elas vêm em fila. */
function Estreias({ titulos, largura }: { titulos: Titulo[]; largura: number }) {
  // Em números, e não em partes da largura: o maxWidth muda a largura de uma caixa de proporção fixa, mas não a altura.
  const frente = Math.min(300, largura * 0.66);
  const inicio = largura * 0.08;
  const emFila = largura > 600;
  return (
    <>
      {[
        {
          top: 20,
          left: inicio + frente * (emFila ? 1.52 : 0.61),
          width: frente * (emFila ? 0.76 : 0.67),
          opacity: 0.34,
        },
        {
          top: 32,
          left: inicio + frente * (emFila ? 0.8 : 0.35),
          width: frente * (emFila ? 0.88 : 0.82),
          opacity: 0.62,
        },
      ].map((lugar) => (
        <LinearGradient
          key={lugar.top}
          colors={['#1D4A3D', '#0B1D19']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[estilos.estreia, lugar]}
        >
          {lugar.opacity > 0.5 ? <DaEstreia titulo={titulos[1]} largura={frente} /> : null}
        </LinearGradient>
      ))}
      <LinearGradient
        colors={['#1D4A3D', '#0B1D19']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[estilos.estreia, estilos.daFrente, { left: inicio, width: frente }]}
      >
        {titulos[0] ? <DaEstreia titulo={titulos[0]} largura={frente} /> : <Marca soSimbolo altura={52} muda />}
        <View style={estilos.seloDaEstreia}>
          <Text style={estilos.textoDaEstreia}>Estreia</Text>
        </View>
      </LinearGradient>
    </>
  );
}

const estilos = StyleSheet.create({
  pecas: { flexDirection: 'row', flexWrap: 'wrap' },
  peca: { flexGrow: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: cor.camada },
  emLinha: { flexDirection: 'row', alignItems: 'center', paddingLeft: esp.lg },
  vista: { height: 206, overflow: 'hidden' },
  desfaz: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 44 },
  texto: { gap: 6, paddingHorizontal: 20, paddingTop: esp.xs, paddingBottom: 20 },
  nome: { fontFamily: fonte.titulo, fontSize: 22, lineHeight: 26, letterSpacing: -0.3, color: cor.texto },
  diz: { fontSize: 15.5, lineHeight: 22, color: '#C9D5CF' },

  capas: { flexDirection: 'row', flexWrap: 'wrap' },
  capa: {
    aspectRatio: DA_CAPA,
    justifyContent: 'flex-end',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: cor.camada2,
  },
  veu: { position: 'absolute', left: 0, right: 0, bottom: 0, top: '30%' },
  nomeDaCapa: { margin: 9, fontFamily: fonte.titulo, fontSize: 14.5, lineHeight: 17, color: cor.texto },

  folha: {
    position: 'absolute',
    top: 28,
    left: '50%',
    width: 168,
    height: 216,
    marginLeft: -84,
    paddingTop: 15,
    paddingHorizontal: 15,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 12px 28px rgba(0, 0, 0, 0.42)',
    transformOrigin: [84, 280, 0],
  },
  tipo: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
    backgroundColor: '#E2EBE6',
  },
  textoDoTipo: { fontFamily: fonte.textoNegrito, fontSize: 11, lineHeight: 15, color: cor.abeto },
  nomeDaFolha: {
    marginTop: 9,
    marginBottom: 11,
    fontFamily: fonte.titulo,
    fontSize: 16,
    lineHeight: 18.5,
    color: cor.abeto,
  },
  linhaDaFolha: { height: 6, marginBottom: 8, borderRadius: 3, backgroundColor: '#DDE5E1' },

  prova: { flex: 1, justifyContent: 'center', gap: 10, paddingHorizontal: 20, paddingBottom: 18 },
  alternativa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    width: '72%',
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(237, 242, 239, 0.08)',
  },
  bolinha: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'rgba(237, 242, 239, 0.36)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  certa: { borderWidth: 0, backgroundColor: cor.sucesso },
  resposta: { height: 7, borderRadius: 4, backgroundColor: 'rgba(237, 242, 239, 0.24)' },
  nota: {
    position: 'absolute',
    top: 38,
    right: 20,
    width: 112,
    height: 112,
    borderRadius: 56,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A1713',
    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.42)',
  },
  textoDaNota: { fontFamily: fonte.display, fontSize: 33, lineHeight: 40, letterSpacing: -0.6, color: cor.texto },

  conversa: { flex: 1, justifyContent: 'center', gap: 15, paddingHorizontal: 20, paddingBottom: 18 },
  balao: {
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 17,
    borderBottomLeftRadius: 5,
    backgroundColor: '#FFFFFF',
  },
  pergunta: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 21, color: cor.fundo },
  rosto: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 3,
    borderColor: '#2B2A20',
    overflow: 'hidden',
    backgroundColor: cor.camada3,
  },

  estreia: { position: 'absolute', aspectRatio: 16 / 9, borderRadius: 13, overflow: 'hidden' },
  daFrente: {
    top: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 215, 166, 0.7)',
  },
  seloDaEstreia: {
    position: 'absolute',
    top: 9,
    right: 9,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: cor.plano,
  },
  textoDaEstreia: { fontFamily: fonte.textoNegrito, fontSize: 12, lineHeight: 16, color: cor.sobrePlano },
});
