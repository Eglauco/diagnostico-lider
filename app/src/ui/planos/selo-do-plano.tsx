import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useSinal } from '@/api/planos';
import type { Titulo } from '@/dominio/catalogo';

import { Icone } from '../icones';
import { cor, fonte } from '../tema';

/**
 * O selo de um cartaz para quem está no plano gratuito: o cadeado dourado com a palavra (ou só ele, quando são muitos) e, nesse caso,
 * "Grátis" nos que abrem. Quem assina não vê nenhum. Para o leitor de tela, isso já está no nome do cartaz.
 */
export function SeloDoPlano({
  titulo,
  grande,
  comPalavra,
  soCadeado,
  style,
}: {
  titulo: Titulo;
  /** O cartaz do tablet. */
  grande?: boolean;
  /** Onde há espaço, a palavra aparece sempre: é ela que ensina o que o cadeado quer dizer. */
  comPalavra?: boolean;
  /** Onde não há espaço para ela (o cartaz do celular com o Top 10). */
  soCadeado?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const sinal = useSinal(titulo);
  if (!sinal) return null;
  if (sinal.gratis)
    return (
      <View
        style={[estilos.selo, estilos.gratis, grande && estilos.seloGrande, style]}
        aria-hidden
        pointerEvents="none"
      >
        <Text style={[estilos.palavra, { color: cor.fundo }, grande && estilos.palavraGrande]} numberOfLines={1}>
          {sinal.palavra}
        </Text>
      </View>
    );
  const escrita = comPalavra || (sinal.escrita && !soCadeado);
  return escrita ? (
    <View style={[estilos.selo, grande && estilos.seloGrande, style]} aria-hidden pointerEvents="none">
      <Icone nome="trancado" tamanho={grande ? 13 : 10} cor={cor.sobrePlano} cheio />
      <Text style={[estilos.palavra, grande && estilos.palavraGrande]} numberOfLines={1}>
        {sinal.palavra}
      </Text>
    </View>
  ) : (
    <Cadeado tamanho={grande ? 30 : 22} style={style} />
  );
}

/** O cadeado sozinho, no círculo dourado. */
export function Cadeado({ tamanho, style }: { tamanho: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[estilos.cadeado, { width: tamanho, height: tamanho, borderRadius: tamanho / 2 }, style]}
      aria-hidden
      pointerEvents="none"
    >
      <Icone nome="trancado" tamanho={Math.round(tamanho * 0.55)} cor={cor.sobrePlano} cheio />
    </View>
  );
}

const estilos = StyleSheet.create({
  selo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 20,
    paddingHorizontal: 6,
    borderRadius: 5,
    backgroundColor: cor.plano,
  },
  seloGrande: { minHeight: 27, paddingHorizontal: 9, gap: 5, borderRadius: 7 },
  gratis: { backgroundColor: cor.texto },
  palavra: { fontFamily: fonte.textoNegrito, fontSize: 11, lineHeight: 14, color: cor.sobrePlano },
  palavraGrande: { fontSize: 14, lineHeight: 18 },
  cadeado: { alignItems: 'center', justifyContent: 'center', backgroundColor: cor.plano },
});
