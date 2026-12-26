import { StyleSheet, Text, View } from 'react-native';

import { FRASE_DA_CAIXA } from '@/dominio/termos';

import { Texto, tocar, Toque } from './base';
import { Icone } from './icones';
import { abrirPrivacidade, abrirTermos } from './paginas-da-marca';
import { ALVO, cor, esp, fonte } from './tema';

/**
 * A caixa do aceite dos Termos, no cadastro e na tela de quem já tem conta. Nasce sempre desmarcada: quem marca é a pessoa. O
 * texto também marca, e o link do meio dele só abre a página. Ele fica fora do botão para o leitor de tela chegar ao link.
 */
export function CaixaDosTermos({
  marcada,
  aoMudar,
  erro,
}: {
  marcada: boolean;
  aoMudar: (marcada: boolean) => void;
  erro?: string | null;
}) {
  function mudar() {
    tocar();
    aoMudar(!marcada);
  }
  return (
    <View style={{ gap: esp.xxs }}>
      <View style={estilos.linha}>
        <Toque
          accessibilityRole="checkbox"
          accessibilityState={{ checked: marcada }}
          aria-checked={marcada}
          accessibilityLabel={FRASE_DA_CAIXA.antes + FRASE_DA_CAIXA.link + FRASE_DA_CAIXA.depois}
          onPress={mudar}
          style={estilos.alvo}
        >
          <View style={[estilos.caixa, !!erro && estilos.comErro, marcada && estilos.cheia]}>
            {marcada ? <Icone nome="check" tamanho={18} cor={cor.sobreDestaque} negrito /> : null}
          </View>
        </Toque>
        <Text style={estilos.frase} onPress={mudar} suppressHighlighting>
          {FRASE_DA_CAIXA.antes}
          <Text style={estilos.link} accessibilityRole="link" onPress={abrirTermos}>
            {FRASE_DA_CAIXA.link}
          </Text>
          {FRASE_DA_CAIXA.depois}
        </Text>
      </View>
      {erro ? (
        <Text style={estilos.erro} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {erro}
        </Text>
      ) : null}
    </View>
  );
}

/** Embaixo da caixa: um aviso, não um aceite. A linha toda abre a política. */
export function AvisoDaPrivacidade() {
  return (
    <Toque accessibilityRole="link" onPress={abrirPrivacidade} style={estilos.aviso}>
      <Texto variante="legenda" style={{ color: cor.texto2 }}>
        Veja na <Text style={estilos.sublinhado}>Política de privacidade</Text> o que fazemos com os seus dados.
      </Texto>
    </Toque>
  );
}

/** "Termos de uso" e "Privacidade", lado a lado, no pé de uma tela. Dentro de uma folha, aoAbrir a fecha antes. */
export function LinksDosTermos({ aoAbrir = (abrir) => abrir() }: { aoAbrir?: (abrir: () => void) => void }) {
  return (
    <View style={estilos.lado}>
      <Toque accessibilityRole="link" onPress={() => aoAbrir(abrirTermos)} style={estilos.umLink}>
        <Text style={estilos.nomeDoLink}>Termos de uso</Text>
      </Toque>
      <Toque accessibilityRole="link" onPress={() => aoAbrir(abrirPrivacidade)} style={estilos.umLink}>
        <Text style={estilos.nomeDoLink}>Privacidade</Text>
      </Toque>
    </View>
  );
}

const estilos = StyleSheet.create({
  // A caixa encosta na margem do formulário, e o alvo de 48 dela passa um pouco para fora.
  linha: { flexDirection: 'row', alignItems: 'flex-start', marginLeft: -11 },
  alvo: { width: ALVO, minHeight: ALVO, alignItems: 'center', justifyContent: 'center' },
  caixa: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: cor.texto2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  comErro: { borderColor: cor.erro },
  cheia: { backgroundColor: cor.destaque, borderColor: cor.destaque },
  frase: { flex: 1, paddingVertical: 12, fontFamily: fonte.texto, fontSize: 15, lineHeight: 24, color: cor.texto },
  link: { fontFamily: fonte.textoForte, color: cor.texto, textDecorationLine: 'underline' },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  aviso: { minHeight: ALVO, justifyContent: 'center' },
  sublinhado: { fontFamily: fonte.textoForte, color: cor.texto, textDecorationLine: 'underline' },
  lado: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: esp.md },
  umLink: { minHeight: ALVO, justifyContent: 'center', paddingHorizontal: esp.xs },
  nomeDoLink: {
    fontFamily: fonte.textoMedio,
    fontSize: 14,
    lineHeight: 20,
    color: cor.texto2,
    textDecorationLine: 'underline',
  },
});
