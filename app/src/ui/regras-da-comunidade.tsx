import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useInicioDaComunidade } from '@/api/consultas';
import type { InicioDaComunidade } from '@/api/tipos';

import { Falha, Texto } from './base';
import { FaleComAGente } from './contato';
import { Folha } from './folha';
import { Icone } from './icones';
import { cor, esp, fonte, raio } from './tema';

/**
 * As regras da comunidade em três blocos: como a gente conversa, o que não pode e o que acontece. Os textos vêm do servidor. De
 * um servidor que ainda não manda os dois últimos, só as regras.
 */
export function BlocosDasRegras({ comunidade: c }: { comunidade: InicioDaComunidade['comunidade'] }) {
  const completas = !!c.proibido?.length;
  return (
    <>
      <View style={estilos.bloco}>
        <Texto variante="subtitulo" accessibilityRole="header">
          {completas ? 'Como a gente conversa aqui' : 'As regras da comunidade'}
        </Texto>
        {c.regras.map((r) => (
          <View key={r} style={estilos.linha}>
            <Icone nome="check" tamanho={20} cor={cor.sucesso} />
            <Texto style={estilos.texto}>{r}</Texto>
          </View>
        ))}
        {completas ? null : (
          <Texto variante="legenda">O que não segue as regras sai da comunidade depois da revisão.</Texto>
        )}
      </View>
      {completas ? (
        <View style={estilos.bloco}>
          <Texto variante="subtitulo" accessibilityRole="header">
            O que não pode
          </Texto>
          {c.proibido!.map((p, i) => (
            <View key={p} style={estilos.linha} accessible accessibilityLabel={`${i + 1}. ${p}`}>
              <Text style={estilos.numero}>{i + 1}</Text>
              <Texto style={estilos.texto}>{p}</Texto>
            </View>
          ))}
        </View>
      ) : null}
      {c.consequencias ? (
        <View style={estilos.bloco}>
          <Texto variante="subtitulo" accessibilityRole="header">
            O que acontece
          </Texto>
          <Texto>{c.consequencias}</Texto>
        </View>
      ) : null}
    </>
  );
}

/** Os mesmos blocos numa folha, para rever a qualquer hora: no menu da comunidade e onde as mensagens pedem o aceite. */
export function FolhaDasRegras({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const inicio = useInicioDaComunidade();
  return (
    <Folha aberta={aberta} titulo="Regras da comunidade" aoFechar={aoFechar}>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={estilos.lista}>
        {inicio.isError && !inicio.data ? (
          <Falha mensagem="Não deu para abrir as regras agora." aoTentar={() => void inicio.refetch()} />
        ) : !inicio.data ? (
          <ActivityIndicator color={cor.destaque} style={{ margin: esp.lg }} />
        ) : (
          <BlocosDasRegras comunidade={inicio.data.comunidade} />
        )}
        <Text style={estilos.nota}>
          As regras valem também para as mensagens. Lá, a conversa é profissional: sem cantada, sem venda e sem ofensa.
          O que não segue as regras pode ser denunciado, e a equipe analisa.
        </Text>
        <FaleComAGente />
      </ScrollView>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: esp.sm, paddingHorizontal: esp.xs, paddingTop: esp.xs, paddingBottom: esp.xs },
  bloco: { gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.camada },
  linha: { flexDirection: 'row', gap: esp.sm, alignItems: 'flex-start' },
  // Até "10", com a letra grande do aparelho.
  numero: { minWidth: 20, fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 22, color: cor.destaque },
  texto: { flex: 1, color: cor.texto },
  nota: {
    paddingHorizontal: esp.xs,
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 19,
    color: cor.texto2,
  },
});
