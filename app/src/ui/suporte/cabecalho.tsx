import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { quandoNaLista } from '@/dominio/mensagens';
import { estaAberto, type Atendimento } from '@/dominio/suporte';
import { Botao, BotaoDeIcone } from '@/ui/base';
import { cor, fonte } from '@/ui/tema';

import { Rosto } from './rosto';

/** O que está acontecendo, embaixo do nome. */
function linhaDe(a: Atendimento, digitando: boolean, agora: number): string {
  const e = a.estado;
  if (!e) {
    if (a.saindo.some((m) => m.estado === 'enviando')) return 'Abrindo o atendimento…';
    if (a.saindo.some((m) => m.estado === 'esperando')) return 'Esperando a internet…';
    return a.saindo.length ? 'A mensagem não foi enviada' : a.falha ? 'Não abriu' : 'Abrindo…';
  }
  if (e.situacao === 'encerrado')
    return [
      // Por falta de resposta, o cartão embaixo já diz o resto: aqui cabe só o que aconteceu.
      e.fim === 'inatividade' ? 'Encerrado' : (e.fimPorExtenso ?? 'Encerrado'),
      e.encerradoEm ? quandoNaLista(e.encerradoEm, agora) : null,
    ]
      .filter(Boolean)
      .join(' · ');
  if (digitando) return 'digitando…';
  if (e.situacao === 'conversa') return 'Equipe de suporte';
  if (e.fila?.posicao) return `${e.fila.posicao}º lugar na fila`;
  // Quem já esperava quando a equipe fechou não deixou um recado: tem um lugar.
  return e.recado ? 'Recado guardado' : 'O seu lugar está guardado';
}

/** O alto da conversa: quem atende, com o selo da equipe, e o que dá para fazer com o atendimento. */
export function CabecalhoDoAtendimento({
  a,
  agora,
  digitando,
  aoLado,
  aoVoltar,
  aoAbrirMenu,
  aoEncerrar,
}: {
  a: Atendimento;
  agora: number;
  digitando: boolean;
  /** Ao lado da lista, no tablet deitado: sem o voltar, que é o dela. */
  aoLado: boolean;
  aoVoltar: () => void;
  aoAbrirMenu: () => void;
  aoEncerrar: () => void;
}) {
  const margens = useSafeAreaInsets();
  const quem = a.estado?.atendente ?? null;
  const nome = quem?.nome ?? 'Suporte';
  const escreve = digitando && a.estado?.situacao === 'conversa';
  const linha = linhaDe(a, escreve, agora);
  return (
    <View
      style={[
        estilos.barra,
        { paddingTop: margens.top, minHeight: margens.top + (aoLado ? 64 : 56), paddingLeft: aoLado ? 20 : 2 },
        aoLado && estilos.comBorda,
      ]}
    >
      {aoLado ? null : <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={aoVoltar} />}
      <View style={estilos.quem} accessible accessibilityRole="header" accessibilityLabel={`${nome}. ${linha}`}>
        <Rosto quem={quem} tamanho={aoLado ? 42 : 38} selo={!!quem} />
        <View style={{ flex: 1 }}>
          <Text style={[estilos.nome, aoLado && { fontSize: 17, lineHeight: 21 }]} numberOfLines={1}>
            {nome}
          </Text>
          <Text style={[estilos.linha, escreve && { color: cor.destaque }]} numberOfLines={1}>
            {linha}
          </Text>
        </View>
      </View>
      {aoLado && a.id && estaAberto(a.estado) ? (
        <Botao
          rotulo={a.estado?.situacao === 'fila' && !quem ? 'Sair da fila' : 'Encerrar'}
          tipo="secundario"
          aoTocar={aoEncerrar}
          style={{ paddingHorizontal: 18 }}
        />
      ) : null}
      {a.id && a.estado ? <BotaoDeIcone icone="reticencias" rotulo="Mais opções" aoTocar={aoAbrirMenu} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 4 },
  comBorda: { borderBottomWidth: 1, borderBottomColor: 'rgba(237, 242, 239, 0.14)' },
  quem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48 },
  nome: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 20, color: cor.texto },
  linha: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 17, color: cor.texto3 },
});
