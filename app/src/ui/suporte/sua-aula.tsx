import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useCatalogo } from '@/api/consultas';
import { aulasDe, fotoDaAula, qualAula, umVideoSo, type Titulo } from '@/dominio/catalogo';
import { idsParaContinuar, useEstado } from '@/dominio/estado';
import { focoDa, fonteDaImagem } from '@/dominio/imagens';
import { continuarNa } from '@/dominio/suporte';
import { Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { cor, fonte } from '@/ui/tema';

const LARGURA_DA_FOTO = 112;

/**
 * A aula em que a pessoa parou: o que fazer enquanto espera a vez e depois que o problema foi resolvido. Só do que abre para ela: um
 * conteúdo do plano pago, aqui, seria um convite para uma porta fechada.
 */
export function SuaAula({ rotulo, style }: { rotulo: string; style?: StyleProp<ViewStyle> }) {
  const { titulosDe } = useCatalogo();
  const progresso = useEstado((e) => e.dados.progresso);
  const ondeParou = (x: Titulo) => aulasDe(x).find((a) => a.id === progresso[x.id]?.aula) ?? aulasDe(x)[0];
  const t = titulosDe(idsParaContinuar(progresso)).find((x) => ondeParou(x) && !x.bloqueado);
  const aula = t && ondeParou(t);
  if (!t || !aula) return null;
  const src = fotoDaAula(t, aula);
  const foto = fonteDaImagem(src, LARGURA_DA_FOTO, 16 / 9);
  const linha = umVideoSo(t) ? null : continuarNa(qualAula(t, aula));
  return (
    <Toque
      accessibilityRole="link"
      accessibilityLabel={[rotulo, t.nome, linha].filter(Boolean).join('. ')}
      onPress={() => router.push({ pathname: '/assistir/[id]', params: { id: t.id, aula: aula.id } })}
      style={[estilos.cartao, style]}
    >
      <View style={estilos.foto}>
        {foto ? (
          <Image
            source={foto}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition={focoDa(src)}
            accessible={false}
          />
        ) : null}
        <View style={estilos.play}>
          <Icone nome="play" tamanho={15} cor={cor.fundo} cheio />
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={estilos.rotulo}>{rotulo}</Text>
        <Text style={estilos.nome} numberOfLines={2}>
          {t.nome}
        </Text>
        {linha ? <Text style={estilos.rotulo}>{linha}</Text> : null}
      </View>
    </Toque>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 79,
    padding: 8,
    borderRadius: 16,
    backgroundColor: cor.camada2,
  },
  foto: {
    width: LARGURA_DA_FOTO,
    aspectRatio: 16 / 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: cor.camada3,
  },
  play: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(237, 242, 239, 0.94)',
  },
  rotulo: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  nome: { fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 20, color: cor.texto },
});
