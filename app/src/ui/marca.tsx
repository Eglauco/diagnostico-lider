import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { NOME_EM_DUAS_LINHAS, SIMBOLO, SIMBOLO_EM_24, SIMBOLO_PEQUENO } from './desenho-da-marca';
import { cor } from './tema';

/** A curva da carreira (subida, platô e queda): as mesmas contas de frontend/src/app/compartilhado/curva-carreira.ts. */
export const alturaNaCurva = (t: number) =>
  1 / (1 + Math.exp(-11 * (t - 0.3))) - (t > 0.66 ? ((t - 0.66) / 0.34) ** 2 * 0.42 : 0);

/**
 * A folga em volta do conjunto com o nome, na caixa de 100 de altura: as letras redondas passam meio ponto da linha de base. O
 * símbolo sozinho cabe inteiro na caixa, e uma folga o tiraria da grade de pixels.
 */
const FOLGA_DO_NOME = 1;
/** O A no claro: ali, a luz não teria contraste. */
const COBRE = '#C37022';

interface Opcoes {
  /** A altura do símbolo; o nome acompanha. */
  altura?: number;
  soSimbolo?: boolean;
  /** O leitor de tela passa por ela: quem está em volta já diz o que ela quer dizer. */
  muda?: boolean;
  /** Num fundo claro (o papel do certificado): abeto, com o A em cobre. */
  noClaro?: boolean;
}

/**
 * A marca Liderança Adulta: o símbolo e o nome em duas linhas ou só o símbolo. O desenho sai de scripts/marca/desenho.mjs, o
 * mesmo do site, dos e-mails e do ícone. Sozinho, o símbolo fica nítido em 24, 32 ou 40 de altura; com o nome, a partir de 40.
 */
export function Marca({ altura = 44, soSimbolo, muda, noClaro }: Opcoes) {
  const corte = altura >= 40 ? SIMBOLO : altura === 24 ? SIMBOLO_EM_24 : SIMBOLO_PEQUENO;
  const folga = soSimbolo ? 0 : FOLGA_DO_NOME;
  const largura = (soSimbolo ? 50 : NOME_EM_DUAS_LINHAS.largura) + 2 * folga;
  const alto = 100 + 2 * folga;
  const tinta = noClaro ? cor.abeto : cor.texto;
  return (
    <View
      accessible={!muda}
      accessibilityRole="image"
      accessibilityLabel={muda ? undefined : 'Liderança Adulta'}
      aria-hidden={muda}
    >
      <Svg
        width={(altura * largura) / 100}
        height={(altura * alto) / 100}
        viewBox={`${-folga} ${-folga} ${largura} ${alto}`}
      >
        <Path d={corte.L} fill={tinta} />
        <Path d={corte.A} fill={noClaro ? COBRE : cor.luz} />
        {soSimbolo ? null : <Path d={NOME_EM_DUAS_LINHAS.d} fill={tinta} />}
      </Svg>
    </View>
  );
}
