import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Botao } from './base';
import { POSICOES } from './folha';
import { cor, esp, fonte, raio } from './tema';

/**
 * A pergunta antes do que não dá para desfazer (excluir uma conversa, cancelar um pedido): um cartão no meio da tela,
 * com o que vai acontecer e os dois botões escritos com o verbo de cada um. Igual no celular e no navegador.
 */
export function Dialogo({
  aberto,
  titulo,
  texto,
  sim,
  nao,
  perigo,
  carregando,
  erro,
  aoConfirmar,
  aoFechar,
}: {
  aberto: boolean;
  titulo: string;
  texto: string;
  sim: string;
  nao: string;
  perigo?: boolean;
  carregando?: boolean;
  erro?: string | null;
  aoConfirmar: () => void;
  aoFechar: () => void;
}) {
  return (
    <Modal
      visible={aberto}
      transparent
      animationType="fade"
      onRequestClose={aoFechar}
      statusBarTranslucent
      supportedOrientations={POSICOES}
    >
      <View style={estilos.tela}>
        <Pressable
          style={estilos.veu}
          onPress={carregando ? undefined : aoFechar}
          accessibilityLabel={nao}
          accessibilityRole="button"
        />
        <View style={estilos.cartao} accessibilityViewIsModal role="alertdialog" aria-label={titulo}>
          <Text style={estilos.titulo} accessibilityRole="header">
            {titulo}
          </Text>
          <Text style={estilos.texto}>{texto}</Text>
          {erro ? (
            <Text style={estilos.erro} role="alert">
              {erro}
            </Text>
          ) : null}
          <View style={estilos.botoes}>
            <Botao
              rotulo={sim}
              tipo={perigo ? 'perigo' : 'primario'}
              carregando={carregando}
              aoTocar={aoConfirmar}
              cheio
            />
            <Botao rotulo={nao} tipo="secundario" desligado={carregando} aoTocar={aoFechar} cheio />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: esp.lg },
  veu: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.6)' },
  cartao: {
    width: '100%',
    maxWidth: 420,
    gap: esp.sm,
    padding: esp.lg,
    borderRadius: raio.folha,
    backgroundColor: cor.camada2,
  },
  titulo: { fontFamily: fonte.titulo, fontSize: 20, lineHeight: 25, color: cor.texto },
  texto: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  botoes: { gap: esp.xs, marginTop: esp.xs },
});
