import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { type AlvoDaDenuncia, denunciar } from '@/api/comunidade';
import { LIMITE_DA_NOTA_DA_DENUNCIA, type Motivo, MOTIVOS } from '@/dominio/comunidade';

import { Botao, tocar, Toque } from './base';
import { Folha } from './folha';
import { cor, esp, fonte, raio } from './tema';

export interface AlvoParaDenunciar {
  tipo: AlvoDaDenuncia;
  id: string;
}

/** O que acontece quando a denúncia for enviada (o mesmo texto do site). */
function oQueAcontece(tipo: AlvoDaDenuncia, grave: boolean): string {
  if (tipo === 'perfil')
    return grave
      ? 'O perfil fica escondido de todos agora e alguém da plataforma revê em poucas horas.'
      : 'Alguém da plataforma revê este perfil em até 24 horas.';
  const nome = tipo === 'post' ? 'O post' : 'A resposta';
  return grave
    ? `${nome} some para todos agora e alguém da plataforma revê em poucas horas.`
    : `${nome} some para você agora e alguém da plataforma revê em até 24 horas.`;
}

/** O recado que fica no lugar do que você denunciou (o mesmo texto do site). */
export function recadoDaDenuncia(tipo: AlvoDaDenuncia, grave: boolean): string {
  if (tipo === 'perfil')
    return 'Você denunciou este perfil. Alguém da plataforma revê, e ninguém fica sabendo que foi você.';
  const prazo = grave ? 'em poucas horas' : 'em até 24 horas';
  return tipo === 'post'
    ? `Você denunciou este post e ele não aparece mais para você. Alguém da plataforma revê ${prazo}.`
    : `Você denunciou esta resposta e ela não aparece mais para você. Alguém da plataforma revê ${prazo}.`;
}

/**
 * A folha de denunciar um post, uma resposta ou um perfil: o motivo (os graves somem para todos na hora), uma nota
 * opcional e o envio, sempre à vista embaixo. Ninguém fica sabendo quem denunciou.
 */
export function FolhaDeDenuncia({
  alvo,
  aoFechar,
  aoDenunciar,
}: {
  alvo: AlvoParaDenunciar | null;
  aoFechar: () => void;
  aoDenunciar?: (alvo: AlvoParaDenunciar, grave: boolean) => void;
}) {
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const escrevendo = useRef(false);
  const [motivo, setMotivo] = useState<Motivo | null>(null);
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function fechar() {
    if (enviando) return;
    setMotivo(null);
    setNota('');
    setErro(null);
    aoFechar();
  }

  async function enviar() {
    if (!alvo || !motivo) return;
    setEnviando(true);
    setErro(null);
    try {
      await denunciar(alvo.tipo, alvo.id, motivo.id, nota.trim() || null);
      tocar(true);
      const grave = !!motivo.grave;
      setEnviando(false);
      fechar();
      aoDenunciar?.(alvo, grave);
    } catch (e) {
      setEnviando(false);
      setErro((e as Error).message || 'Não deu para enviar agora. Confira a internet e tente de novo.');
    }
  }

  /** O campo é o último da folha: quando o teclado encolhe a folha ou o texto cresce, ele continua à vista. */
  function mostrarOCampo() {
    if (escrevendo.current) rolagem.current?.scrollToEnd({ animated: false });
  }

  const motivos = MOTIVOS.filter((m) => !m.soPerfil || alvo?.tipo === 'perfil');
  return (
    <Folha aberta={!!alvo} titulo="Denunciar" aoFechar={fechar}>
      <ScrollView
        ref={rolagem}
        style={estilos.rolagem}
        contentContainerStyle={estilos.conteudo}
        keyboardShouldPersistTaps="handled"
        onLayout={mostrarOCampo}
        onContentSizeChange={mostrarOCampo}
      >
        <Text style={estilos.pergunta}>O que está errado? Ninguém fica sabendo que foi você.</Text>
        <View accessibilityRole="radiogroup" style={estilos.lista}>
          {motivos.map((m) => {
            const escolhido = motivo?.id === m.id;
            return (
              <View key={m.id} style={[estilos.grupo, escolhido && estilos.grupoEscolhido]}>
                <Toque
                  accessibilityRole="radio"
                  accessibilityState={{ checked: escolhido }}
                  aria-checked={escolhido}
                  onPress={() => {
                    tocar();
                    setMotivo(m);
                    setErro(null);
                  }}
                  style={estilos.motivo}
                >
                  <View style={[estilos.radio, escolhido && estilos.radioLigado]} aria-hidden>
                    {escolhido ? <View style={estilos.miolo} /> : null}
                  </View>
                  <Text style={estilos.rotulo}>{m.rotulo}</Text>
                </Toque>
                {/* Logo abaixo do que foi escolhido: no fim da lista, um telefone de ajuda ficaria fora da tela. */}
                {escolhido && alvo ? (
                  <View style={estilos.depois} accessibilityLiveRegion="polite">
                    <Text style={estilos.textoDoDepois}>{oQueAcontece(alvo.tipo, !!m.grave)}</Text>
                    {m.ajuda ? <Text style={[estilos.textoDoDepois, estilos.ajuda]}>{m.ajuda}</Text> : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
        <View style={{ gap: esp.xxs }}>
          <Text style={estilos.rotuloDoCampo} nativeID="rotulo-nota-da-denuncia">
            Quer contar mais? (opcional)
          </Text>
          <TextInput
            value={nota}
            onChangeText={(t) => setNota(t.slice(0, LIMITE_DA_NOTA_DA_DENUNCIA))}
            multiline
            maxLength={LIMITE_DA_NOTA_DA_DENUNCIA}
            accessibilityLabel="Quer contar mais? (opcional)"
            accessibilityLabelledBy="rotulo-nota-da-denuncia"
            placeholderTextColor={cor.texto3}
            selectionColor={cor.destaque}
            style={estilos.nota}
            textAlignVertical="top"
            onFocus={() => {
              escrevendo.current = true;
            }}
            onBlur={() => {
              escrevendo.current = false;
            }}
          />
          <Text style={estilos.ajudaDoCampo}>
            Só quem revê a denúncia lê. {nota.length} de {LIMITE_DA_NOTA_DA_DENUNCIA}
          </Text>
        </View>
      </ScrollView>
      <View style={estilos.rodape}>
        {erro ? (
          <Text style={estilos.erro} role="alert">
            {erro}
          </Text>
        ) : null}
        <View style={estilos.botoes}>
          <Botao
            rotulo="Enviar a denúncia"
            carregando={enviando}
            desligado={!motivo}
            aoTocar={() => void enviar()}
            style={estilos.botao}
          />
          <Botao rotulo="Cancelar" tipo="secundario" desligado={enviando} aoTocar={fechar} style={estilos.botao} />
        </View>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  rolagem: { flexGrow: 0, flexShrink: 1 },
  conteudo: { gap: esp.sm, paddingHorizontal: esp.xs, paddingBottom: esp.sm },
  pergunta: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2, paddingHorizontal: esp.xs },
  lista: { gap: 2 },
  motivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 52,
    paddingHorizontal: esp.sm,
    borderRadius: raio.campo,
  },
  grupo: { borderRadius: raio.campo },
  grupoEscolhido: { backgroundColor: cor.camada3 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: cor.linhaForte,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioLigado: { borderColor: cor.destaque },
  miolo: { width: 10, height: 10, borderRadius: 5, backgroundColor: cor.destaque },
  rotulo: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 15, lineHeight: 20, color: cor.texto },
  /** Alinhado com o nome do motivo, depois da bolinha. */
  depois: { gap: esp.xxs, paddingLeft: esp.sm + 22 + esp.sm, paddingRight: esp.sm, paddingBottom: esp.sm },
  textoDoDepois: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  ajuda: { fontFamily: fonte.textoForte, color: cor.texto },
  rotuloDoCampo: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.texto2, paddingHorizontal: esp.xxs },
  nota: {
    minHeight: 88,
    padding: esp.sm,
    borderRadius: raio.campo,
    borderWidth: 1,
    borderColor: cor.linhaForte,
    backgroundColor: cor.camada,
    color: cor.texto,
    fontFamily: fonte.texto,
    fontSize: 16,
    lineHeight: 22,
  },
  ajudaDoCampo: { fontFamily: fonte.texto, fontSize: 13, color: cor.texto3, paddingHorizontal: esp.xxs },
  rodape: {
    gap: esp.sm,
    paddingTop: esp.sm,
    paddingHorizontal: esp.xs,
    borderTopWidth: 1,
    borderTopColor: cor.linha,
  },
  /** Lado a lado; num celular estreito ou com a letra grande, um embaixo do outro. */
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.xs },
  botao: { flexGrow: 1 },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
});
