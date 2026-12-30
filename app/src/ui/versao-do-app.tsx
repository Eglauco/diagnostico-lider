import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { gravar, ler } from '@/api/armazenamento';
import { api, VERSAO } from '@/api/cliente';
import type { ConfiguracaoDoApp } from '@/api/tipos';
import { maisNova } from '@/dominio/versao';

import { Botao, Texto } from './base';
import { Marca } from './marca';
import { avisarNoApp } from './recado-do-app';
import { cor, esp, fonte } from './tema';

const HORA = 3_600_000;
const SEMANA = 7 * 24 * HORA;
/** O recado espera a primeira tela aparecer. */
const ESPERA = 3_000;
const AVISADA = 'versao.avisada';

/** O aplicativo da loja e, se ele não abrir, a página dela. O id da Apple é o do app na App Store Connect. */
const NA_LOJA = Platform.select({
  ios: ['itms-apps://apps.apple.com/app/id6850895229', 'https://apps.apple.com/br/app/id6850895229'],
  default: [
    'market://details?id=br.com.liderancaadulta.app',
    'https://play.google.com/store/apps/details?id=br.com.liderancaadulta.app',
  ],
});

const abrirALoja = (): void =>
  void Linking.openURL(NA_LOJA[0])
    .catch(() => Linking.openURL(NA_LOJA[1]))
    .catch(() => undefined);

/** O que o servidor diz das versões do app (AppDoPortalController). Sem resposta, o app segue como está: a rede nunca tranca a entrada. */
const useConfiguracao = () =>
  useQuery({
    queryKey: ['versao-do-app'],
    queryFn: ({ signal }) => api<ConfiguracaoDoApp>('/api/app/v1/config', { sinal: signal }),
    staleTime: HORA,
  }).data;

/** A equipe aposentou esta versão: no lugar do app, só o convite para atualizar. */
export function useVersaoAposentada(): boolean {
  const minima = useConfiguracao()?.versaoMinima;
  return !!minima && maisNova(minima, VERSAO);
}

export function AtualizeOApp() {
  const margens = useSafeAreaInsets();
  return (
    <ScrollView
      style={estilos.tela}
      contentContainerStyle={[
        estilos.conteudo,
        { paddingTop: margens.top + esp.xl, paddingBottom: margens.bottom + esp.xl },
      ]}
    >
      <Marca altura={72} soSimbolo muda />
      <View style={estilos.texto}>
        <Text style={estilos.titulo} accessibilityRole="header">
          Atualize o aplicativo
        </Text>
        <Texto style={estilos.frase}>
          Saiu uma versão nova, e esta parou de funcionar. A sua conta, as suas aulas e os seus certificados continuam
          iguais.
        </Texto>
      </View>
      <Botao
        rotulo={Platform.OS === 'ios' ? 'Atualizar na App Store' : 'Atualizar no Google Play'}
        tipo="destaque"
        cheio
        aoTocar={abrirALoja}
      />
    </ScrollView>
  );
}

/**
 * Um recado da equipe (uma manutenção) aparece a cada vez que o app abre; o de versão nova, no máximo uma vez por semana, porque quase
 * todo celular atualiza sozinho. Não desenha nada: quem mostra é o RecadoDoApp.
 */
export function RecadosDaVersao(): null {
  const configuracao = useConfiguracao();
  const recado = configuracao?.aviso;
  const nova = configuracao?.versaoRecomendada;
  useEffect(() => {
    let saiu = false;
    const relogio = setTimeout(async () => {
      if (recado) return avisarNoApp({ texto: recado, acao: { rotulo: 'Entendi', aoTocar: () => undefined } });
      if (!nova || !maisNova(nova, VERSAO)) return;
      const [versao, quando] = ((await ler(AVISADA)) ?? '').split(' ');
      if (saiu || (versao === nova && Date.now() - Number(quando) < SEMANA)) return;
      avisarNoApp({
        texto: 'Tem uma versão nova do aplicativo.',
        acao: { rotulo: 'Atualizar', aoTocar: abrirALoja },
      });
      void gravar(AVISADA, `${nova} ${Date.now()}`).catch(() => undefined);
    }, ESPERA);
    return () => {
      saiu = true;
      clearTimeout(relogio);
    };
  }, [recado, nova]);
  return null;
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 480,
    gap: esp.xl,
    paddingHorizontal: esp.lg,
  },
  texto: { gap: esp.sm },
  titulo: {
    fontFamily: fonte.display,
    fontSize: 32,
    lineHeight: 37,
    letterSpacing: -0.8,
    color: cor.texto,
    textAlign: 'center',
  },
  frase: { maxWidth: 400, fontSize: 17, lineHeight: 25, textAlign: 'center' },
});
