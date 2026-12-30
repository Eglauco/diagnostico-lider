import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { atualDe, barraDe, dispensar, useSuporte } from '@/api/suporte';
import { semPressa, type Barra } from '@/dominio/suporte';
import { useBarraNaTela, useTecladoAberto } from '@/ui/barra-de-abas';
import { BotaoDeIcone, tocar, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { ALTURA_DA_BARRA, FOLGA_DA_BARRA, flutuaEmbaixo, ocupaOAlto, useMedidas } from '@/ui/medidas';
import { cor, fonte, MARGEM } from '@/ui/tema';

import { abrirAtendimento } from './abrir';
import { Rosto } from './rosto';

const ALTURA = 52;

/**
 * As telas com algo preso embaixo, uma tarefa para terminar ou um vídeo: ali o lugar na fila espera, e só o que pede a pessoa
 * (chegou a vez, uma resposta) aparece, no alto.
 */
const SO_QUANDO_CHAMA =
  /^\/(aceitar-termos|assistir|avaliacao|clipes|post|escrever|perguntar|perguntas|excluir-conta|meu-perfil|perfil-na-comunidade|mentor\/responder|mensagens\/|planos|tudo-aberto)/;
/** Um vídeo na tela toda não desce para dar lugar a ela. */
const POR_CIMA_DO_VIDEO = /^\/(assistir|clipes)/;

/** O atendimento acompanha a pessoa pelo app: o que a barra diz agora e onde ela fica (nulo: não há barra). */
function useBarraDoSuporte(): {
  barra: Barra;
  id: number;
  daParaFechar: boolean;
  lugar: 'alto' | 'embaixo';
  /** As telas descem para ela não cobrir o voltar nem os botões do alto. */
  descem: boolean;
} | null {
  const caminho = usePathname();
  const barra = useSuporte(barraDe);
  const estado = useSuporte((s) => atualDe(s)?.estado ?? null);
  // A lista das Mensagens tem o caminho do Suporte no alto dela, que já diz o mesmo.
  const noAtalho = useSuporte((s) => s.atalhoNaTela);
  const teclado = useTecladoAberto();
  if (!barra || !estado || noAtalho || teclado) return null;
  const soQuandoChama = SO_QUANDO_CHAMA.test(caminho);
  if (soQuandoChama && barra.tom !== 'chama') return null;
  return {
    barra,
    id: estado.id,
    daParaFechar: semPressa(estado),
    lugar: soQuandoChama ? 'alto' : 'embaixo',
    descem: soQuandoChama && !POR_CIMA_DO_VIDEO.test(caminho),
  };
}

/** "Suporte · 2º lugar na fila": discreta enquanto a pessoa espera, acesa quando é a vez dela. Um toque abre a conversa. */
export function BarraDoSuporte() {
  const aqui = useBarraDoSuporte();
  const margens = useSafeAreaInsets();
  const comAbas = useBarraNaTela();
  const { largura } = useMedidas();
  const parado = useReducedMotion();
  const quem = useSuporte((s) => atualDe(s)?.estado?.atendente ?? null);
  const novas = useSuporte((s) => atualDe(s)?.estado?.novas ?? 0);
  const embaixo = aqui?.lugar === 'embaixo';
  useEffect(() => {
    if (!embaixo) return;
    flutuaEmbaixo(ALTURA + 10);
    return () => flutuaEmbaixo(0);
  }, [embaixo]);
  const descem = !!aqui?.descem;
  useEffect(() => {
    if (!descem) return;
    ocupaOAlto(ALTURA + 12);
    return () => ocupaOAlto(0);
  }, [descem]);
  if (!aqui) return null;
  const { barra, id, daParaFechar, lugar } = aqui;
  const chama = barra.tom === 'chama';
  const noAlto = lugar === 'alto';
  const texto = chama ? cor.sobreDestaque : cor.texto;
  return (
    <View
      style={[
        estilos.area,
        noAlto
          ? { top: margens.top + 8 }
          : { bottom: margens.bottom + (comAbas ? FOLGA_DA_BARRA + ALTURA_DA_BARRA + 10 : 12) },
      ]}
      pointerEvents="box-none"
    >
      <Animated.View
        key={lugar}
        entering={parado ? undefined : (noAlto ? FadeInUp : FadeInDown).duration(320)}
        exiting={parado ? undefined : FadeOut.duration(160)}
        style={[
          estilos.pilula,
          { maxWidth: Math.min(440, largura - MARGEM * 2) },
          chama ? { backgroundColor: cor.destaque } : estilos.discreta,
        ]}
      >
        <Toque
          accessibilityRole="button"
          accessibilityLabel={`Suporte. ${barra.texto}${novas ? `. ${novas} ${novas === 1 ? 'mensagem nova' : 'mensagens novas'}` : ''}`}
          accessibilityHint="Abre a conversa com o Suporte"
          accessibilityLiveRegion="polite"
          onPress={() => {
            tocar();
            abrirAtendimento(id);
          }}
          style={estilos.toque}
        >
          <Rosto quem={quem} tamanho={32} />
          <Text style={[estilos.texto, { color: texto }]} numberOfLines={1}>
            {barra.texto}
          </Text>
          {novas && !daParaFechar ? (
            <View style={[estilos.numero, chama && { backgroundColor: cor.sobreDestaque }]}>
              <Text style={[estilos.textoDoNumero, chama && { color: cor.destaque }]}>{novas > 9 ? '9+' : novas}</Text>
            </View>
          ) : null}
          {daParaFechar ? null : <Icone nome="direita" tamanho={18} cor={texto} />}
        </Toque>
        {daParaFechar ? (
          <BotaoDeIcone
            icone="fechar"
            rotulo="Fechar este aviso"
            tamanho={18}
            corDoIcone={texto}
            aoTocar={() => {
              tocar();
              dispensar();
            }}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  area: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pilula: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: ALTURA,
    borderRadius: ALTURA / 2,
    boxShadow: '0 6px 24px rgba(0, 0, 0, 0.5)',
  },
  discreta: { borderWidth: 1, borderColor: cor.linhaForte, backgroundColor: cor.camada3 },
  toque: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: ALTURA - 2,
    paddingLeft: 10,
    paddingRight: 14,
  },
  texto: { flexShrink: 1, fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20 },
  numero: {
    minWidth: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: cor.destaque,
  },
  textoDoNumero: { fontFamily: fonte.textoNegrito, fontSize: 12, lineHeight: 16, color: cor.sobreDestaque },
});
