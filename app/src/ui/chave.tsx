import { StyleSheet, Switch, View } from 'react-native';

import { Texto, Toque } from './base';
import { Icone, type NomeDoIcone } from './icones';
import { cor, esp } from './tema';

/** Uma linha que liga e desliga: a linha inteira é o alvo do toque; a chave só mostra. */
export function Chave({
  nome,
  descricao,
  icone,
  ligada,
  ocupada,
  aoTrocar,
}: {
  nome: string;
  descricao: string;
  icone?: NomeDoIcone;
  ligada: boolean;
  ocupada?: boolean;
  aoTrocar: (ligar: boolean) => void;
}) {
  return (
    <Toque
      accessibilityRole="switch"
      accessibilityLabel={nome}
      accessibilityHint={descricao}
      accessibilityState={{ checked: ligada, busy: !!ocupada, disabled: !!ocupada }}
      aria-checked={ligada}
      disabled={ocupada}
      onPress={() => aoTrocar(!ligada)}
      style={estilos.chave}
    >
      {icone ? <Icone nome={icone} tamanho={24} cor={ligada ? cor.destaque : cor.texto3} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Texto variante="corpoForte">{nome}</Texto>
        <Texto variante="legenda">{descricao}</Texto>
      </View>
      <Interruptor ligado={ligada} />
    </Toque>
  );
}

/** A chave desenhada, sem toque próprio: quem recebe o toque é a linha (ou o cartão) em volta. */
export function Interruptor({ ligado }: { ligado: boolean }) {
  return (
    <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
      <Switch
        value={ligado}
        focusable={false}
        trackColor={{ false: cor.camada3, true: cor.destaque }}
        thumbColor="#fff"
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  chave: { flexDirection: 'row', alignItems: 'center', gap: esp.sm, minHeight: 64, paddingVertical: esp.xs },
});
