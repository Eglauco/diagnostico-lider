import { ScrollView, StyleSheet, View } from 'react-native';

import { useCatalogo } from '@/api/consultas';
import { PLANOS_NO_APP } from '@/dominio/planos';
import { Falha, Texto, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Grade } from '@/ui/grade';
import { useEspacoDaBarra } from '@/ui/medidas';
import { ConviteDoPlano } from '@/ui/planos/convite-do-plano';
import { cor, esp, MARGEM } from '@/ui/tema';

/** Tudo o que abre para quem não tem o plano, do mais visto para o menos. Depois deles, o convite para o resto. */
export default function Gratuitos() {
  const espacoDaBarra = useEspacoDaBarra();
  const { titulos, top10, isPending, isError, error, refetch } = useCatalogo();
  const abertos = titulos.filter((t) => !t.bloqueado).sort((a, b) => b.popularidade - a.popularidade);
  return (
    <View style={estilos.tela}>
      <Cabecalho titulo={PLANOS_NO_APP ? 'Conteúdos gratuitos' : 'Conteúdos abertos'} />
      {isError && !titulos.length ? (
        <Falha mensagem={error.message} aoTentar={() => void refetch()} />
      ) : isPending ? null : abertos.length ? (
        <ScrollView
          contentContainerStyle={{ paddingBottom: espacoDaBarra, gap: esp.md }}
          showsVerticalScrollIndicator={false}
        >
          <Texto style={estilos.explica}>
            {PLANOS_NO_APP
              ? 'Estes você assiste inteiros, com as avaliações e o certificado.'
              : 'Estes você assiste inteiros, com as avaliações e o certificado. Escolha por onde começar.'}
          </Texto>
          <Grade titulos={abertos} top10={top10} semSinal />
          <ConviteDoPlano style={estilos.convite} />
        </ScrollView>
      ) : (
        <Vazio
          icone="info"
          titulo="Nenhum conteúdo aberto agora"
          texto="Assim que um deles abrir, ele aparece aqui e no Início."
        />
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  explica: { paddingHorizontal: MARGEM },
  convite: { marginTop: esp.xs, marginHorizontal: MARGEM },
});
