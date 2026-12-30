import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type ViewStyle,
} from 'react-native';

import { Icone, type NomeDoIcone } from './icones';
import { Brilho } from './planos/brilho';
import { TELA_ESTREITA } from './medidas';
import { ALVO, cor, esp, raio, tipo } from './tema';

export type Variante = keyof typeof tipo;

/**
 * Até onde cada estilo cresce com a letra do aparelho (os outros, até o dobro): um título já é grande, e com mais do que isto uma
 * palavra comprida não caberia na linha.
 */
const ATE_ONDE_CRESCE: Partial<Record<Variante, number>> = { display: 1.6, titulo: 1.7, subtitulo: 1.8, fileira: 1.8 };

/** O texto do app, num dos estilos do tema (corpo, se nada for dito). */
export function Texto({ variante = 'corpo', style, ...props }: TextProps & { variante?: Variante }) {
  return <Text maxFontSizeMultiplier={ATE_ONDE_CRESCE[variante] ?? 2} {...props} style={[tipo[variante], style]} />;
}

/** Um leve toque no aparelho nas ações que mudam algo (Minha lista, curtir, enviar). No navegador, nada. */
export function tocar(forte = false): void {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(forte ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(
    () => undefined,
  );
}

/** Um Pressable com a resposta visual do toque (escurece e encolhe um pouco, sem mexer no layout). */
export function Toque({
  style,
  children,
  ...props
}: PressableProps & { style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  return (
    <Pressable
      {...props}
      style={({ pressed }) => [style, pressed && !props.disabled && estilos.pressionado]}
      android_ripple={undefined}
    >
      {children}
    </Pressable>
  );
}

/**
 * A letra ocupa mais do que o lugar dela: a do aparelho está grande, ou a tela é estreita. Ali o nome de um botão pode ocupar duas
 * linhas, em vez de acabar em "…".
 */
export function useLetraGrande(): boolean {
  const { fontScale, width } = useWindowDimensions();
  return fontScale > 1.1 || width < TELA_ESTREITA;
}

/** plano: o dourado, só no botão que leva ao plano pago. */
type TipoDeBotao = 'primario' | 'secundario' | 'destaque' | 'fantasma' | 'perigo' | 'plano';

interface PropsDoBotao {
  rotulo: string;
  /** O nome para o leitor de tela, quando o rótulo é curto demais sem o que está em volta ("Perguntar a Diego"). */
  nome?: string;
  aoTocar?: () => void;
  tipo?: TipoDeBotao;
  icone?: NomeDoIcone;
  carregando?: boolean;
  desligado?: boolean;
  /** Ocupa a largura toda (os botões grandes da página do conteúdo e dos formulários). */
  cheio?: boolean;
  dica?: string;
  /** Uma luz passa por ele uma vez, quando aparece (o botão do plano). */
  brilha?: boolean;
  style?: StyleProp<ViewStyle>;
}

const CORES_DO_BOTAO: Record<TipoDeBotao, { fundo: string; texto: string; borda?: string }> = {
  primario: { fundo: cor.texto, texto: cor.fundo },
  secundario: { fundo: 'rgba(237, 242, 239, 0.16)', texto: cor.texto },
  destaque: { fundo: cor.destaque, texto: cor.sobreDestaque },
  fantasma: { fundo: 'transparent', texto: cor.texto, borda: cor.linhaForte },
  perigo: { fundo: 'transparent', texto: cor.erro, borda: 'rgba(255, 138, 149, 0.4)' },
  plano: { fundo: cor.plano, texto: cor.sobrePlano },
};

export function Botao({
  rotulo,
  nome,
  aoTocar,
  tipo: t = 'primario',
  icone,
  carregando,
  desligado,
  cheio,
  dica,
  brilha,
  style,
}: PropsDoBotao) {
  const c = CORES_DO_BOTAO[t];
  const parado = desligado || carregando;
  const letraGrande = useLetraGrande();
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={nome ?? rotulo}
      accessibilityHint={dica}
      accessibilityState={{ disabled: !!parado, busy: !!carregando }}
      disabled={parado}
      onPress={aoTocar}
      style={[
        estilos.botao,
        { backgroundColor: c.fundo, borderColor: c.borda ?? 'transparent', borderWidth: c.borda ? 1 : 0 },
        cheio && estilos.cheio,
        t === 'plano' && estilos.doPlano,
        desligado && estilos.desligado,
        style,
      ]}
    >
      {t === 'plano' ? (
        <LinearGradient
          colors={[cor.planoClaro, cor.plano, cor.planoEscuro]}
          locations={[0, 0.5, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.6 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {brilha ? <Brilho /> : null}
      {carregando ? (
        <ActivityIndicator color={c.texto} />
      ) : (
        <>
          {icone ? (
            // Dentro de uma View: no navegador, o desenho solto ficaria atrás do dourado.
            <View>
              <Icone nome={icone} tamanho={22} cor={c.texto} cheio={icone === 'play' || icone === 'trancado'} />
            </View>
          ) : null}
          <Text
            style={[tipo.botao, { color: c.texto }, letraGrande && estilos.nomeGrande]}
            numberOfLines={letraGrande ? 2 : 1}
            maxFontSizeMultiplier={1.5}
          >
            {rotulo}
          </Text>
        </>
      )}
    </Toque>
  );
}

/** Um botão só de ícone, com o nome para o leitor de tela e o alvo de 48 dp mesmo com o desenho menor. */
export function BotaoDeIcone({
  icone,
  rotulo,
  aoTocar,
  tamanho = 24,
  corDoIcone = cor.texto,
  cheio,
  fundo,
  desligado,
  style,
}: {
  icone: NomeDoIcone;
  rotulo: string;
  aoTocar?: () => void;
  tamanho?: number;
  corDoIcone?: string;
  cheio?: boolean;
  fundo?: string;
  desligado?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={desligado ? { disabled: true } : undefined}
      disabled={desligado}
      onPress={aoTocar}
      hitSlop={8}
      style={[estilos.botaoDeIcone, fundo ? { backgroundColor: fundo } : null, style]}
    >
      <Icone nome={icone} tamanho={tamanho} cor={corDoIcone} cheio={cheio} />
    </Toque>
  );
}

/** A ação com ícone em cima e o nome embaixo (Minha lista, Avaliar, Compartilhar), como nos apps de vídeo. */
export function AcaoVertical({
  icone,
  rotulo,
  aoTocar,
  ativo,
  dica,
}: {
  icone: NomeDoIcone;
  rotulo: string;
  aoTocar?: () => void;
  ativo?: boolean;
  dica?: string;
}) {
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityHint={dica}
      accessibilityState={{ selected: !!ativo }}
      onPress={aoTocar}
      style={estilos.acaoVertical}
    >
      <Icone nome={icone} tamanho={26} cor={ativo ? cor.destaque : cor.texto} cheio={ativo} />
      <Text style={[tipo.legenda, { color: cor.texto2, textAlign: 'center' }]} maxFontSizeMultiplier={1.3}>
        {rotulo}
      </Text>
    </Toque>
  );
}

/** Um chip (filtro, categoria), com o estado selecionado. */
export function Chip({
  rotulo,
  ativo,
  aoTocar,
  icone,
}: {
  rotulo: string;
  ativo?: boolean;
  aoTocar?: () => void;
  icone?: NomeDoIcone;
}) {
  return (
    <Toque
      accessibilityRole="button"
      accessibilityState={{ selected: !!ativo }}
      onPress={aoTocar}
      hitSlop={6}
      style={[estilos.chip, ativo && estilos.chipAtivo]}
    >
      <Text style={[tipo.legenda, { color: ativo ? cor.fundo : cor.texto, fontFamily: 'InstrumentSans_600SemiBold' }]}>
        {rotulo}
      </Text>
      {icone ? <Icone nome={icone} tamanho={14} cor={ativo ? cor.fundo : cor.texto} /> : null}
    </Toque>
  );
}

/** A barra fina de quanto já foi visto (0 a 1). */
export function BarraDeProgresso({ fracao, style }: { fracao: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[estilos.trilho, style]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(fracao * 100) }}
    >
      <View style={[estilos.preenchido, { width: `${Math.max(2, Math.min(100, fracao * 100))}%` }]} />
    </View>
  );
}

/** Um pedaço cinza que pulsa no lugar do que está carregando (a forma certa, para nada pular depois). */
export function Esqueleto({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[estilos.esqueleto, style]} aria-hidden />;
}

/** O aviso de falha com o que fazer: a mensagem e "Tentar de novo". */
export function Falha({ mensagem, aoTentar }: { mensagem: string; aoTentar?: () => void }) {
  return (
    <View style={estilos.falha} accessibilityRole="alert">
      <Icone nome="alerta" tamanho={32} cor={cor.texto3} />
      <Texto style={{ textAlign: 'center' }}>{mensagem}</Texto>
      {aoTentar ? <Botao rotulo="Tentar de novo" icone="tentarDeNovo" tipo="secundario" aoTocar={aoTentar} /> : null}
    </View>
  );
}

/** A tela vazia, como convite: o que falta e o que fazer. */
export function Vazio({
  icone,
  titulo,
  texto,
  acao,
}: {
  icone: NomeDoIcone;
  titulo: string;
  texto: string;
  acao?: ReactNode;
}) {
  return (
    <View style={estilos.falha}>
      <Icone nome={icone} tamanho={40} cor={cor.texto3} />
      <Texto variante="subtitulo" style={{ textAlign: 'center' }}>
        {titulo}
      </Texto>
      <Texto style={{ textAlign: 'center' }}>{texto}</Texto>
      {acao}
    </View>
  );
}

const estilos = StyleSheet.create({
  pressionado: { opacity: 0.72, transform: [{ scale: 0.98 }] },
  botao: {
    minHeight: ALVO,
    borderRadius: raio.botao,
    paddingHorizontal: esp.lg,
    paddingVertical: esp.xxs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: esp.xs,
  },
  nomeGrande: { flexShrink: 1, textAlign: 'center' },
  cheio: { alignSelf: 'stretch' },
  doPlano: { overflow: 'hidden' },
  desligado: { opacity: 0.45 },
  botaoDeIcone: {
    minWidth: ALVO,
    minHeight: ALVO,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: raio.pilula,
  },
  acaoVertical: {
    minWidth: 72,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: esp.xs,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: raio.pilula,
    borderWidth: 1,
    borderColor: cor.linhaForte,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipAtivo: { backgroundColor: cor.texto, borderColor: cor.texto },
  trilho: { height: 3, backgroundColor: 'rgba(237, 242, 239, 0.24)', borderRadius: 2, overflow: 'hidden' },
  preenchido: { height: '100%', backgroundColor: cor.destaque, borderRadius: 2 },
  esqueleto: { backgroundColor: cor.camada2, borderRadius: raio.cartaz },
  falha: { alignItems: 'center', justifyContent: 'center', gap: esp.md, padding: esp.xl },
});
