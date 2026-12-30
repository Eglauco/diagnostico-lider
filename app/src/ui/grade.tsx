import { StyleSheet, View } from 'react-native';

import type { Titulo } from '@/dominio/catalogo';

import { Cartaz } from './cartaz';
import { larguraNaGrade, useMedidas, VAO } from './medidas';
import { MARGEM } from './tema';

/** Os cartazes em grade, na largura toda: 3 colunas no celular, 4 no tablet em pé e 6 deitado. */
export function Grade({
  titulos,
  top10,
  largura,
  colunas,
  semSinal,
}: {
  titulos: Titulo[];
  top10?: Set<string>;
  /** A largura da área (sem ela, a da tela). */
  largura?: number;
  colunas?: number;
  /** A página já diz que todos são gratuitos: o selo repetiria isso em cada um. */
  semSinal?: boolean;
}) {
  const medidas = useMedidas();
  const doCartaz = larguraNaGrade(largura ?? medidas.largura, colunas ?? medidas.colunas);
  return (
    <View style={estilos.grade}>
      {titulos.map((t) => (
        <Cartaz key={t.id} titulo={t} largura={doCartaz} noTop10={top10?.has(t.id)} semSinal={semSinal} />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: VAO, paddingHorizontal: MARGEM },
});
