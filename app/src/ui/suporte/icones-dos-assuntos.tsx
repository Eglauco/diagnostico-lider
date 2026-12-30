import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { IconeDoAssunto } from '@/dominio/suporte';
import { cor } from '@/ui/tema';

/** Os mesmos desenhos do site e do painel (frontend/src/app/compartilhado/assuntos-do-suporte.ts): mude juntos. */
const TRACOS: Record<IconeDoAssunto, string[]> = {
  conta: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M4.5 20c.7-3.6 3.7-6 7.5-6s6.8 2.4 7.5 6'],
  video: [
    'M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5Z',
    'm10 9.2 5 2.8-5 2.8Z',
  ],
  certificado: ['M12 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Z', 'm8.5 13.5-1.3 7L12 18l4.8 2.5-1.3-7'],
  plano: [
    'M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5Z',
    'M3 9.7h18',
    'M6.8 15h3.4',
  ],
  loja: ['M5 8h14l-1 11.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5Z', 'M9 10.5V7a3 3 0 0 1 6 0v3.5'],
  conversa: ['M20 11.5a7.5 7.5 0 0 1-7.5 7.5 7.9 7.9 0 0 1-3.2-.7L4 20l1.5-4.6A7.5 7.5 0 1 1 20 11.5Z'],
  celular: [
    'M7 5.5A2.5 2.5 0 0 1 9.5 3h5A2.5 2.5 0 0 1 17 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 18.5Z',
    'M11 17.8h2',
  ],
  aviso: ['M6 16v-5.5a6 6 0 1 1 12 0V16l1.5 2h-15Z', 'M10 20.5a2.2 2.2 0 0 0 4 0'],
  outro: ['M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17Z', 'M9.6 9.6A2.5 2.5 0 1 1 12 12.7v.8', 'M12 16.6v.1'],
};

/** O desenho de um assunto do Suporte. O nome fica sempre ao lado: o leitor de tela pula o desenho. */
export function DesenhoDoAssunto({
  icone,
  tamanho = 24,
  cor: tinta = cor.texto,
}: {
  icone: IconeDoAssunto;
  tamanho?: number;
  cor?: string;
}) {
  return (
    <View aria-hidden style={{ flexShrink: 0 }}>
      <Svg width={tamanho} height={tamanho} viewBox="0 0 24 24">
        {(TRACOS[icone] ?? TRACOS.outro).map((d) => (
          <Path
            key={d}
            d={d}
            stroke={tinta}
            strokeWidth={1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
      </Svg>
    </View>
  );
}
