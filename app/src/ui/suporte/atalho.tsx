import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { atualDe, barraDe, useSuporte } from '@/api/suporte';
import { estaAberto, semPressa, type Barra } from '@/dominio/suporte';
import { tocar, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { cor, fonte } from '@/ui/tema';

import { abrirAtendimento } from './abrir';

/** O que o caminho diz: o da barra ou, com ela fechada pela pessoa, o do atendimento que continua aberto. */
function useBarraDoAtalho(): { barra: Barra | null; id: number; chama: boolean; novas: number } {
  const daBarra = useSuporte(barraDe);
  const estado = useSuporte((s) => atualDe(s)?.estado ?? null);
  const barra = daBarra ?? (estaAberto(estado) ? (estado?.barra ?? null) : null);
  return {
    barra,
    id: estado?.id ?? 0,
    chama: barra?.tom === 'chama' && !semPressa(estado),
    novas: estado?.novas ?? 0,
  };
}

/** O que está acontecendo com o atendimento aberto ("5º lugar na fila"), para um cartão ou um menu. Null: nenhum aberto. */
export const useSituacaoDoSuporte = (): string | null => useBarraDoAtalho().barra?.texto ?? null;

/** O Suporte pede a pessoa agora: na lista das conversas, o caminho dele fica preso no alto. */
export const useSuporteChama = () => useBarraDoAtalho().chama;

/**
 * O caminho para o Suporte no alto das Mensagens: quem procura ajuda procura uma conversa. As conversas entre líderes continuam
 * só delas; o Suporte tem a tela dele. Enquanto isto está à vista, a barra que acompanha a pessoa não aparece.
 */
export function AtalhoDoSuporte({ style }: { style?: StyleProp<ViewStyle> }) {
  const { barra, id, chama, novas } = useBarraDoAtalho();
  useFocusEffect(
    useCallback(() => {
      useSuporte.setState({ atalhoNaTela: true });
      return () => useSuporte.setState({ atalhoNaTela: false });
    }, []),
  );
  const tinta = chama ? cor.sobreDestaque : cor.texto;
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={barra ? `Suporte. ${barra.texto}` : 'Precisa de ajuda? Fale com o Suporte'}
      onPress={() => {
        tocar();
        if (barra && id) abrirAtendimento(id);
        else router.push('/suporte');
      }}
      style={[estilos.atalho, chama && { backgroundColor: cor.destaque }, style]}
    >
      <Icone nome="suporte" tamanho={21} cor={chama ? tinta : cor.destaque} />
      <Text style={[estilos.texto, { color: chama ? tinta : cor.texto2 }]} numberOfLines={2}>
        {barra ? (
          <>
            <Text style={[estilos.forte, { color: tinta }]}>Suporte</Text> · {barra.texto}
          </>
        ) : (
          <>
            Precisa de ajuda? <Text style={[estilos.forte, { color: tinta }]}>Fale com o Suporte</Text>
          </>
        )}
      </Text>
      {chama && novas ? (
        <View style={estilos.numero}>
          <Text style={estilos.textoDoNumero}>{novas > 9 ? '9+' : novas}</Text>
        </View>
      ) : null}
      <Icone nome="direita" tamanho={18} cor={chama ? tinta : cor.texto3} />
    </Toque>
  );
}

const estilos = StyleSheet.create({
  atalho: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 50,
    marginHorizontal: 12,
    marginBottom: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: cor.camada,
  },
  texto: { flex: 1, fontFamily: fonte.texto, fontSize: 14.5, lineHeight: 20 },
  forte: { fontFamily: fonte.textoForte },
  numero: {
    minWidth: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: cor.sobreDestaque,
  },
  textoDoNumero: { fontFamily: fonte.textoNegrito, fontSize: 12, lineHeight: 16, color: cor.destaque },
});
