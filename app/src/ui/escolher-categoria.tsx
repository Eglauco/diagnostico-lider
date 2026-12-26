import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ComponentRef, RefObject } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Categoria } from '@/dominio/catalogo';

import { Toque } from './base';
import { Escolha, type Opcao } from './escolha';
import { POSICOES } from './folha';
import { useMedidas } from './medidas';
import { cor, esp, fonte } from './tema';

/** Onde fica, na tela, o botão que abriu o painel. */
export interface Ancora {
  x: number;
  y: number;
  altura: number;
}

/**
 * Mede o botão em relação à tela, e não à janela: no Android a medida da janela desconta a barra de status, e o painel
 * abriria por cima do botão.
 */
export function medirAncora(
  botao: RefObject<ComponentRef<typeof View> | null>,
  tela: RefObject<ComponentRef<typeof View> | null>,
  aoMedir: (ancora: Ancora) => void,
) {
  tela.current?.measureInWindow((x0, y0) =>
    botao.current?.measureInWindow((x, y, _, altura) => aoMedir({ x: x - x0, y: y - y0, altura })),
  );
}

const LARGURA = 260;

/**
 * A escolha de categoria do Início: a Minha lista e cada categoria. No tablet, um painel que desce do botão
 * Categorias; no celular, a lista na tela inteira.
 */
export function EscolherCategoria({
  ancora,
  categorias,
  atual,
  aoFechar,
}: {
  /** A posição do botão; nulo com a escolha fechada. */
  ancora: Ancora | null;
  categorias: Categoria[];
  /** A categoria aberta agora: trocar por outra fica no lugar dela (o voltar continua levando ao Início). */
  atual?: string;
  aoFechar: () => void;
}) {
  const { tablet, largura, altura } = useMedidas();
  const opcoes: Opcao[] = [
    { chave: 'lista', rotulo: 'Minha lista', aoEscolher: () => router.push('/minha-lista') },
    ...categorias.map((c) => ({
      chave: c.id,
      rotulo: c.plural,
      ativa: c.id === atual,
      aoEscolher: () => {
        if (c.id === atual) return;
        const destino = { pathname: '/categoria/[id]', params: { id: c.id } } as const;
        if (atual) router.replace(destino);
        else router.push(destino);
      },
    })),
  ];
  if (!tablet) return <Escolha aberta={!!ancora} rotulo="Categorias" opcoes={opcoes} aoFechar={aoFechar} />;

  const topo = (ancora?.y ?? 0) + (ancora?.altura ?? 0) + esp.xs;
  return (
    <Modal
      visible={!!ancora}
      transparent
      animationType="fade"
      onRequestClose={aoFechar}
      statusBarTranslucent
      supportedOrientations={POSICOES}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={aoFechar} accessibilityLabel="Fechar as categorias" />
      <View
        style={[
          estilos.painel,
          { top: topo, left: Math.min(ancora?.x ?? 0, largura - LARGURA - esp.md), maxHeight: altura - topo - esp.lg },
        ]}
      >
        <ScrollView accessibilityRole="menu" accessibilityLabel="Categorias" showsVerticalScrollIndicator={false}>
          {opcoes.map((o) => (
            <Toque
              key={o.chave}
              accessibilityRole="menuitem"
              accessibilityState={{ selected: !!o.ativa }}
              onPress={() => {
                aoFechar();
                o.aoEscolher();
              }}
              style={[estilos.item, o.ativa && estilos.itemAtivo]}
            >
              <Text style={estilos.nome}>{o.rotulo}</Text>
            </Toque>
          ))}
        </ScrollView>
        <LinearGradient colors={['rgba(18,38,31,0)', 'rgba(18,38,31,0.95)']} style={estilos.fim} pointerEvents="none" />
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  painel: {
    position: 'absolute',
    width: LARGURA,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: 'rgba(18, 38, 31, 0.98)',
    borderWidth: 1,
    borderColor: cor.linha,
  },
  item: { minHeight: 56, justifyContent: 'center', paddingHorizontal: esp.md },
  itemAtivo: { backgroundColor: 'rgba(237, 242, 239, 0.1)' },
  nome: { fontFamily: fonte.textoMedio, fontSize: 17, color: cor.texto },
  fim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 24 },
});
