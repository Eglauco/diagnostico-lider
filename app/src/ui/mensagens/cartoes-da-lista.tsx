import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { contar } from '@/dominio/comunidade';
import {
  comoChamar,
  diasAte,
  juntarNomes,
  semPontoFinal,
  type CombinadoDeHoje,
  type ItemDaLista,
} from '@/dominio/mensagens';
import { Toque } from '@/ui/base';
import { cor, fonte, raio, tipo } from '@/ui/tema';

import { CurvaDoCombinado } from './curva-do-combinado';
import { NumeroNovo } from './linha';
import { AvatarDe } from './quem';
import { tom } from './tons';

/** "É hoje": chegou o dia de um combinado, meu (contar como foi) ou de um colega (perguntar como foi). */
export function CartaoDeHoje({
  hoje: h,
  agora,
  aoTocar,
}: {
  hoje: CombinadoDeHoje;
  agora: number;
  aoTocar: () => void;
}) {
  const primeiro = comoChamar(h.nome);
  const passou = diasAte(h.combinado.dia, agora) < 0;
  const oQue = semPontoFinal(h.combinado.texto);
  return (
    <LinearGradient
      colors={[tom.degrade, cor.camada]}
      locations={[0, 0.75]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0.8 }}
      style={estilos.hoje}
    >
      <Text style={[tipo.mini, estilos.etiqueta]}>{passou ? 'Já passou do dia' : 'É hoje'}</Text>
      <View style={estilos.miolo}>
        <Text style={estilos.titulo} numberOfLines={4}>
          {h.combinado.meu
            ? `Você combinou${h.pessoa ? ` com ${primeiro}` : ''}: ${oQue}`
            : `${primeiro} combinou com você: ${oQue}`}
        </Text>
        <CurvaDoCombinado largura={76} altura={52} onde={1} />
      </View>
      <Toque
        accessibilityRole="button"
        accessibilityLabel={h.combinado.meu ? 'Contar como foi' : `Perguntar a ${primeiro} como foi`}
        onPress={aoTocar}
        style={estilos.botao}
      >
        <Text style={estilos.textoDoBotao}>{h.combinado.meu ? 'Contar como foi' : 'Perguntar como foi'}</Text>
      </Toque>
    </LinearGradient>
  );
}

/** Quem quer falar comigo e ainda espera a minha resposta. */
export function CartaoDosPedidos({
  pedidos,
  selecionado,
  aoTocar,
}: {
  pedidos: ItemDaLista[];
  selecionado?: boolean;
  aoTocar: () => void;
}) {
  const um = pedidos.length === 1;
  const quem = `${juntarNomes(pedidos.map((p) => p.nome))} ${um ? 'quer' : 'querem'} falar com você`;
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={`${contar(pedidos.length, 'pedido de conversa', 'pedidos de conversa')}. ${quem}`}
      onPress={aoTocar}
      style={[estilos.pedidos, selecionado && { backgroundColor: cor.camada2 }]}
    >
      {um ? (
        <AvatarDe pessoa={pedidos[0].pessoa} tamanho={44} />
      ) : (
        <View style={estilos.dois}>
          <AvatarDe pessoa={pedidos[0].pessoa} tamanho={32} />
          <View style={[estilos.segundo, selecionado && { borderColor: cor.camada2 }]}>
            <AvatarDe pessoa={pedidos[1].pessoa} tamanho={32} />
          </View>
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={estilos.nome}>{um ? 'Pedido de conversa' : 'Pedidos de conversa'}</Text>
        <Text style={estilos.quem}>{quem}</Text>
      </View>
      <NumeroNovo quantas={pedidos.length} />
    </Toque>
  );
}

const estilos = StyleSheet.create({
  hoje: { marginHorizontal: 12, marginBottom: 6, padding: 14, paddingBottom: 12, borderRadius: 12 },
  etiqueta: { textTransform: 'uppercase', color: tom.hoje },
  miolo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  titulo: { flex: 1, fontFamily: fonte.titulo, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: cor.texto },
  botao: {
    width: '100%',
    // No tablet em pé, o cartão toma a tela toda, e o botão não.
    maxWidth: 360,
    minHeight: 48,
    marginTop: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: raio.botao,
    backgroundColor: cor.texto,
  },
  textoDoBotao: { fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 20, color: cor.fundo },
  pedidos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 68,
    marginHorizontal: 12,
    marginBottom: 6,
    padding: 12,
    borderRadius: 12,
    backgroundColor: cor.camada,
  },
  dois: { width: 52, height: 44 },
  segundo: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    borderRadius: 19,
    borderWidth: 3,
    borderColor: cor.camada,
  },
  nome: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.texto },
  quem: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 19, color: cor.texto2 },
});
