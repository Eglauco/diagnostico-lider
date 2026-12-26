import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { cor, fonte } from './tema';

// As mesmas contas de frontend/src/app/compartilhado/curva-carreira.ts (e de scripts/gerar-marca.mjs, que desenha
// o ícone): a curva da carreira (subida, platô e queda) e a próxima curva, que sobe de novo.
export const alturaNaCurva = (t: number) =>
  1 / (1 + Math.exp(-11 * (t - 0.3))) - (t > 0.66 ? ((t - 0.66) / 0.34) ** 2 * 0.42 : 0);
const alturaNaProximaCurva = (t: number) => 0.55 + 0.68 / (1 + Math.exp(-13 * (t - 0.8)));

function caminho(inicio: number, fim: number, f: (t: number) => number): string {
  const pontos: string[] = [];
  for (let i = 0; i <= 48; i++) {
    const t = inicio + ((fim - inicio) * i) / 48;
    pontos.push(`${i ? 'L' : 'M'}${(15 + t * 70).toFixed(2)} ${(76 - (f(t) / 1.25) * 50).toFixed(2)}`);
  }
  return pontos.join(' ');
}

const PRIMEIRA = caminho(0, 1, alturaNaCurva);
const PROXIMA = caminho(0.55, 1, alturaNaProximaCurva);

/** O desenho da marca (as duas curvas), no tamanho dado. */
export function Simbolo({ tamanho = 28 }: { tamanho?: number }) {
  return (
    <View aria-hidden>
      <Svg width={tamanho} height={tamanho} viewBox="10 18 80 64">
        <Path d={PRIMEIRA} stroke={cor.texto} strokeOpacity={0.45} strokeWidth={8} fill="none" strokeLinecap="round" />
        <Path d={PROXIMA} stroke={cor.brasa} strokeWidth={9.5} fill="none" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

/** A marca com o nome: o símbolo e "Liderança Adulta" em duas linhas, ou só o símbolo (compacta). */
export function Marca({ compacta, tamanho = 30 }: { compacta?: boolean; tamanho?: number }) {
  return (
    <View style={estilos.marca} accessibilityRole="image" accessibilityLabel="Liderança Adulta">
      <Simbolo tamanho={tamanho} />
      {compacta ? null : (
        <View>
          <Text style={[estilos.linha, { fontSize: tamanho * 0.52, lineHeight: tamanho * 0.56 }]}>Liderança</Text>
          <Text style={[estilos.linha, { fontSize: tamanho * 0.52, lineHeight: tamanho * 0.56 }]}>Adulta</Text>
        </View>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  marca: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  linha: { fontFamily: fonte.display, color: cor.texto, letterSpacing: -0.4 },
});
