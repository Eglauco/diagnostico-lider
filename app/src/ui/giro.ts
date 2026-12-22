import * as ScreenOrientation from 'expo-screen-orientation';
import { Dimensions, Platform } from 'react-native';

import { LARGURA_DO_TABLET } from './medidas';

export function ehTablet(): boolean {
  const { width, height } = Dimensions.get('screen');
  return Math.min(width, height) >= LARGURA_DO_TABLET;
}

/** O giro do app fora do player: no tablet, livre (vale o "girar" do aparelho); no celular, sempre em pé. */
export function liberarGiro(): void {
  if (Platform.OS === 'web') return;
  const ajuste = ehTablet()
    ? ScreenOrientation.unlockAsync()
    : ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
  void ajuste.catch(() => undefined);
}

/** O player ocupa a tela deitada. */
export function deitarTela(): void {
  if (Platform.OS === 'web') return;
  void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => undefined);
}
