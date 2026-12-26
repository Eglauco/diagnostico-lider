import { useEffect, useImperativeHandle, useRef, useState, type ComponentRef, type Ref } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type TextStyle,
} from 'react-native';

import { primeiroNomeDe } from '@/dominio/comunidade';
import { numero } from '@/dominio/formatos';
import { LIMITE_DA_MENSAGEM, LIMITE_DO_PEDIDO, resumoDe, textoDe, type MensagemNaTela } from '@/dominio/mensagens';
import { BotaoDeIcone, tocar } from '@/ui/base';
import { useCampoAberto } from '@/ui/campo-aberto';
import { Icone } from '@/ui/icones';
import { cor, esp, fonte } from '@/ui/tema';

import { tom } from './tons';

const naWeb = Platform.OS === 'web';
const noAndroid = Platform.OS === 'android';
/** Recém-montado, o campo recebe o cursor, mas o Android não abre o teclado: o foco espera ele assentar na tela. */
const ASSENTAR = 250;
/** A faixa (a resposta, a edição) entra antes de o teclado subir: juntos, a conversa só abriria o espaço de um dos dois. */
const FAIXA_ENTRA = 110;
/** Uma linha: 13 em cima, 22 de texto e 13 embaixo. */
const UMA_LINHA = 48;
const LINHAS = 6;
/** O contador só aparece perto do fim. */
const FALTANDO = 200;

/** A altura do campo com uma linha, sem o espaço de baixo da tela (a borda, a folga e o campo). */
export const ALTURA_DO_COMPOSITOR = 1 + esp.xs + UMA_LINHA;

export interface ControleDoCompositor {
  /** Põe um começo no campo vazio ("Perguntar como foi"). Falso: já havia um texto da pessoa, e ele ficou. */
  escrever: (texto: string) => boolean;
  responder: (m: MensagemNaTela) => void;
  /** Com texto, a mudança que não pôde ser salva volta ao campo. */
  editar: (m: MensagemNaTela, texto?: string) => void;
}

/**
 * O campo de escrever. Com uma linha, os botões ficam dos lados; quando o texto passa disso, ele ocupa a largura toda e os
 * botões descem, até a mensagem sair. O texto mora aqui: escrever não redesenha a conversa.
 */
export function Compositor({
  ref,
  nome,
  inicial,
  assunto,
  pedido,
  pe,
  largo,
  aoEscrever,
  aoMandar,
  aoEditar,
  aoPararDeEditar,
  aoAbrirMais,
}: {
  ref: Ref<ControleDoCompositor>;
  nome: string;
  /** O que ficou no campo da última vez. */
  inicial: () => string;
  /** Sobre o que a pessoa quer falar ("conversas difíceis"): o convite do campo vazio. */
  assunto?: string | null;
  /** A pessoa ainda não aceitou conversar: só texto, até 300 caracteres. */
  pedido?: boolean;
  /** O espaço embaixo do campo até a borda da tela. */
  pe: number;
  /** Ao lado da lista, no tablet deitado: mais folga em volta. */
  largo?: boolean;
  /** A cada letra (o rascunho e o "digitando…"); não chama enquanto a pessoa edita uma mensagem. */
  aoEscrever: (texto: string) => void;
  /** Com uma promessa (o pedido), o texto só sai do campo quando ela dá certo. */
  aoMandar: (texto: string, respondendo: MensagemNaTela | null) => void | Promise<void>;
  aoEditar: (m: MensagemNaTela, texto: string) => void;
  /** Salvou ou desistiu da mudança. */
  aoPararDeEditar?: () => void;
  aoAbrirMais: () => void;
}) {
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  const alturaDaTela = useWindowDimensions().height;
  const [texto, setTexto] = useState(inicial);
  const { aberto, setAberto, medir } = useCampoAberto(UMA_LINHA);
  const [enviando, setEnviando] = useState(false);
  const [respondendo, setRespondendo] = useState<MensagemNaTela | null>(null);
  /** A mensagem que está sendo editada e o que estava no campo antes. */
  const [editando, setEditando] = useState<{ m: MensagemNaTela; antes: string } | null>(null);

  const assentado = useRef(!noAndroid);
  const querFoco = useRef(false);
  const foco = useRef<ReturnType<typeof setTimeout>>(undefined);
  function porOCursor() {
    if (assentado.current) campo.current?.focus();
    else querFoco.current = true;
  }
  function focar() {
    clearTimeout(foco.current);
    if (naWeb) porOCursor();
    else foco.current = setTimeout(porOCursor, FAIXA_ENTRA);
  }
  useEffect(() => () => clearTimeout(foco.current), []);
  useEffect(() => {
    if (!noAndroid) return;
    const relogio = setTimeout(() => {
      assentado.current = true;
      if (querFoco.current) campo.current?.focus();
    }, ASSENTAR);
    // O "voltar" fecha o teclado e deixa o cursor no campo, que assim não o abriria de novo ao responder.
    const fechou = Keyboard.addListener('keyboardDidHide', () => campo.current?.blur());
    return () => {
      clearTimeout(relogio);
      fechou.remove();
    };
  }, []);

  const limpo = texto.trim();
  const podeMandar = !!limpo && !enviando && !(editando && limpo === editando.m.texto);
  const maxima = Math.max(UMA_LINHA * 2, Math.min(UMA_LINHA + 22 * (LINHAS - 1), alturaDaTela * 0.3));

  useImperativeHandle(ref, () => ({
    escrever: (novo) => {
      if (!limpo) {
        setTexto(novo);
        aoEscrever(novo);
      }
      focar();
      return !limpo;
    },
    responder: (m) => {
      if (editando) {
        setTexto(editando.antes);
        setEditando(null);
      }
      setRespondendo(m);
      focar();
    },
    editar: (m, novo) => {
      setRespondendo(null);
      setEditando({ m, antes: editando ? editando.antes : texto });
      setTexto(novo ?? m.texto ?? '');
      focar();
    },
  }));

  function mudou(novo: string) {
    setTexto(novo);
    if (!novo) setAberto(false);
    if (!editando) aoEscrever(novo);
  }

  function cancelar() {
    if (editando) {
      setTexto(editando.antes);
      if (!editando.antes) setAberto(false);
    }
    setEditando(null);
    setRespondendo(null);
    if (editando) aoPararDeEditar?.();
  }

  function esvaziar() {
    setTexto('');
    setAberto(false);
    setRespondendo(null);
  }

  function mandar() {
    if (!podeMandar) return;
    tocar();
    if (editando) {
      aoEditar(editando.m, limpo);
      setTexto(editando.antes);
      if (!editando.antes) setAberto(false);
      setEditando(null);
      aoPararDeEditar?.();
    } else {
      const ida = aoMandar(limpo, respondendo);
      if (ida) {
        setEnviando(true);
        ida.then(esvaziar, () => undefined).finally(() => setEnviando(false));
      } else esvaziar();
    }
    // Com o mouse, o cursor volta ao campo. No aparelho ele não sai dali, e quem fechou o teclado continua com ele fechado.
    if (naWeb) focar();
  }

  const botaoMais =
    editando || pedido ? null : (
      <BotaoDeIcone
        icone="mais"
        rotulo="Mandar uma aula, um combinado ou uma pergunta para os dois"
        aoTocar={aoAbrirMais}
        tamanho={26}
      />
    );
  const botaoMandar = enviando ? (
    <ActivityIndicator color={cor.destaque} accessibilityLabel="Enviando" style={estilos.enviando} />
  ) : (
    <BotaoDeIcone
      icone={editando ? 'check' : 'enviar'}
      rotulo={editando ? 'Salvar a mudança' : 'Enviar'}
      aoTocar={mandar}
      desligado={!podeMandar}
      corDoIcone={podeMandar ? cor.destaque : cor.texto3}
      cheio={podeMandar && !editando}
      tamanho={26}
    />
  );
  const limite = pedido ? LIMITE_DO_PEDIDO : LIMITE_DA_MENSAGEM;
  const faltam = limite - texto.length;
  const primeiro = primeiroNomeDe(nome);
  const editar = pedido ? 'Editar o pedido' : 'Editar a mensagem';

  return (
    <View style={[estilos.compositor, largo && estilos.largo, { paddingBottom: pe }]}>
      {respondendo || editando ? (
        <View style={estilos.faixa}>
          <Icone nome={editando ? 'editar' : 'responder'} tamanho={20} cor={tom.claro} />
          <View style={{ flex: 1 }} accessible accessibilityLiveRegion="polite">
            <Text style={estilos.tituloDaFaixa} numberOfLines={1}>
              {editando ? editar : `Responder a ${respondendo!.minha ? 'você' : primeiro}`}
            </Text>
            <Text style={estilos.textoDaFaixa} numberOfLines={1}>
              {editando ? textoDe(editando.m) : resumoDe(respondendo!)}
            </Text>
          </View>
          <BotaoDeIcone
            icone="fechar"
            rotulo={editando ? 'Desistir de editar' : 'Não responder a esta mensagem'}
            aoTocar={cancelar}
            tamanho={18}
          />
        </View>
      ) : null}
      {pedido ? (
        <Text style={estilos.nota}>{primeiro} decide se aceita. Links e telefone, só depois disso.</Text>
      ) : null}
      <View style={aberto ? null : estilos.linha}>
        {aberto ? null : botaoMais}
        <View style={[estilos.campo, aberto ? { marginHorizontal: 6 } : { flex: 1 }]}>
          <TextInput
            ref={campo}
            value={texto}
            onChangeText={mudou}
            placeholder={assunto ? `Sobre ${assunto}…` : pedido ? 'Escrever um novo pedido' : 'Mensagem'}
            placeholderTextColor={cor.texto3}
            accessibilityLabel={
              editando
                ? editar
                : `${pedido ? 'Novo pedido de conversa' : 'Mensagem'} para ${primeiro}${assunto ? `, sobre ${assunto}` : ''}`
            }
            selectionColor={cor.destaque}
            multiline
            maxLength={limite}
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
          {botaoMais}
          <Text style={estilos.contador} accessibilityLiveRegion="polite">
            {faltam <= FALTANDO ? `${numero(texto.length)} de ${numero(limite)}` : ''}
          </Text>
          {botaoMandar}
        </View>
      ) : null}
    </View>
  );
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
  faixa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    marginBottom: esp.xs,
    paddingLeft: 12,
    borderRadius: 12,
    backgroundColor: cor.camada2,
  },
  tituloDaFaixa: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: tom.claro },
  textoDaFaixa: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  nota: {
    paddingHorizontal: 12,
    paddingBottom: esp.xs,
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    color: cor.texto3,
  },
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
  enviando: { width: UMA_LINHA, height: UMA_LINHA },
  botoes: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  contador: { flex: 1, textAlign: 'right', fontFamily: fonte.textoMedio, fontSize: 13, color: cor.texto3 },
});
