import { Image } from 'expo-image';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type TextStyle,
} from 'react-native';

import type { Envio } from '@/api/suporte';
import { numero } from '@/dominio/formatos';
import { LIMITE_DO_TEXTO, type ImagemPronta } from '@/dominio/suporte';
import { BotaoDeIcone, tocar } from '@/ui/base';
import { useCampoAberto, useSoltarOCampo } from '@/ui/campo-aberto';
import { cor, esp, fonte } from '@/ui/tema';

import { escolherImagem } from './escolher-imagem';

const naWeb = Platform.OS === 'web';
/** Uma linha: 13 em cima, 22 de texto e 13 embaixo. */
const UMA_LINHA = 48;
const LINHAS = 6;
/** O contador só aparece perto do fim. */
const FALTANDO = 400;

/** A altura do campo com uma linha, sem o espaço de baixo da tela (a borda, a folga e o campo). */
export const ALTURA_DO_CAMPO = 1 + esp.xs + UMA_LINHA;

/**
 * O campo de escrever ao Suporte: texto e, se ajudar, um print. Com uma linha, os botões ficam dos lados; quando o texto passa
 * disso, ele ocupa a largura toda e os botões descem. O texto mora aqui: escrever não redesenha a conversa.
 */
export function Compositor({
  rotulo,
  inicial,
  pe,
  largo,
  aoEscrever,
  aoMandar,
  children,
}: {
  /** O que o campo vazio diz ("Escreva para o Suporte"), e o nome dele para o leitor de tela. */
  rotulo: string;
  /** O que ficou no campo da última vez. */
  inicial: () => string;
  /** O espaço embaixo do campo até a borda da tela. */
  pe: number;
  largo?: boolean;
  /** A cada letra (o rascunho e o "digitando…"). */
  aoEscrever: (texto: string) => void;
  /** Falso: ainda não dá para mandar, e tudo continua no campo. */
  aoMandar: (envio: Envio) => boolean;
  /** O que vai entre a borda e o campo: "Vai junto, para a equipe entender". */
  children?: ReactNode;
}) {
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  const alturaDaTela = useWindowDimensions().height;
  const [texto, setTexto] = useState(inicial);
  const { aberto, setAberto, medir } = useCampoAberto(UMA_LINHA);
  const [imagem, setImagem] = useState<ImagemPronta | null>(null);
  const [preparando, setPreparando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  useSoltarOCampo(campo);

  const limpo = texto.trim();
  const faltam = LIMITE_DO_TEXTO - limpo.length;
  const pode = (!!limpo || !!imagem) && faltam >= 0 && !preparando;
  const maxima = Math.max(UMA_LINHA * 2, Math.min(UMA_LINHA + 22 * (LINHAS - 1), alturaDaTela * 0.3));

  function mudou(novo: string) {
    setTexto(novo);
    if (!novo) setAberto(false);
    aoEscrever(novo);
  }

  async function escolher() {
    setFalha(null);
    try {
      const pronta = await escolherImagem(() => setPreparando(true));
      if (pronta) setImagem(pronta);
    } catch (e) {
      setFalha((e as Error).message);
    } finally {
      setPreparando(false);
    }
  }

  function mandar() {
    if (!pode) return;
    tocar();
    if (!aoMandar({ texto: limpo, imagem })) {
      setFalha('Ainda estamos abrindo a sua conta. Espere um instante e envie de novo.');
      return;
    }
    aoEscrever('');
    setTexto('');
    setAberto(false);
    setImagem(null);
    setFalha(null);
    if (naWeb) campo.current?.focus();
  }

  const botaoDaImagem = preparando ? (
    <ActivityIndicator color={cor.texto2} accessibilityLabel="Preparando a imagem" style={estilos.preparando} />
  ) : (
    <BotaoDeIcone icone="imagem" rotulo="Mandar uma imagem" aoTocar={() => void escolher()} tamanho={25} />
  );
  const botaoMandar = (
    <BotaoDeIcone
      icone="enviar"
      rotulo="Enviar"
      aoTocar={mandar}
      desligado={!pode}
      corDoIcone={pode ? cor.destaque : cor.texto3}
      cheio={pode}
      tamanho={26}
    />
  );

  return (
    <View style={[estilos.compositor, largo && estilos.largo, { paddingBottom: pe }]}>
      {children}
      {falha ? (
        <Text style={estilos.falha} role="alert">
          {falha}
        </Text>
      ) : null}
      {imagem ? (
        <View style={estilos.previa}>
          <Image source={{ uri: imagem.uri }} style={estilos.miniatura} contentFit="cover" accessible={false} />
          <View style={{ flex: 1 }} accessible accessibilityLiveRegion="polite">
            <Text style={estilos.tituloDaPrevia}>Imagem pronta para enviar</Text>
            <Text style={estilos.textoDaPrevia}>Confira se ela mostra senhas, cartão ou dados de outras pessoas.</Text>
          </View>
          <BotaoDeIcone icone="fechar" rotulo="Tirar a imagem" aoTocar={() => setImagem(null)} tamanho={18} />
        </View>
      ) : null}
      <View style={aberto ? null : estilos.linha}>
        {aberto ? null : botaoDaImagem}
        <View style={[estilos.campo, aberto ? { marginHorizontal: 6 } : { flex: 1 }]}>
          <TextInput
            ref={campo}
            value={texto}
            onChangeText={mudou}
            placeholder={rotulo}
            placeholderTextColor={cor.texto3}
            accessibilityLabel={rotulo}
            selectionColor={cor.destaque}
            multiline
            autoCapitalize="sentences"
            textAlignVertical="center"
            onLayout={(e) => medir(e.nativeEvent.layout.height, !!texto)}
            onKeyPress={
              naWeb
                ? (e) => {
                    const tecla = e.nativeEvent as unknown as KeyboardEvent;
                    if (tecla.key !== 'Enter' || tecla.shiftKey || tecla.isComposing) return;
                    e.preventDefault();
                    mandar();
                  }
                : undefined
            }
            style={[estilos.texto, { maxHeight: maxima }, naWeb && estilos.textoNaWeb]}
          />
        </View>
        {aberto ? null : botaoMandar}
      </View>
      {aberto ? (
        <View style={estilos.botoes}>
          {botaoDaImagem}
          <Text style={[estilos.contador, faltam < 0 && { color: cor.erro }]} accessibilityLiveRegion="polite">
            {contar(faltam)}
          </Text>
          {botaoMandar}
        </View>
      ) : null}
    </View>
  );
}

function contar(faltam: number): string {
  if (faltam > FALTANDO) return '';
  if (faltam < 0) return `${numero(-faltam)} ${faltam === -1 ? 'letra' : 'letras'} a mais do que cabe numa mensagem`;
  return faltam === 1 ? 'Falta 1 letra' : `Faltam ${numero(faltam)} letras`;
}

const estilos = StyleSheet.create({
  compositor: {
    paddingTop: esp.xs,
    paddingHorizontal: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(237, 242, 239, 0.14)',
    backgroundColor: cor.camada,
  },
  largo: { paddingTop: 10, paddingHorizontal: 20 },
  falha: {
    paddingHorizontal: 12,
    paddingBottom: esp.xs,
    fontFamily: fonte.textoMedio,
    fontSize: 14,
    lineHeight: 19,
    color: cor.erro,
  },
  previa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    marginBottom: esp.xs,
    padding: 6,
    borderRadius: 14,
    backgroundColor: cor.camada2,
  },
  miniatura: { width: 52, height: 52, borderRadius: 10, backgroundColor: cor.camada3 },
  tituloDaPrevia: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: cor.texto },
  textoDaPrevia: { fontFamily: fonte.texto, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  linha: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  campo: { minHeight: UMA_LINHA, borderRadius: UMA_LINHA / 2, overflow: 'hidden', backgroundColor: cor.camada2 },
  texto: {
    minHeight: UMA_LINHA,
    paddingTop: 13,
    paddingBottom: 13,
    paddingHorizontal: 18,
    fontFamily: fonte.texto,
    fontSize: 16,
    lineHeight: 22,
    color: cor.texto,
  },
  // No navegador, o campo cresce com o texto (no aparelho isso já vem do sistema).
  textoNaWeb: { fieldSizing: 'content', outlineStyle: 'none', width: '100%' } as unknown as TextStyle,
  preparando: { width: UMA_LINHA, height: UMA_LINHA },
  botoes: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  contador: { flex: 1, textAlign: 'right', fontFamily: fonte.textoMedio, fontSize: 13, color: cor.texto3 },
});
