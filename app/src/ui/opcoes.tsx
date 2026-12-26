import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { tocar, Toque } from './base';
import { Icone } from './icones';
import { cor, esp, fonte, raio } from './tema';

export interface Opcao<T extends string> {
  id: T;
  nome: string;
  explica: string;
}

/** Uma escolha com explicação (quem vê o seu nome, quando chegam os e-mails): uma opção por linha, com o marcador. */
export function Opcoes<T extends string>({
  rotulo,
  opcoes,
  escolha,
  salvando,
  aoEscolher,
}: {
  rotulo: string;
  opcoes: readonly Opcao<T>[];
  escolha: T | undefined;
  /** A opção que está indo ao servidor (as outras esperam). */
  salvando?: T | null;
  aoEscolher: (id: T) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={rotulo} style={{ gap: esp.xs }}>
      {opcoes.map((o) => {
        const ativa = o.id === escolha;
        return (
          <Toque
            key={o.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: ativa, busy: salvando === o.id }}
            accessibilityLabel={`${o.nome}. ${o.explica}`}
            disabled={!!salvando}
            onPress={() => {
              tocar();
              aoEscolher(o.id);
            }}
            style={[estilos.opcao, ativa && estilos.ativa]}
          >
            {salvando === o.id ? (
              <ActivityIndicator color={cor.destaque} style={estilos.marcador} />
            ) : (
              <View style={[estilos.marcador, estilos.roda, ativa && estilos.rodaAtiva]}>
                {ativa ? <Icone nome="check" tamanho={14} cor={cor.sobreDestaque} negrito /> : null}
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={estilos.nome}>{o.nome}</Text>
              <Text style={estilos.explica}>{o.explica}</Text>
            </View>
          </Toque>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  opcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 60,
    paddingHorizontal: esp.sm,
    paddingVertical: esp.xs,
    borderRadius: raio.campo,
    borderWidth: 1.5,
    borderColor: cor.linha,
  },
  ativa: { borderColor: cor.destaque, backgroundColor: 'rgba(63, 208, 201, 0.08)' },
  marcador: { width: 24, height: 24 },
  roda: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: cor.linhaForte,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rodaAtiva: { backgroundColor: cor.destaque, borderColor: cor.destaque },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  explica: { fontFamily: fonte.texto, fontSize: 13, lineHeight: 18, color: cor.texto2 },
});
