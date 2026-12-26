import { StyleSheet, Text, View } from 'react-native';

import { aPartirDe, nomeDoTrecho, type Trecho } from '@/dominio/mensagens';
import { BotaoDeIcone, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { cor, fonte, raio } from '@/ui/tema';

import { FotoDoTrecho } from './cartoes';
import { useDeOndeE } from './de-onde';
import { tom } from './tons';

/** A aula escolhida, em miniatura: a foto, o nome e de onde começa. Com aoTocar, abre a escolha (ou a aula). */
export function AulaEscolhida({
  trecho,
  rotulo,
  aoTocar,
  aoTirar,
}: {
  trecho: Trecho;
  /** O que o toque faz, para o leitor de tela. */
  rotulo?: string;
  aoTocar?: () => void;
  aoTirar?: () => void;
}) {
  const ponto = aPartirDe(trecho.segundos);
  const daAula = useDeOndeE(trecho);
  const deOnde = ponto ?? daAula;
  return (
    <View style={estilos.cartao}>
      <Toque
        accessibilityRole={aoTocar ? 'button' : undefined}
        accessibilityLabel={[nomeDoTrecho(trecho), deOnde].filter(Boolean).join(', ')}
        accessibilityHint={rotulo}
        disabled={!aoTocar}
        onPress={aoTocar}
        style={estilos.toque}
      >
        <View style={estilos.foto}>
          <FotoDoTrecho trecho={trecho} largura={84} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={estilos.nome} numberOfLines={2}>
            {nomeDoTrecho(trecho)}
          </Text>
          {deOnde ? (
            <Text style={[estilos.deOnde, !!ponto && { color: tom.claro }]} numberOfLines={1}>
              {deOnde}
            </Text>
          ) : null}
        </View>
        {aoTocar && !aoTirar ? <Icone nome="direita" tamanho={18} cor={cor.texto3} /> : null}
      </Toque>
      {aoTirar ? (
        <BotaoDeIcone icone="fechar" rotulo="Tirar a aula" tamanho={16} corDoIcone={cor.texto3} aoTocar={aoTirar} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, backgroundColor: cor.camada },
  toque: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, padding: 10 },
  foto: { width: 84, height: 48, borderRadius: raio.cartaz, overflow: 'hidden', backgroundColor: cor.camada3 },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  deOnde: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
});
