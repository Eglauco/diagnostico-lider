import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { PessoaDaConversa } from '@/dominio/mensagens';
import { useAbrirPerfil } from '@/ui/abrir-perfil';
import { BotaoDeIcone, Toque } from '@/ui/base';
import { SeloDoMentor } from '@/ui/selo-do-mentor';
import { cor, fonte } from '@/ui/tema';

import { voltarParaAsMensagens } from './na-frente';
import { AvatarDe } from './quem';

/** O alto da conversa: com quem é (um toque abre o perfil, se ele se abre) e as opções. Ao lado da lista, sem o voltar. */
export function CabecalhoDaConversa({
  pessoa,
  nome,
  detalhe,
  comPerfil,
  digitando,
  abrindo,
  aoLado,
  aoBuscar,
  aoAbrirOpcoes,
}: {
  pessoa: PessoaDaConversa | null;
  nome: string;
  /** Embaixo do nome: o cargo ou a situação do pedido. */
  detalhe: string | null;
  /** O perfil dela se abre por aqui: não, quando ela não está recebendo mensagens. */
  comPerfil?: boolean;
  digitando?: boolean;
  /** Ainda não se sabe com quem é: só o lugar do nome. */
  abrindo?: boolean;
  aoLado: boolean;
  aoBuscar?: () => void;
  aoAbrirOpcoes?: () => void;
}) {
  const margens = useSafeAreaInsets();
  const abrirPerfil = useAbrirPerfil();
  const linha = digitando ? 'digitando…' : detalhe;
  const dito = [nome, pessoa?.mentor && 'mentor', linha].filter(Boolean).join(', ');
  const dentro = (
    <>
      <AvatarDe pessoa={pessoa} tamanho={aoLado ? 42 : 38} />
      <View style={{ flex: 1 }}>
        <View style={estilos.linhaDoNome}>
          <Text style={[estilos.nome, aoLado && { fontSize: 17, lineHeight: 21 }]} numberOfLines={1}>
            {nome}
          </Text>
          {pessoa?.mentor ? <SeloDoMentor /> : null}
        </View>
        {linha ? (
          <Text style={[estilos.detalhe, digitando && { color: cor.destaque }]} numberOfLines={1}>
            {linha}
          </Text>
        ) : null}
      </View>
    </>
  );
  return (
    <View
      style={[
        estilos.barra,
        { paddingTop: margens.top, minHeight: margens.top + (aoLado ? 64 : 56), paddingLeft: aoLado ? 20 : 2 },
        aoLado && estilos.comBorda,
      ]}
    >
      {aoLado ? null : <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltarParaAsMensagens} />}
      {pessoa && comPerfil ? (
        <Toque
          accessibilityRole="button"
          accessibilityLabel={dito}
          accessibilityHint="Abre o perfil"
          onPress={() => abrirPerfil(pessoa)}
          style={estilos.quem}
        >
          {dentro}
        </Toque>
      ) : abrindo ? (
        <View style={estilos.quem}>
          <View style={estilos.bolaCinza} />
          <View style={estilos.tracoCinza} />
        </View>
      ) : (
        <View accessible accessibilityRole="header" accessibilityLabel={dito} style={estilos.quem}>
          {dentro}
        </View>
      )}
      {aoLado && aoBuscar ? (
        <BotaoDeIcone icone="buscar" rotulo="Buscar nesta conversa" aoTocar={aoBuscar} tamanho={23} />
      ) : null}
      {aoAbrirOpcoes ? (
        <BotaoDeIcone icone="reticencias" rotulo="Opções da conversa" aoTocar={aoAbrirOpcoes} />
      ) : (
        <View style={{ width: 12 }} />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'center', paddingRight: 4, backgroundColor: cor.fundo },
  comBorda: { borderBottomWidth: 1, borderBottomColor: cor.linha },
  quem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  linhaDoNome: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nome: { flexShrink: 1, fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 20, color: cor.texto },
  detalhe: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 17, color: cor.texto3 },
  bolaCinza: { width: 38, height: 38, borderRadius: 19, backgroundColor: cor.camada2 },
  tracoCinza: { width: 140, height: 14, borderRadius: 7, backgroundColor: cor.camada2 },
});
