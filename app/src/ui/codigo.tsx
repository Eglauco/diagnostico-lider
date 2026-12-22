import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Texto, Toque } from './base';
import { cor, esp } from './tema';

/** Quanto esperar para pedir outro código (o servidor também limita). */
const ESPERA = 60;

/**
 * O "Enviar outro código", que só libera depois de um minuto (com a contagem à vista), para a pessoa não pedir
 * vários seguidos enquanto o primeiro ainda está chegando.
 */
export function ReenviarCodigo({ aoReenviar, enviadoEm }: { aoReenviar: () => Promise<void>; enviadoEm: number }) {
  const [agora, setAgora] = useState(Date.now);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(relogio);
  }, []);
  const faltam = Math.max(0, ESPERA - Math.floor((agora - enviadoEm) / 1000));
  return (
    <View style={estilos.linha}>
      <Texto variante="legenda">Não chegou? Veja também o spam.</Texto>
      <Toque
        accessibilityRole="button"
        disabled={faltam > 0 || enviando}
        accessibilityState={{ disabled: faltam > 0 || enviando }}
        onPress={async () => {
          setEnviando(true);
          try {
            await aoReenviar();
          } finally {
            setEnviando(false);
          }
        }}
        style={estilos.botao}
      >
        <Texto
          variante="corpoForte"
          style={{ color: faltam > 0 ? cor.texto3 : cor.texto, textDecorationLine: faltam > 0 ? 'none' : 'underline' }}
        >
          {faltam > 0 ? `Enviar outro em ${faltam} s` : enviando ? 'Enviando…' : 'Enviar outro código'}
        </Texto>
      </Toque>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { gap: 2, alignItems: 'flex-start' },
  botao: { minHeight: 44, justifyContent: 'center', paddingRight: esp.md },
});
