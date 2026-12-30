import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import { focoDa, fonteDaImagem, posicaoDe } from '@/dominio/imagens';

import { cor, fonte } from './tema';

/**
 * A foto da pessoa (redonda) ou, sem foto, as iniciais (uma ou duas letras) sobre a cor dela: a de destaque para a
 * própria pessoa, a cor que a comunidade dá a cada líder para os outros.
 */
export function Avatar({
  foto,
  inicial,
  tamanho = 40,
  fundo,
  foco,
}: {
  foto?: string | null;
  /** O ponto de foco da foto ("50% 20%"): a do mentor vem do cadastro dele, sem o recorte redondo (a do catálogo traz o seu). */
  foco?: string | null;
  inicial: string;
  tamanho?: number;
  /** A cor do círculo sem foto (sem ela: a cor de destaque, com o texto escuro). */
  fundo?: string;
}) {
  const fonteDaFoto = fonteDaImagem(foto, tamanho);
  const letras = inicial.length <= 2 ? inicial : inicial.slice(0, 1);
  return (
    <View
      style={[
        estilos.roda,
        { width: tamanho, height: tamanho, borderRadius: tamanho / 2, backgroundColor: fundo ?? cor.destaque },
      ]}
      accessible={false}
      aria-hidden
    >
      {fonteDaFoto ? (
        <Image
          source={fonteDaFoto}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={foco ? posicaoDe(foco) : focoDa(foto)}
          accessible={false}
        />
      ) : (
        <Text
          style={[
            estilos.inicial,
            { fontSize: tamanho * (letras.length > 1 ? 0.36 : 0.42), color: fundo ? '#fff' : cor.sobreDestaque },
          ]}
          allowFontScaling={false}
        >
          {letras.toLocaleUpperCase('pt-BR')}
        </Text>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  roda: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  inicial: { fontFamily: fonte.display },
});
