import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useInicioDasMensagens } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { pedidosRecebidos, quandoNaLista, type ItemDaLista } from '@/dominio/mensagens';
import { Falha, Texto, Toque, Vazio } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { useColuna } from '@/ui/medidas';
import { abrirConversa } from '@/ui/mensagens/abrir';
import { useAgora } from '@/ui/mensagens/agora';
import { BarraDasMensagens } from '@/ui/mensagens/barra';
import { EsqueletoDaLinha } from '@/ui/mensagens/linha';
import { AvatarDe } from '@/ui/mensagens/quem';
import { tom } from '@/ui/mensagens/tons';
import { SeloDoMentor } from '@/ui/selo-do-mentor';
import { cor, esp, fonte } from '@/ui/tema';

/** Quem quer falar comigo, com o começo de cada mensagem: a escolha é feita no pedido aberto. */
export default function PedidosDeConversa() {
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const agora = useAgora();
  const { data, isError, error, refetch } = useInicioDasMensagens();
  const pedidos = pedidosRecebidos(data?.conversas ?? []);
  return (
    <View style={estilos.tela}>
      <BarraDasMensagens titulo="Pedidos de conversa" />
      <ScrollView contentContainerStyle={[estilos.dentro, coluna, { paddingBottom: margens.bottom + esp.xl }]}>
        {data ? (
          pedidos.length ? (
            <>
              <Texto style={estilos.explica}>
                Abra para ler com calma. A pessoa só sabe que você leu se você aceitar.
              </Texto>
              {pedidos.map((p) => (
                <LinhaDoPedido key={p.codigo} pedido={p} agora={agora} />
              ))}
            </>
          ) : (
            <Vazio
              icone="acenar"
              titulo="Nenhum pedido agora"
              texto="Quando alguém que ainda não conversa com você mandar uma mensagem, ela aparece aqui."
            />
          )
        ) : isError ? (
          <Falha mensagem={falhaDe(error, 'Não deu para abrir os pedidos agora.')} aoTentar={() => void refetch()} />
        ) : (
          <>
            <EsqueletoDaLinha />
            <EsqueletoDaLinha curta />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function LinhaDoPedido({ pedido: p, agora }: { pedido: ItemDaLista; agora: number }) {
  const sobre = p.sobre
    ? `${p.sobre.tipo === 'tema' ? 'Sobre o seu tema' : 'Sobre a conversa do mural'}: ${p.sobre.texto}`
    : null;
  return (
    <Toque
      accessibilityRole="button"
      accessibilityHint="Abre o pedido"
      onPress={() => abrirConversa(p.codigo)}
      style={estilos.linha}
    >
      <AvatarDe pessoa={p.pessoa} tamanho={52} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={estilos.alto}>
          <View style={estilos.quem}>
            <Text style={estilos.nome} numberOfLines={1}>
              {p.nome}
            </Text>
            {p.pessoa?.mentor ? <SeloDoMentor /> : null}
          </View>
          <Text style={[estilos.quando, p.naoLidas > 0 && { color: cor.destaque }]}>{quandoNaLista(p.em, agora)}</Text>
        </View>
        {p.pessoa?.linha ? (
          <Text style={estilos.detalhe} numberOfLines={1}>
            {p.pessoa.linha}
          </Text>
        ) : null}
        {sobre ? (
          <View style={estilos.sobre}>
            <Icone nome="conversa" tamanho={15} cor={tom.claro} />
            <Text style={estilos.textoDoSobre} numberOfLines={1}>
              {sobre}
            </Text>
          </View>
        ) : null}
        {p.ultima ? (
          <Text style={estilos.texto} numberOfLines={2}>
            {p.ultima.resumo}
          </Text>
        ) : null}
      </View>
    </Toque>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  dentro: { paddingTop: esp.xxs },
  explica: { paddingHorizontal: 12, paddingBottom: esp.sm },
  linha: { flexDirection: 'row', gap: 12, minHeight: 84, paddingHorizontal: 12, paddingVertical: 12 },
  alto: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  nome: { flexShrink: 1, fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.texto },
  quando: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 22, color: cor.texto3 },
  detalhe: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 19, color: cor.texto3 },
  sobre: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  textoDoSobre: { flexShrink: 1, fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: tom.claro },
  texto: { marginTop: 4, fontFamily: fonte.texto, fontSize: 15, lineHeight: 21, color: cor.texto2 },
});
