import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAjustesDasMensagens, useParaQuem } from '@/api/mensagens';
import { ninguemAgora, podeComecar } from '@/dominio/mensagens';
import { Icone } from '@/ui/icones';
import { useColuna } from '@/ui/medidas';
import { useAgora } from '@/ui/mensagens/agora';
import { AvisosDoEstado } from '@/ui/mensagens/avisos-do-estado';
import { BarraDasMensagens } from '@/ui/mensagens/barra';
import { CampoDeBusca } from '@/ui/mensagens/campo-de-busca';
import { ComQuemFalar } from '@/ui/mensagens/com-quem-falar';
import { nomeParaProcurar } from '@/ui/mensagens/passar';
import { usePausa } from '@/ui/mensagens/pausa';
import { PrimeiraVez } from '@/ui/mensagens/primeira-vez';
import { cor, esp, fonte } from '@/ui/tema';

/** Com quem falar: pelo assunto em que a pessoa quer ajuda, por quem já respondeu no mural ou pelo nome. */
export default function NovaMensagem() {
  const { tema } = useLocalSearchParams<{ tema?: string }>();
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const agora = useAgora();
  const { data: ajustes } = useAjustesDasMensagens();
  // O nome que a pessoa já tinha procurado nas conversas dela.
  const [texto, setTexto] = useState(() => nomeParaProcurar.ver() ?? '');
  useEffect(() => nomeParaProcurar.limpar(), []);
  const digitado = texto.trim();
  const parado = usePausa(digitado);
  // Apagou a busca: os assuntos voltam na hora.
  const busca = digitado.length < 2 ? '' : parado;
  // Desligadas ou pausadas, procurar alguém não serve para nada: fica só o aviso, com o que fazer.
  const comeca = !ajustes || podeComecar(ajustes, agora);
  const { data: paraQuem } = useParaQuem(null, '', comeca && ajustes?.ligadas !== null);
  if (ajustes?.ligadas === null) return <PrimeiraVez />;
  const procura = comeca && !ninguemAgora(paraQuem);
  const soConhecidos = paraQuem?.impedimento === 'so-conhecidos';
  return (
    <View style={estilos.tela}>
      <BarraDasMensagens titulo="Nova mensagem" />
      {procura ? (
        <View style={coluna}>
          <CampoDeBusca
            texto={texto}
            dica={soConhecidos ? 'Buscar por nome' : 'Buscar por nome ou tema'}
            aoMudar={setTexto}
            style={estilos.busca}
          />
        </View>
      ) : null}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[coluna, { paddingTop: 4, paddingBottom: margens.bottom + esp.xl }]}
      >
        {ajustes ? <AvisosDoEstado ajustes={ajustes} agora={agora} /> : null}
        {comeca ? <ComQuemFalar key={tema} busca={busca} temaInicial={tema} naPagina /> : null}
        {procura && !busca ? (
          <View style={estilos.nota}>
            <Icone nome="trancado" tamanho={16} cor={cor.texto3} style={{ marginTop: 1 }} />
            <Text style={estilos.textoDaNota}>
              A conversa é só de vocês dois. Você pode desligar as mensagens quando quiser, em Ajustes.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  busca: { marginHorizontal: 12, marginBottom: 12 },
  nota: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 20 },
  textoDaNota: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 19, color: cor.texto3 },
});
