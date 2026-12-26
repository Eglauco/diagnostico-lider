import { useState } from 'react';
import { ActivityIndicator, FlatList, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBuscaNasMensagens } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { contar } from '@/dominio/comunidade';
import { ACHADAS, comoChamar, quandoNaLista } from '@/dominio/mensagens';
import { BotaoDeIcone, Falha, Texto, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { cor, esp, fonte, raio } from '@/ui/tema';
import { useVoltarDoAndroid } from '@/ui/voltar-do-android';

import { usePausa } from './pausa';
import { SoAsMaisNovas, TrechoAchado } from './trecho-achado';

/** Procurar uma mensagem nesta conversa: cobre a conversa enquanto está aberta, e um toque leva até a mensagem. */
export function BuscaNaConversa({
  codigo,
  nome,
  agora,
  aoFechar,
  aoEscolher,
}: {
  codigo: string;
  nome: string;
  agora: number;
  aoFechar: () => void;
  aoEscolher: (seq: number) => void;
}) {
  const margens = useSafeAreaInsets();
  useVoltarDoAndroid(true, aoFechar);
  const [texto, setTexto] = useState('');
  const digitado = texto.trim();
  const parado = usePausa(digitado);
  const q = digitado.length < 2 ? '' : parado;
  const busca = useBuscaNasMensagens(q, codigo);
  const achadas = q.length >= 2 ? (busca.data?.mensagens ?? []) : [];
  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]} accessibilityViewIsModal>
      <View style={estilos.barra}>
        <BotaoDeIcone icone="voltar" rotulo="Fechar a busca" aoTocar={aoFechar} />
        <View style={estilos.campo}>
          <Icone nome="buscar" tamanho={20} cor={cor.texto3} />
          <TextInput
            value={texto}
            onChangeText={setTexto}
            autoFocus
            placeholder="Buscar nesta conversa"
            placeholderTextColor={cor.texto3}
            accessibilityLabel={`Buscar na conversa com ${comoChamar(nome)}`}
            returnKeyType="search"
            autoCorrect={false}
            selectionColor={cor.destaque}
            style={estilos.entrada}
          />
          {texto ? (
            <BotaoDeIcone icone="fechar" rotulo="Limpar a busca" aoTocar={() => setTexto('')} tamanho={18} />
          ) : null}
        </View>
      </View>
      {q.length < 2 ? (
        <Texto style={estilos.dica}>Procure por uma palavra que vocês escreveram.</Texto>
      ) : busca.isError && !busca.data ? (
        <Falha mensagem={falhaDe(busca.error, 'Não deu para buscar agora.')} aoTentar={() => void busca.refetch()} />
      ) : busca.isPending ? (
        <ActivityIndicator color={cor.destaque} style={{ marginTop: esp.xl }} />
      ) : (
        <FlatList
          data={achadas}
          keyExtractor={(m) => String(m.seq)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: margens.bottom + esp.lg }}
          ListHeaderComponent={
            <Text style={estilos.quantas} accessibilityLiveRegion="polite">
              {achadas.length ? contar(achadas.length, 'mensagem', 'mensagens') : `Nenhuma mensagem com “${q}”.`}
            </Text>
          }
          ListFooterComponent={achadas.length >= ACHADAS ? SoAsMaisNovas : undefined}
          renderItem={({ item }) => (
            <Toque accessibilityRole="button" onPress={() => aoEscolher(item.seq)} style={estilos.achada}>
              <View style={estilos.alto}>
                <Text style={estilos.quem}>{item.minha ? 'Você' : comoChamar(nome, true)}</Text>
                <Text style={estilos.quando}>{quandoNaLista(item.em, agora)}</Text>
              </View>
              <TrechoAchado texto={item.texto} busca={q} linhas={3} />
            </Toque>
          )}
        />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { ...StyleSheet.absoluteFill, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingLeft: 4, paddingRight: 12 },
  campo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingLeft: 12,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
  entrada: {
    flex: 1,
    minHeight: 48,
    fontFamily: fonte.texto,
    fontSize: 16,
    color: cor.texto,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  dica: { padding: esp.md, textAlign: 'center' },
  quantas: {
    paddingHorizontal: esp.md,
    paddingVertical: esp.xs,
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    color: cor.texto3,
  },
  achada: { gap: 2, minHeight: 64, justifyContent: 'center', paddingHorizontal: esp.md, paddingVertical: 10 },
  alto: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  quem: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  quando: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 20, color: cor.texto3 },
});
