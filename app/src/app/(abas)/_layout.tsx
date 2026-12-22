import { Tabs } from 'expo-router/js-tabs';

import { cor } from '@/ui/tema';

/**
 * As quatro abas do app: Início, Comunidade, Buscar e Minha jornada (decisão do dono, 21/12/2026). A barra não é
 * daqui: ela flutua por cima de todas as telas (ui/barra-de-abas.tsx, no _layout da raiz).
 */
export default function Abas() {
  return (
    <Tabs
      tabBar={() => null}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: cor.fundo }, animation: 'fade' }}
    >
      <Tabs.Screen name="index" options={{ title: 'Início' }} />
      <Tabs.Screen name="comunidade" options={{ title: 'Comunidade' }} />
      <Tabs.Screen name="buscar" options={{ title: 'Buscar' }} />
      <Tabs.Screen name="jornada" options={{ title: 'Minha jornada' }} />
    </Tabs>
  );
}
