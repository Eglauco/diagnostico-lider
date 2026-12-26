import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

/** No Android, o "voltar" desfaz primeiro o que está por cima da tela (uma busca aberta, um passo), como a seta dela. */
export function useVoltarDoAndroid(ativo: boolean, desfazer: () => void): void {
  const ultimo = useRef(desfazer);
  useEffect(() => {
    ultimo.current = desfazer;
  });
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android' || !ativo) return;
      const ouvinte = BackHandler.addEventListener('hardwareBackPress', () => {
        ultimo.current();
        return true;
      });
      return () => ouvinte.remove();
    }, [ativo]),
  );
}
