import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useEstado, type Avaliacao } from '@/dominio/estado';

import { AcaoVertical, tocar, Toque } from './base';
import { POSICOES } from './folha';
import { Icone, type NomeDoIcone } from './icones';
import { cor, esp, fonte, raio } from './tema';

const OPCOES: { valor: Avaliacao; rotulo: string; icone: NomeDoIcone; girar?: boolean }[] = [
  { valor: 'nao', rotulo: 'Não é para mim', icone: 'curtir', girar: true },
  { valor: 'gostei', rotulo: 'Gostei', icone: 'curtir' },
  { valor: 'amei', rotulo: 'Amei!', icone: 'coracao' },
];

/**
 * O "Avaliar" da página do conteúdo: as três escolhas (não é para mim, gostei, amei), como nos apps de vídeo. A
 * avaliação fica na conta (a mesma do site) e tocar de novo na escolhida tira a avaliação.
 */
export function Avaliar({ tituloId }: { tituloId: string }) {
  const [aberta, setAberta] = useState(false);
  const atual = useEstado((e) => e.dados.avaliacoes[tituloId]);
  const avaliar = useEstado((e) => e.avaliar);
  const margens = useSafeAreaInsets();
  const escolhida = OPCOES.find((o) => o.valor === atual);
  return (
    <>
      <AcaoVertical
        icone={escolhida?.icone ?? 'curtir'}
        rotulo={escolhida ? escolhida.rotulo : 'Avaliar'}
        ativo={!!escolhida}
        aoTocar={() => setAberta(true)}
      />
      <Modal
        visible={aberta}
        transparent
        animationType="fade"
        onRequestClose={() => setAberta(false)}
        statusBarTranslucent
        supportedOrientations={POSICOES}
      >
        <Pressable
          style={[estilos.fundo, { paddingBottom: margens.bottom + esp.xl }]}
          onPress={() => setAberta(false)}
          accessibilityLabel="Fechar a avaliação"
        >
          <View style={estilos.folha}>
            <Text style={estilos.titulo}>O que você achou?</Text>
            <View style={estilos.opcoes}>
              {OPCOES.map((o) => {
                const ativa = o.valor === atual;
                return (
                  <Toque
                    key={o.valor}
                    accessibilityRole="button"
                    accessibilityState={{ selected: ativa }}
                    accessibilityLabel={o.rotulo}
                    onPress={() => {
                      tocar(true);
                      avaliar(tituloId, o.valor);
                      setAberta(false);
                    }}
                    style={estilos.opcao}
                  >
                    <View style={[estilos.circulo, ativa && estilos.circuloAtivo]}>
                      <Icone
                        nome={o.icone}
                        tamanho={28}
                        cor={ativa ? cor.sobreDestaque : cor.texto}
                        cheio={ativa}
                        style={o.girar ? { transform: [{ rotate: '180deg' }] } : undefined}
                      />
                    </View>
                    <Text style={estilos.rotulo}>{o.rotulo}</Text>
                  </Toque>
                );
              })}
            </View>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const estilos = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: 'rgba(5, 14, 11, 0.8)', justifyContent: 'flex-end', paddingHorizontal: esp.md },
  folha: {
    backgroundColor: cor.camada2,
    borderRadius: raio.folha,
    padding: esp.lg,
    gap: esp.lg,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
  },
  titulo: { fontFamily: fonte.titulo, fontSize: 19, color: cor.texto, textAlign: 'center' },
  opcoes: { flexDirection: 'row', justifyContent: 'space-around' },
  opcao: { alignItems: 'center', gap: esp.xs, minWidth: 88, minHeight: 88 },
  circulo: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: cor.linhaForte,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circuloAtivo: { backgroundColor: cor.destaque, borderColor: cor.destaque },
  rotulo: { fontFamily: fonte.textoMedio, fontSize: 13, color: cor.texto2, textAlign: 'center' },
});
