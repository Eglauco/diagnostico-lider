import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans/700Bold';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { ErroDaApi } from '@/api/cliente';
import { ProvedorDaSessao, useSessao } from '@/api/sessao';
import { useEstado } from '@/dominio/estado';
import { LOJA_NO_APP } from '@/dominio/loja';
import { PLANOS_NO_APP, VENDE_NO_APP } from '@/dominio/planos';
import { presente } from '@/dominio/uso';
import { BarraDeAbas } from '@/ui/barra-de-abas';
import { FolhaDeCompartilhar } from '@/ui/folha-de-compartilhar';
import { liberarGiro } from '@/ui/giro';
import { useOAltoOcupado } from '@/ui/medidas';
import { OuvinteDasMensagens } from '@/ui/mensagens/ouvinte';
import { OuvinteAoVivo } from '@/ui/ouvinte-ao-vivo';
import { AcompanhaOPlano } from '@/ui/planos/acompanhar';
import { AssinouNoSite } from '@/ui/planos/assinou-no-site';
import { ComprasDaConta } from '@/ui/planos/compras-da-conta';
import { FolhaDoPlano } from '@/ui/planos/folha-do-plano';
import { ConviteDoPush, OuvinteDoPush } from '@/ui/push';
import { RecadoDoApp } from '@/ui/recado-do-app';
import { BarraDoSuporte } from '@/ui/suporte/barra';
import { cor } from '@/ui/tema';
import { AtualizeOApp, RecadosDaVersao, useVersaoAposentada } from '@/ui/versao-do-app';

void SplashScreen.preventAutoHideAsync();
void SystemUI.setBackgroundColorAsync(cor.fundo);

/** Sem rede ou com o servidor fora, tenta de novo duas vezes; um erro do pedido (404, 403) não adianta repetir. */
const consultas = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (vezes, erro) => vezes < 2 && (!(erro instanceof ErroDaApi) || erro.status === 0 || erro.status >= 500),
      staleTime: 30_000,
    },
  },
});

/** Ao voltar para o app, as consultas vencidas são lidas de novo (o que mudou aparece sem puxar a tela). */
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (estado) => {
    focusManager.setFocused(estado === 'active');
    if (estado === 'active') presente();
  });
}

/** As páginas do catálogo sobem do meio da tela com a de trás escurecendo, como nos apps de vídeo. */
const ABRIR_DE_BAIXO = { animation: 'fade_from_bottom' } as const;

/** Quem acompanha o plano, conforme o que este app faz com ele (dominio/planos.ts). */
const DoPlano = VENDE_NO_APP ? ComprasDaConta : PLANOS_NO_APP ? AssinouNoSite : FolhaDoPlano;

/** Enquanto falta aceitar os Termos, qualquer outra tela leva ao aceite. Fora disso, o roteador vai para entrar ou para o Início. */
const AO_ACEITE = { name: 'aceitar-termos' } as const;

const TEMA = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: cor.fundo,
    card: cor.fundo,
    text: cor.texto,
    border: cor.linha,
    primary: cor.destaque,
  },
};

export default function Raiz() {
  const [fontes, falhaDasFontes] = useFonts({
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    InstrumentSans_700Bold,
  });
  if (!fontes && !falhaDasFontes) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: cor.fundo }}>
      {/* De borda a borda: no app instalado já é assim; no Expo Go, só com isto o campo encosta no teclado. */}
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent preserveEdgeToEdge>
        <QueryClientProvider client={consultas}>
          <ThemeProvider value={TEMA}>
            <ProvedorDaSessao>
              <Navegacao />
            </ProvedorDaSessao>
          </ThemeProvider>
        </QueryClientProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

/**
 * As telas: as de fora (entrar, criar conta, esqueci a senha) só sem sessão; as de dentro só com ela. Trocar de
 * situação leva a pessoa à primeira tela permitida, sem deixar voltar para a outra.
 *
 * Quem ainda não aceitou os Termos de uso só tem a tela de aceite e o que funciona sem ele (os certificados, o Suporte e
 * excluir a conta).
 */
function Navegacao() {
  const { situacao, pessoa } = useSessao();
  const carregar = useEstado((e) => e.carregar);
  const limpar = useEstado((e) => e.limpar);
  const noAlto = useOAltoOcupado();
  const aposentada = useVersaoAposentada();

  useEffect(() => {
    if (situacao === 'abrindo') return;
    void SplashScreen.hideAsync();
    if (situacao === 'dentro') {
      void carregar();
      presente();
    } else {
      limpar();
    }
  }, [situacao, carregar, limpar]);

  // Saiu do app: manda o que faltava. Voltou: traz o que a pessoa fez em outro aparelho.
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (estado) => {
      const { salvarAgora, atualizar } = useEstado.getState();
      void (estado === 'active' ? atualizar() : salvarAgora());
    });
    return () => assinatura.remove();
  }, []);

  // No celular o app fica em pé; no tablet ele gira com a pessoa.
  useEffect(liberarGiro, []);

  if (situacao === 'abrindo') return null;
  if (aposentada) return <AtualizeOApp />;
  const dentro = situacao === 'dentro';
  const falta = dentro && !!pessoa?.aceitarTermos;
  const livre = dentro && !falta;
  return (
    <>
      <StatusBar style="light" />
      <View style={{ flex: 1, paddingTop: noAlto }}>
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: cor.fundo }, animation: 'default' }}
        >
          <Stack.Protected guard={!dentro} redirectTo={AO_ACEITE}>
            <Stack.Screen name="entrar" />
            <Stack.Screen name="criar-conta" />
            <Stack.Screen name="esqueci-a-senha" />
          </Stack.Protected>
          <Stack.Protected guard={falta}>
            <Stack.Screen name="aceitar-termos" />
          </Stack.Protected>
          <Stack.Protected guard={livre} redirectTo={AO_ACEITE}>
            <Stack.Screen name="(abas)" />
            <Stack.Screen name="conteudo/[id]" options={ABRIR_DE_BAIXO} />
            <Stack.Screen name="assistir/[id]" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="avisos" />
            <Stack.Screen name="avisos-no-celular" />
            <Stack.Screen name="ranking" />
            <Stack.Screen name="avaliacoes" />
            <Stack.Screen name="avaliacao/[id]/[modulo]" />
            <Stack.Screen name="meu-perfil" />
            <Stack.Screen name="minha-lista" options={ABRIR_DE_BAIXO} />
            <Stack.Screen name="categoria/[id]" options={ABRIR_DE_BAIXO} />
            <Stack.Screen name="novidades" options={ABRIR_DE_BAIXO} />
            <Stack.Screen name="gratuitos" options={ABRIR_DE_BAIXO} />
            <Stack.Screen name="post/[id]" />
            <Stack.Screen name="lider/[codigo]" />
            <Stack.Screen name="mentores/[id]" />
            <Stack.Screen name="perfil-na-comunidade" />
            <Stack.Screen name="busca-na-comunidade" options={{ animation: 'fade' }} />
            <Stack.Screen name="escrever" options={{ presentation: 'modal' }} />
            <Stack.Screen name="perguntas/[id]" options={ABRIR_DE_BAIXO} />
            <Stack.Screen name="perguntar" options={{ presentation: 'modal' }} />
            <Stack.Screen name="minhas-perguntas" />
            <Stack.Screen name="mentor/index" />
            <Stack.Screen name="mentor/responder" options={{ presentation: 'modal' }} />
            <Stack.Screen name="pessoas-bloqueadas" />
            <Stack.Screen name="mensagens" />
          </Stack.Protected>
          <Stack.Protected guard={livre && LOJA_NO_APP} redirectTo={AO_ACEITE}>
            <Stack.Screen name="loja/index" />
            <Stack.Screen name="loja/[id]" />
            <Stack.Screen name="loja/pedidos" />
          </Stack.Protected>
          <Stack.Protected guard={dentro}>
            <Stack.Screen name="certificados" />
            <Stack.Screen name="excluir-conta" />
            <Stack.Screen name="suporte" />
          </Stack.Protected>
          <Stack.Protected guard={livre && PLANOS_NO_APP} redirectTo={AO_ACEITE}>
            <Stack.Screen name="planos" options={ABRIR_DE_BAIXO} />
            <Stack.Screen name="tudo-aberto" options={{ animation: 'fade' }} />
          </Stack.Protected>
          {/* Quem ainda não aceitou os Termos também cancela a assinatura. */}
          <Stack.Protected guard={dentro && PLANOS_NO_APP}>
            <Stack.Screen name="meu-plano" />
          </Stack.Protected>
        </Stack>
      </View>
      {livre ? <BarraDeAbas /> : null}
      {dentro ? <BarraDoSuporte /> : null}
      {dentro ? <RecadoDoApp /> : null}
      {livre ? <RecadosDaVersao /> : null}
      {livre ? <FolhaDeCompartilhar /> : null}
      {livre ? <AcompanhaOPlano /> : null}
      {livre ? <DoPlano /> : null}
      <OuvinteDoPush />
      <OuvinteDasMensagens />
      <OuvinteAoVivo />
      {livre ? <ConviteDoPush /> : null}
    </>
  );
}
