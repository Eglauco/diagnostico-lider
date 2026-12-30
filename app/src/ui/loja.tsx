import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { PixelRatio, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/cliente';
import { falhaDe } from '@/api/perguntas';
import type { ItemDaLoja, Loja } from '@/api/tipos';
import { numero } from '@/dominio/formatos';
import { degraus, fotoGrandeDaLoja, iconeDoItem } from '@/dominio/loja';

import { tocar, Toque } from './base';
import { Icone } from './icones';
import { avisarNoApp } from './recado-do-app';
import { cor, esp, fonte, raio } from './tema';

/** O tom dos créditos (o dourado da escada e do saldo). */
export const COR_DO_CREDITO = cor.ouro;

export const abrirItem = (id: string) => router.push({ pathname: '/loja/[id]', params: { id } });

/** O "Avise-me" de um item: muda na hora e volta atrás se o servidor recusar. */
export function useAviseMe(id: string, loja: Loja): { ligado: boolean; alternar: () => void } {
  const consultas = useQueryClient();
  const ligado = loja.avisos.includes(id);
  const marcar = (avisar: boolean) =>
    consultas.setQueryData<Loja>(['loja'], (l) =>
      l ? { ...l, avisos: [...l.avisos.filter((a) => a !== id), ...(avisar ? [id] : [])] } : l,
    );
  async function guardar(novo: boolean) {
    marcar(novo);
    try {
      await api(`/api/portal/loja/avisos/${encodeURIComponent(id)}`, { metodo: 'PUT', corpo: { ligado: novo } });
    } catch (e) {
      marcar(!novo);
      avisarNoApp({ texto: falhaDe(e, 'Não deu para guardar o aviso agora. Tente de novo.'), erro: true });
    }
  }
  return {
    ligado,
    alternar: () => {
      tocar();
      void guardar(!ligado);
    },
  };
}

/**
 * A escada dos créditos: os itens em degraus, do mais barato ao mais caro. Os que o saldo alcança ficam dourados; o
 * próximo enche aos poucos e leva o "Você". O texto ao lado diz o mesmo (a escada fica escondida do leitor de tela).
 */
export function Escada({ itens, saldo }: { itens: ItemDaLoja[]; saldo: number }) {
  const lista = degraus(itens, saldo);
  if (!lista.length) return null;
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={estilos.degraus}>
        {lista.map((d) => (
          <View
            key={d.id}
            style={[estilos.degrau, { height: `${d.altura * 100}%` }, d.proximo && estilos.degrauProximo]}
          >
            <View
              style={[
                estilos.cheio,
                { height: `${d.cheio * 100}%` },
                d.cheio < 1 && { backgroundColor: 'rgba(242, 193, 78, 0.55)' },
              ]}
            />
            {d.proximo ? <Text style={estilos.voce}>Você</Text> : null}
          </View>
        ))}
      </View>
      <View style={estilos.rotulos}>
        {lista.map((d) => (
          <Text key={d.id} style={[estilos.rotulo, d.proximo && { color: cor.texto }]} numberOfLines={1}>
            {d.rotulo ?? ''}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** A foto pequena tem 480 pixels de largura: acima disso, a grande. */
const LARGURA_DA_PEQUENA = 480;

/**
 * A foto do item (4:3) ou, sem foto, o ícone dele num fundo escuro. `largura` (em pontos) é a do lugar: num cartão grande de uma tela
 * nítida, a foto pequena sairia borrada.
 */
export function MiniaturaDoItem({
  item,
  raioDaBorda = raio.campo,
  largura = 0,
}: {
  item: Pick<ItemDaLoja, 'fotos' | 'icone'>;
  raioDaBorda?: number;
  largura?: number;
}) {
  const foto = item.fotos[0];
  const grande = PixelRatio.getPixelSizeForLayoutSize(largura) > LARGURA_DA_PEQUENA * 1.1;
  return (
    <View style={[estilos.miniatura, { borderRadius: raioDaBorda }]}>
      {foto ? (
        <Image
          source={{ uri: grande ? fotoGrandeDaLoja(foto) : foto.src }}
          placeholder={grande ? { uri: foto.src } : undefined}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessibilityLabel={foto.legenda}
          transition={150}
        />
      ) : (
        <Icone nome={iconeDoItem(item.icone)} tamanho={36} cor={cor.texto2} />
      )}
    </View>
  );
}

/** Um item no catálogo: a foto, o nome e o preço (com o selo de novo e o de bloqueado). */
export function CartaoDoItem({ item, saldo }: { item: ItemDaLoja; saldo: number }) {
  const alcanca = saldo >= item.preco;
  return (
    <Toque
      accessibilityRole="link"
      accessibilityLabel={`${item.nome}, ${item.preco} créditos${item.bloqueio ? `. ${item.bloqueio.titulo}` : ''}`}
      onPress={() => abrirItem(item.id)}
      style={estilos.cartao}
    >
      <View>
        <MiniaturaDoItem item={item} />
        {item.novo ? (
          <View style={estilos.novo}>
            <Text style={estilos.textoDoNovo}>Novo</Text>
          </View>
        ) : null}
      </View>
      <Text style={estilos.nome} numberOfLines={2}>
        {item.nome}
      </Text>
      <View style={estilos.preco}>
        <Icone nome="creditos" tamanho={16} cor={alcanca ? COR_DO_CREDITO : cor.texto3} cheio={alcanca} />
        <Text style={[estilos.textoDoPreco, alcanca && { color: COR_DO_CREDITO }]}>{numero(item.preco)}</Text>
      </View>
      {item.bloqueio && item.bloqueio.situacao !== 'consulta' ? (
        <Text style={estilos.bloqueio} numberOfLines={1}>
          {item.bloqueio.titulo}
        </Text>
      ) : null}
    </Toque>
  );
}

const estilos = StyleSheet.create({
  degraus: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 92, paddingTop: 22 },
  degrau: {
    flex: 1,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    justifyContent: 'flex-end',
  },
  degrauProximo: { borderWidth: 1.5, borderColor: 'rgba(242, 193, 78, 0.7)' },
  cheio: { width: '100%', borderRadius: 4, backgroundColor: COR_DO_CREDITO },
  voce: {
    position: 'absolute',
    top: -20,
    left: -12,
    right: -12,
    textAlign: 'center',
    fontFamily: fonte.textoNegrito,
    fontSize: 11,
    color: COR_DO_CREDITO,
  },
  rotulos: { flexDirection: 'row', gap: 4, marginTop: esp.xxs },
  rotulo: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonte.textoMedio,
    fontSize: 11,
    color: cor.texto3,
    overflow: 'visible',
  },
  miniatura: {
    width: '100%',
    aspectRatio: 4 / 3,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada2,
  },
  cartao: { flex: 1, gap: esp.xxs },
  novo: {
    position: 'absolute',
    top: esp.xs,
    left: esp.xs,
    paddingHorizontal: esp.xs,
    paddingVertical: 2,
    borderRadius: raio.pilula,
    backgroundColor: cor.destaque,
  },
  textoDoNovo: { fontFamily: fonte.textoNegrito, fontSize: 11, color: cor.sobreDestaque },
  nome: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: cor.texto, marginTop: esp.xxs },
  preco: { flexDirection: 'row', alignItems: 'center', gap: esp.xxs },
  textoDoPreco: { fontFamily: fonte.textoNegrito, fontSize: 14, color: cor.texto2, fontVariant: ['tabular-nums'] },
  bloqueio: { fontFamily: fonte.textoMedio, fontSize: 12, color: cor.texto3 },
});
