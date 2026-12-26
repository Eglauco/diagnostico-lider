import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useCatalogo } from '@/api/consultas';
import { useSessao } from '@/api/sessao';
import type { Titulo } from '@/dominio/catalogo';
import { continuarFila, filaDeClipes, type ClipeDaFila } from '@/dominio/clipes';
import { useEstado } from '@/dominio/estado';
import { useAVista } from '@/ui/a-vista';
import { useToqueNaAbaAtual } from '@/ui/abas';
import { Botao, Falha, Vazio } from '@/ui/base';
import { VagaDoClipe } from '@/ui/clipe';
import { useCompartilhando } from '@/ui/compartilhar';
import { cor } from '@/ui/tema';

/** O anterior, o atual e o próximo: as três vagas se revezam entre os clipes, por mais comprida que seja a fila. */
const VAGAS = [0, 1, 2] as const;

/** O dia de hoje no aparelho: a ordem dos clipes muda uma vez por dia. */
const hoje = () => new Date().toLocaleDateString('sv-SE');

/**
 * A aba Clipes, como a dos apps de vídeo: os vídeos curtos em pé dos conteúdos, um por tela, arrastando para cima. O
 * clipe começa sozinho, sem som (o som que a pessoa liga vale para os seguintes), recomeça quando acaba e para com um
 * toque. O nome e o círculo abrem o conteúdo; na volta, a tela está no mesmo clipe.
 */
export default function Clipes() {
  const { titulos, catalogo, isError, error, refetch } = useCatalogo();
  const { pessoa } = useSessao();
  const estadoLido = useEstado((e) => e.carregado);
  const aVista = useAVista();
  const comFolha = useCompartilhando((e) => e.aberta);
  const menosMovimento = useReducedMotion();

  const [fila, setFila] = useState<ClipeDaFila[]>([]);
  const [deQuais, setDeQuais] = useState<Titulo[] | null>(null);
  // A fila sai do catálogo e do que a pessoa já começou, uma vez: o que ela assiste agora não mexe na ordem de agora.
  if (catalogo && estadoLido && titulos !== deQuais) {
    setDeQuais(titulos);
    const nova = filaDeClipes(titulos, useEstado.getState().dados.progresso, pessoa?.faixa ?? null, hoje());
    setFila(continuarFila(fila, nova));
  }

  const [area, setArea] = useState<{ largura: number; altura: number } | null>(null);
  const [naTela, setNaTela] = useState(0);
  /** O que a pessoa escolheu neste clipe (parar ou tocar); no seguinte, vale o começo sozinho de novo. */
  const [escolha, setEscolha] = useState<{ id: string; tocar: boolean } | null>(null);
  const [comSom, setComSom] = useState(false);
  const lista = useRef<ScrollViewInstance>(null);
  const comODedo = useRef(false);

  const altura = area?.altura ?? 0;
  const ultimo = fila.length;
  const ativo = Math.min(naTela, ultimo);
  const atual = fila[ativo];
  const querTocar = !!atual && (escolha?.id === atual.id ? escolha.tocar : !menosMovimento);

  function chegarEm(indice: number) {
    const novo = Math.max(0, Math.min(ultimo, indice));
    if (novo === naTela) return;
    setNaTela(novo);
    setEscolha(null);
  }
  const irPara = (indice: number) =>
    lista.current?.scrollTo({
      y: Math.max(0, Math.min(ultimo, indice)) * altura,
      animated: Math.abs(indice - ativo) < 3,
    });

  useToqueNaAbaAtual('clipes', () => irPara(0));

  // Girou o tablet (ou a barra do sistema mudou a altura): o mesmo clipe continua na tela.
  const alturaDeAntes = useRef(0);
  useEffect(() => {
    if (altura && alturaDeAntes.current && altura !== alturaDeAntes.current)
      lista.current?.scrollTo({ y: ativo * altura, animated: false });
    alturaDeAntes.current = altura;
  }, [altura, ativo]);

  /** O clipe de cada vaga: sempre o mesmo resto da divisão por 3, para o vídeo pronto não trocar de lugar. */
  const primeiro = Math.max(0, Math.min(ativo - 1, ultimo - VAGAS.length));
  const indiceDaVaga = (vaga: number) => primeiro + ((((vaga - primeiro) % 3) + 3) % 3);

  return (
    <View
      style={estilos.tela}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== area?.largura || height !== area?.altura) setArea({ largura: width, altura: height });
      }}
    >
      {!catalogo ? (
        <View style={estilos.centro}>
          {isError ? (
            <Falha mensagem={error.message} aoTentar={() => void refetch()} />
          ) : (
            <ActivityIndicator size="large" color={cor.texto} />
          )}
        </View>
      ) : deQuais && !fila.length ? (
        <View style={estilos.centro}>
          <Vazio
            icone="clipes"
            titulo="Os clipes estão chegando"
            texto="Aqui vão passar os melhores momentos dos conteúdos, em vídeos curtos."
          />
        </View>
      ) : altura && fila.length ? (
        <ScrollView
          ref={lista}
          pagingEnabled
          disableIntervalMomentum
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
          contentInsetAdjustmentBehavior="never"
          scrollsToTop={false}
          removeClippedSubviews={false}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            comODedo.current = true;
          }}
          onScrollEndDrag={() => {
            comODedo.current = false;
          }}
          onScroll={(e) => {
            // Com o dedo na tela, o clipe de agora continua: a pessoa pode só estar espiando o próximo.
            if (!comODedo.current) chegarEm(Math.round(e.nativeEvent.contentOffset.y / altura));
          }}
          onMomentumScrollEnd={(e) => chegarEm(Math.round(e.nativeEvent.contentOffset.y / altura))}
        >
          {/* No navegador, cada filho da lista é uma parada da rolagem: as vagas ficam soltas e as páginas vêm depois. */}
          <View style={{ height: Platform.OS === 'web' ? 0 : (ultimo + 1) * altura }}>
            {VAGAS.map((vaga) => {
              const indice = indiceDaVaga(vaga);
              const item = fila[indice];
              if (!item) return null;
              const daVez = indice === ativo;
              return (
                <View key={vaga} style={[estilos.pagina, { top: indice * altura, height: altura }]}>
                  <VagaDoClipe
                    item={item}
                    ativo={daVez}
                    comVideo={daVez || (aVista && Math.abs(indice - ativo) === 1)}
                    // Com a folha de compartilhar por cima, o clipe espera.
                    tocando={daVez && aVista && querTocar && !comFolha}
                    pausado={daVez && !querTocar}
                    comSom={comSom}
                    largura={area!.largura}
                    altura={altura}
                    categorias={catalogo.categorias ?? []}
                    aoTocarNoVideo={() => setEscolha({ id: item.id, tocar: !querTocar })}
                    aoRecusar={() => setEscolha({ id: item.id, tocar: false })}
                    aoTrocarSom={() => setComSom((s) => !s)}
                    aoMudarDeClipe={(passo) => irPara(ativo + passo)}
                  />
                </View>
              );
            })}
            <View style={[estilos.pagina, estilos.centro, { top: ultimo * altura, height: altura }]}>
              <Vazio
                icone="check"
                titulo="Você viu todos os clipes"
                texto="Gostou de algum? Ele continua aqui, e o conteúdo inteiro está no Início."
                acao={<Botao rotulo="Voltar ao começo" tipo="secundario" icone="repetir" aoTocar={() => irPara(0)} />}
              />
            </View>
          </View>
          {Platform.OS === 'web'
            ? Array.from({ length: ultimo + 1 }, (_, i) => <View key={i} style={{ height: altura }} />)
            : null}
        </ScrollView>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#000' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: cor.fundo },
  pagina: { position: 'absolute', left: 0, right: 0 },
});
