import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useSessao } from '@/api/sessao';

import { Marca } from '../marca';
import { cor, fonte } from '../tema';

/** A curva do certificado, no desenho de 1000 x 100 (frontend/src/app/certificado/certificado-publico.ts). */
const CURVA = 'M0 92 C 210 92 330 90 470 66 S 760 16 976 12';
const PONTO = { x: 97.6, y: 12 };
const LARGURA_DA_CURVA = 300;
const ALTURA_DA_CURVA = 22;

/**
 * O certificado que espera a pessoa, já com o nome dela: o alto do papel de verdade, sobre outros dois. É um desenho: não tem código, nem
 * data, nem o "certificamos". O mesmo do site (portal/planos/previa-do-certificado.ts).
 */
export function PreviaDoCertificado({ conteudo }: { conteudo: string }) {
  const { pessoa } = useSessao();
  return (
    <>
      <View style={[estilos.papel, estilos.deTras, { transform: [{ rotate: '5deg' }], opacity: 0.45 }]} />
      <View style={[estilos.papel, estilos.deTras, { transform: [{ rotate: '1.8deg' }], opacity: 0.75 }]} />
      <View style={[estilos.papel, { transform: [{ rotate: '-1.6deg' }] }]}>
        <View style={estilos.fio} />
        <View style={estilos.topo}>
          <Marca soSimbolo altura={24} noClaro muda />
          <Text style={estilos.palavra}>CERTIFICADO</Text>
        </View>
        <Text style={estilos.nome} numberOfLines={1}>
          {pessoa?.nome}
        </Text>
        <Svg
          width={LARGURA_DA_CURVA}
          height={ALTURA_DA_CURVA}
          viewBox={`0 0 ${LARGURA_DA_CURVA} ${ALTURA_DA_CURVA}`}
          style={estilos.curva}
        >
          <Path
            d={CURVA}
            fill="none"
            stroke={cor.ascensao}
            strokeWidth={3.5}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            transform={`scale(${LARGURA_DA_CURVA / 1000}, ${ALTURA_DA_CURVA / 100})`}
          />
          <Circle
            cx={(PONTO.x / 100) * LARGURA_DA_CURVA}
            cy={(PONTO.y / 100) * ALTURA_DA_CURVA}
            r={5.5}
            fill={cor.ascensao}
          />
        </Svg>
        <Text style={estilos.conteudo} numberOfLines={1}>
          {conteudo}
        </Text>
      </View>
    </>
  );
}

const estilos = StyleSheet.create({
  papel: {
    position: 'absolute',
    top: 38,
    left: '7%',
    right: '7%',
    height: 210,
    maxWidth: 460,
    paddingTop: 16,
    paddingLeft: 24,
    paddingRight: 18,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  deTras: { backgroundColor: '#DCE6E1' },
  fio: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5, backgroundColor: cor.abeto },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  palavra: { fontFamily: fonte.textoForte, fontSize: 10, letterSpacing: 2.6, color: cor.abeto },
  nome: {
    marginTop: 10,
    fontFamily: fonte.display,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.6,
    color: cor.abeto,
  },
  curva: { marginLeft: -24, marginTop: 2, marginBottom: 4 },
  conteudo: { fontFamily: fonte.titulo, fontSize: 16.5, lineHeight: 22, color: cor.abeto },
});
