import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { useEspacoDaBarra } from './medidas';
import { AvisoRapido, tempoNaTela, type Aviso } from './mensagens/aviso-rapido';

const useRecado = create<{ aviso: Aviso | null }>(() => ({ aviso: null }));
const fechar = () => useRecado.setState({ aviso: null });

/** Um recado curto que continua à vista quando a tela que o deu fecha ("Trecho enviado para Tatiane. Ver"). */
export const avisarNoApp = (aviso: Aviso) => useRecado.setState({ aviso });
/** A pessoa saiu da conta: o recado era para ela. */
export const esvaziarORecado = fechar;

/** No player, o recado fica acima da linha do tempo, sem cobrir os controles. */
const ACIMA_DOS_CONTROLES = 128;

/** Fica na raiz, por cima de todas as telas, logo acima da barra das abas e da do Suporte. */
export function RecadoDoApp() {
  const aviso = useRecado((e) => e.aviso);
  const margens = useSafeAreaInsets();
  const noPlayer = usePathname().startsWith('/assistir/');
  const espacoDaBarra = useEspacoDaBarra();
  useEffect(() => {
    if (!aviso) return;
    const relogio = setTimeout(fechar, tempoNaTela(aviso));
    return () => clearTimeout(relogio);
  }, [aviso]);
  return (
    <View
      style={[estilos.area, { bottom: noPlayer ? margens.bottom + ACIMA_DOS_CONTROLES : espacoDaBarra - 12 }]}
      pointerEvents="box-none"
    >
      <AvisoRapido aviso={aviso} aoFechar={fechar} />
    </View>
  );
}

const estilos = StyleSheet.create({ area: { position: 'absolute', left: 0, right: 0 } });
