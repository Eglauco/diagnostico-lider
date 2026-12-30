import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { esquecerODesfecho, useAntesDaCompra } from '@/api/compras';
import { useCatalogo } from '@/api/consultas';
import type { Oferta } from '@/api/loja-do-aparelho';
import { procurado, useMeuPlano, usePlano, useVenda } from '@/api/planos';
import type { PaginaDosPlanos, PlanoDoPortal } from '@/api/tipos';
import { disponivel } from '@/dominio/catalogo';
import { espalhados } from '@/dominio/o-que-abre';
import { estaEmPausa, palavraDoSelo } from '@/dominio/planos';
import { SOBRE_O_PLANO } from '@/dominio/suporte';
import { Botao, BotaoDeIcone, Falha, Texto, Toque } from '@/ui/base';
import { voltar } from '@/ui/cabecalho';
import { Icone } from '@/ui/icones';
import { useColuna, useMedidas } from '@/ui/medidas';
import { CNPJ } from '@/ui/paginas-da-marca';
import { CadeadoDeLuz } from '@/ui/planos/cadeado-de-luz';
import { BlocoDaCompra, LinksDaCompra } from '@/ui/planos/compra';
import { DuvidasDosPlanos } from '@/ui/planos/duvidas-dos-planos';
import { ParedeDeLuz } from '@/ui/planos/parede-de-luz';
import { ParedeDoCatalogo } from '@/ui/planos/parede-do-catalogo';
import { PorDentroDoPlano } from '@/ui/planos/por-dentro-do-plano';
import { VantagensDoPlano } from '@/ui/planos/vantagens-do-plano';
import { ALVO, cor, esp, fonte, MARGEM, noPeDaTela, raio } from '@/ui/tema';

/** A margem dos lados. */
const LADO = MARGEM + 4;
/** O texto da abertura não atravessa o tablet deitado: à direita dele, a parede aparece inteira. */
const MAIOR_ABERTURA = 860;

/**
 * A tela única do plano pago: todo "Seja Premium" e todo toque no que não abre levam a ela. Ela fala de tudo o que o plano abre, e não do
 * conteúdo que trouxe a pessoa (que só aparece na frase do alto): na primeira vista estão todas as vantagens, com os números do catálogo, e
 * o botão com o preço da loja, que fica no pé (no app que não vende, onde se assina). Depois, as vantagens por dentro, o catálogo que se
 * acende, o que cada plano tem e as dúvidas.
 * A do site: portal/planos/planos-pagina.html. O que as lojas pedem numa tela que vende está aqui: o nome, o período, o preço, a
 * renovação, restaurar as compras, os Termos e a política.
 */
export default function Planos() {
  const { conteudo } = useLocalSearchParams<{ conteudo?: string }>();
  const consulta = useMeuPlano({ aoAbrir: true });
  const plano = usePlano();
  const { titulo } = useCatalogo();
  const margens = useSafeAreaInsets();
  // O recado de uma compra de antes não é desta visita.
  useEffect(esquecerODesfecho, []);
  // A equipe vê no painel o que dá mais vontade de assistir.
  const queria = titulo(conteudo)?.bloqueado ? conteudo : undefined;
  useEffect(() => {
    if (queria) procurado(queria);
  }, [queria]);
  const { valor: p } = useAntesDaCompra(consulta.data);
  const rolagem = useSharedValue(0);
  const barraSolida = useAnimatedStyle(() => ({ opacity: interpolate(rolagem.value, [120, 200], [0, 1], 'clamp') }));
  // O pagamento não passou: quem tocou num conteúdo vai direto para onde se acerta isso.
  if (conteudo && estaEmPausa(plano)) return <Redirect href="/meu-plano" />;
  return (
    <View style={estilos.tela}>
      {p ? (
        <Tela pagina={p} conteudo={conteudo ?? null} rolagem={rolagem} />
      ) : consulta.isError ? (
        <View style={{ paddingTop: margens.top + 64 }}>
          <Falha
            mensagem="Não deu para carregar os planos agora. Confira a conexão e tente de novo."
            aoTentar={() => void consulta.refetch()}
          />
        </View>
      ) : (
        <ActivityIndicator
          color={cor.texto}
          style={{ marginTop: margens.top + 140 }}
          accessibilityLabel="Carregando os planos"
        />
      )}
      <View style={[estilos.barra, { paddingTop: margens.top }]} pointerEvents="box-none">
        <Animated.View style={[StyleSheet.absoluteFill, estilos.fundoDaBarra, barraSolida]} pointerEvents="none" />
        <View style={estilos.linhaDaBarra} pointerEvents="box-none">
          <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltar} fundo="rgba(5, 14, 11, 0.6)" />
          <Animated.Text style={[estilos.nomeNaBarra, barraSolida]} numberOfLines={1} aria-hidden>
            {p?.pago.nome}
          </Animated.Text>
        </View>
      </View>
    </View>
  );
}

function Tela({
  pagina: p,
  conteudo,
  rolagem,
}: {
  pagina: PaginaDosPlanos;
  conteudo: string | null;
  rolagem: SharedValue<number>;
}) {
  const { largura, altura, tablet, deitado } = useMedidas();
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const { titulo, titulos } = useCatalogo();
  const plano = usePlano();
  const venda = useVenda();
  const [escolhida, setEscolhida] = useState<Oferta | null>(null);
  // Pelo set(): o valor vem de cima, e o compilador do React não deixa mudar por aqui o que veio nas propriedades.
  const aoRolar = useAnimatedScrollHandler((e) => {
    rolagem.set(e.contentOffset.y);
  });
  // A parede que se toca se acende quando a pessoa chega nela.
  const [chegouNaParede, setChegou] = useState(false);
  const parede = useSharedValue(Number.MAX_SAFE_INTEGER);
  useAnimatedReaction(
    () => rolagem.value + altura > parede.value + 300,
    (chegou, antes) => {
      if (chegou && !antes) scheduleOnRN(setChegou, true);
    },
  );

  const t = titulo(conteudo);
  const mural = useMemo(() => espalhados(titulos.filter(disponivel)), [titulos]);
  const desligado = p.situacao === 'DESLIGADO';
  const jaTem = desligado || (p.meu.completo && !p.meu.podeAssinar);
  const pausada = !jaTem && !p.meu.completo && estaEmPausa(plano);
  // Sem o cadeado em cima, o título começa mais no alto, onde a parede é mais clara: o véu escurece antes.
  const doAlto = pausada || p.meu.completo || desligado;
  const miolo = largura - 2 * LADO;
  const daAbertura = Math.min(miolo, MAIOR_ABERTURA);
  const estiloDoNome = [estilos.nome, tablet && estilos.nomeNoTablet, tablet && deitado && estilos.nomeDeitado];

  return (
    <>
      <Animated.ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: jaTem ? margens.bottom + esp.xl : esp.xl }}
        showsVerticalScrollIndicator={false}
        onScroll={aoRolar}
        scrollEventThrottle={16}
      >
        <View style={estilos.abertura}>
          <View style={StyleSheet.absoluteFill}>
            {/* A parede é só o cenário: os nomes de todos estão mais embaixo, na que se toca. */}
            <ParedeDeLuz
              titulos={mural}
              largura={largura}
              altura={Math.round(altura * (deitado ? 0.8 : tablet ? 0.44 : 0.62))}
            />
            <LinearGradient
              colors={[
                'rgba(5, 14, 11, 0.6)',
                doAlto ? 'rgba(5, 14, 11, 0.56)' : 'rgba(5, 14, 11, 0.16)',
                'rgba(5, 14, 11, 0.74)',
                cor.fundo,
              ]}
              locations={tablet ? [0, 0.14, 0.52, 0.88] : [0, 0.13, 0.36, 0.72]}
              style={StyleSheet.absoluteFill}
            />
            {tablet && deitado ? (
              <LinearGradient
                colors={['rgba(5, 14, 11, 0.86)', 'rgba(5, 14, 11, 0.6)', 'rgba(5, 14, 11, 0)']}
                locations={[0, 0.5, 0.85]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
          </View>

          <View
            style={[estilos.chamada, { width: daAbertura + 2 * LADO, paddingTop: margens.top + (tablet ? 92 : 58) }]}
          >
            {pausada ? (
              <>
                <Text style={estiloDoNome} accessibilityRole="header">
                  O seu {p.pago.nome} está em pausa
                </Text>
                <Texto style={estilos.texto}>
                  Acerte o pagamento e tudo volta a abrir, do ponto em que você parou.
                </Texto>
              </>
            ) : jaTem ? (
              <>
                <Text style={estiloDoNome} accessibilityRole="header">
                  O app inteiro é seu
                </Text>
                <Texto style={estilos.texto}>Está tudo aberto para você, do primeiro ao último conteúdo.</Texto>
              </>
            ) : p.meu.completo ? (
              <>
                <Text style={estiloDoNome} accessibilityRole="header">
                  Continue com tudo aberto
                </Text>
                <Texto style={estilos.texto}>Assine o {p.pago.nome} e o app inteiro segue com você.</Texto>
              </>
            ) : (
              <>
                <CadeadoDeLuz tamanho={tablet ? 60 : 46} />
                <Text style={estiloDoNome} accessibilityRole="header">
                  {palavraDoSelo(p.pago.nome) === p.pago.nome ? 'Seja' : 'Assine o'}{' '}
                  <Text style={{ color: cor.planoClaro }}>{p.pago.nome}</Text>
                  {/* Onde não cabe numa linha, ela se parte no lugar certo. */}
                  {tablet && !deitado ? ' ' : '\n'}e abra tudo
                </Text>
                <Texto style={estilos.texto}>
                  Uma só assinatura abre o app inteiro
                  {t ? (
                    <>
                      , inclusive <Text style={estilos.forte}>{t.nome}</Text>.
                    </>
                  ) : (
                    ', na hora.'
                  )}
                </Texto>
              </>
            )}
            <View style={{ height: tablet ? esp.sm : esp.xxs }} />
            <VantagensDoPlano largura={daAbertura} />
            {jaTem ? (
              <Botao
                rotulo="Escolher o que assistir"
                cheio={!tablet}
                aoTocar={() => router.dismissTo('/')}
                style={[{ marginTop: esp.md }, tablet && { alignSelf: 'flex-start', minWidth: 291 }]}
              />
            ) : null}
          </View>
        </View>

        {jaTem ? null : (
          <View style={[estilos.parte, { paddingHorizontal: LADO }]}>
            <PorDentroDoPlano pago={p.pago.nome} veioDe={t} largura={miolo} />
          </View>
        )}
        {desligado || p.meu.completo ? null : (
          <View
            style={estilos.parte}
            onLayout={(e) => {
              parede.value = e.nativeEvent.layout.y;
            }}
          >
            <ParedeDoCatalogo gratuito={p.gratuito.nome} pago={p.pago.nome} aVista={chegouNaParede} />
          </View>
        )}
        {desligado ? null : (
          <>
            <View style={[coluna, estilos.parte, estilos.miolo]}>
              <Texto variante="titulo" accessibilityRole="header">
                O que cada plano tem
              </Texto>
              <View style={[estilos.cartoes, tablet && { flexDirection: 'row' }]}>
                <CartaoDoPlano
                  plano={p.gratuito}
                  conta={`${p.conteudos.abertos} ${p.conteudos.abertos === 1 ? 'conteúdo inteiro' : 'conteúdos inteiros'}`}
                  fechados={p.conteudos.exclusivos}
                  seu={!p.meu.completo}
                  lado={tablet}
                />
                <CartaoDoPlano
                  plano={p.pago}
                  conta={`${p.conteudos.abertos + p.conteudos.exclusivos} conteúdos inteiros`}
                  seu={p.meu.completo}
                  lado={tablet}
                  dourado
                />
              </View>
            </View>
            <View style={[coluna, estilos.parte, estilos.miolo]}>
              <Texto variante="titulo" accessibilityRole="header">
                Dúvidas
              </Texto>
              <DuvidasDosPlanos pagina={p} />
            </View>
          </>
        )}

        <View style={[coluna, estilos.miolo, estilos.fim]}>
          {jaTem ? null : (
            <>
              <View style={{ gap: esp.xs }}>
                <Garantia>Cancele quando quiser, sem multa</Garantia>
                <Garantia>Assista no celular, no tablet e no computador</Garantia>
                <Garantia>O seu progresso, as suas notas e os seus certificados são seus para sempre</Garantia>
              </View>
              <Botao
                rotulo={p.meu.completo || pausada ? 'Agora não' : `Continuar no ${p.gratuito.nome.toLowerCase()}`}
                tipo="secundario"
                cheio
                aoTocar={voltar}
              />
            </>
          )}
          <View style={estilos.pe}>
            <LinksDaCompra />
            <Toque accessibilityRole="link" onPress={() => router.push(SOBRE_O_PLANO)} style={estilos.link}>
              <Text style={estilos.textoDoLink}>Ainda tem uma dúvida? Fale com o Suporte</Text>
            </Toque>
            {/* Quem vende, por extenso: a lei do comércio eletrônico pede na própria página. */}
            <Texto variante="legenda" style={{ textAlign: 'center' }}>
              Liderança Adulta · CNPJ {CNPJ}
            </Texto>
          </View>
        </View>
      </Animated.ScrollView>

      {jaTem ? null : (
        // Sempre à mão, com o preço e o que a pessoa aceita ao tocar.
        <View style={[estilos.compra, { paddingBottom: noPeDaTela(margens.bottom, esp.sm) }]}>
          {venda.ofertas.length > 1 && !pausada ? (
            <Periodos ofertas={venda.ofertas} escolhida={escolhida ?? venda.ofertas[0]} aoEscolher={setEscolhida} />
          ) : null}
          <BlocoDaCompra
            conteudo={conteudo}
            oferta={escolhida}
            brilha
            emLinha={tablet}
            aoVerMeuPlano={() => router.push('/meu-plano')}
          />
        </View>
      )}
    </>
  );
}

const Garantia = ({ children }: { children: string }) => (
  <View style={estilos.garantia}>
    <Icone nome="check" tamanho={18} cor={cor.sucesso} negrito />
    <Texto style={{ flex: 1 }}>{children}</Texto>
  </View>
);

/** Por mês ou por ano, quando a loja vende os dois. */
function Periodos({
  ofertas,
  escolhida,
  aoEscolher,
}: {
  ofertas: Oferta[];
  escolhida: Oferta;
  aoEscolher: (o: Oferta) => void;
}) {
  return (
    <View style={estilos.periodos} accessibilityRole="radiogroup" accessibilityLabel="Como você prefere pagar">
      {ofertas.map((o) => {
        const ativa = o.produto === escolhida.produto;
        return (
          <Toque
            key={o.produto}
            accessibilityRole="radio"
            accessibilityState={{ checked: ativa }}
            onPress={() => aoEscolher(o)}
            style={[estilos.periodo, ativa && { borderColor: cor.plano }]}
          >
            <View style={[estilos.bolinha, ativa && { borderColor: cor.plano, borderWidth: 6 }]} />
            <View style={{ flex: 1 }}>
              <Text style={estilos.nomeDoPeriodo}>{o.preco.periodo === 'ANUAL' ? 'Por ano' : 'Por mês'}</Text>
              <Text style={estilos.valorDoPeriodo}>{o.valor}</Text>
            </View>
          </Toque>
        );
      })}
    </View>
  );
}

function CartaoDoPlano({
  plano,
  conta,
  fechados,
  seu,
  lado,
  dourado,
}: {
  plano: PlanoDoPortal;
  conta: string;
  /** Quantos só mostram o trailer e a lista de aulas. */
  fechados?: number;
  /** É o que a pessoa tem hoje. */
  seu: boolean;
  lado: boolean;
  dourado?: boolean;
}) {
  return (
    <View style={[estilos.cartao, lado && { flex: 1 }, dourado && estilos.dourado]}>
      <View style={estilos.topo}>
        <Texto variante="subtitulo" accessibilityRole="header">
          {plano.nome}
        </Texto>
        {seu ? (
          <View style={estilos.seu}>
            <Text style={estilos.textoDoSeu}>Seu plano hoje</Text>
          </View>
        ) : null}
      </View>
      <Texto>{plano.frase}</Texto>
      <Text style={estilos.conta}>{conta}</Text>
      {plano.beneficios.map((b) => (
        <View key={b} style={estilos.garantia}>
          <Icone nome="check" tamanho={18} cor={dourado ? cor.plano : cor.sucesso} negrito />
          <Texto style={{ flex: 1, color: cor.texto }}>{b}</Texto>
        </View>
      ))}
      {fechados ? (
        <View style={estilos.garantia}>
          <Icone nome="trancado" tamanho={17} cor={cor.texto2} cheio />
          <Texto style={{ flex: 1 }}>Dos outros {fechados}, o trailer e a lista de aulas</Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { position: 'absolute', top: 0, left: 0, right: 0 },
  fundoDaBarra: {
    backgroundColor: cor.fundo,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: cor.linha,
  },
  linhaDaBarra: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, height: 56, paddingLeft: esp.xxs },
  nomeNaBarra: { flex: 1, fontFamily: fonte.titulo, fontSize: 17, color: cor.texto, marginRight: esp.md },
  abertura: { overflow: 'hidden' },
  chamada: { gap: esp.xs, paddingHorizontal: LADO, paddingBottom: esp.xs },
  nome: { fontFamily: fonte.display, fontSize: 34, lineHeight: 37, letterSpacing: -0.9, color: cor.texto },
  nomeNoTablet: { fontSize: 50, lineHeight: 54, letterSpacing: -1.4 },
  nomeDeitado: { fontSize: 64, lineHeight: 66, letterSpacing: -2 },
  texto: { fontSize: 16.5, lineHeight: 23, color: '#DCE6E1' },
  forte: { fontFamily: fonte.textoNegrito, color: cor.texto },
  parte: { marginTop: 44 },
  miolo: { gap: esp.md, paddingHorizontal: LADO },
  fim: { gap: esp.lg, marginTop: esp.xl },
  compra: {
    gap: esp.sm,
    paddingTop: esp.sm,
    paddingHorizontal: LADO,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: cor.linhaForte,
    backgroundColor: cor.camada,
  },
  garantia: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.xs },
  cartoes: { gap: esp.sm },
  cartao: { gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.camada },
  dourado: { borderWidth: 1.5, borderColor: 'rgba(242, 166, 90, 0.55)' },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: esp.xs },
  seu: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: raio.pilula, backgroundColor: cor.camada3 },
  textoDoSeu: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: cor.texto },
  conta: { fontFamily: fonte.titulo, fontSize: 22, lineHeight: 27, letterSpacing: -0.3, color: cor.texto },
  periodos: { flexDirection: 'row', gap: esp.xs },
  periodo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 58,
    paddingHorizontal: esp.sm,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: cor.linhaForte,
  },
  bolinha: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: cor.texto2 },
  nomeDoPeriodo: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 18, color: cor.texto2 },
  valorDoPeriodo: { fontFamily: fonte.textoNegrito, fontSize: 16.5, lineHeight: 21, color: cor.texto },
  pe: { alignItems: 'center', gap: esp.xxs },
  link: { minHeight: ALVO, justifyContent: 'center' },
  textoDoLink: {
    fontFamily: fonte.textoForte,
    fontSize: 15,
    lineHeight: 20,
    color: cor.texto,
    textDecorationLine: 'underline',
  },
});
