import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAjustesDasMensagens, useInicioDasMensagens, useParaQuem } from '@/api/mensagens';
import { conversasDaLista, ninguemAgora, podeComecar, temConversa } from '@/dominio/mensagens';
import { voltar } from '@/ui/cabecalho';
import { Icone } from '@/ui/icones';
import { useColuna } from '@/ui/medidas';
import { useAgora } from '@/ui/mensagens/agora';
import { ComQuemFalar } from '@/ui/mensagens/com-quem-falar';
import { useDuasColunas } from '@/ui/mensagens/larga';
import { ListaDeMensagens } from '@/ui/mensagens/lista';
import { PrimeiraVez } from '@/ui/mensagens/primeira-vez';
import { cor, esp, fonte } from '@/ui/tema';

/** A lista das conversas ou, na primeira vez, o convite para ativar as mensagens. */
export default function Mensagens() {
  const duas = useDuasColunas();
  const { data: ajustes } = useAjustesDasMensagens();
  if (ajustes?.ligadas === null) return <PrimeiraVez />;
  return duas ? <NenhumaAberta /> : <ListaDeMensagens aoVoltar={voltar} />;
}

/** O lado direito do tablet sem nada aberto: com quem começar a próxima conversa. */
function NenhumaAberta() {
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const agora = useAgora();
  const { data: inicio } = useInicioDasMensagens(false);
  const comeca = !!inicio && podeComecar(inicio.ajustes, agora);
  const { data: paraQuem } = useParaQuem(null, '', comeca);
  if (!inicio) return <View style={estilos.tela} />;
  const temConversas = temConversa(conversasDaLista(inicio.conversas));
  // Desligadas ou pausadas, não há com quem começar: o aviso (e o que fazer) está na lista, ao lado. Quando são as novas
  // conversas de todos que estão paradas, a frase vem aqui.
  if (!comeca || ninguemAgora(paraQuem))
    return (
      <View style={[estilos.tela, estilos.parada]}>
        <Icone nome="conversa" tamanho={40} cor={cor.texto3} />
        <Text style={[estilos.texto, estilos.textoDaParada]}>
          {comeca
            ? paraQuem?.frase
            : temConversas
              ? 'Abra uma conversa ao lado para ler.'
              : 'As suas conversas abrem aqui.'}
        </Text>
      </View>
    );
  const soConhecidos = paraQuem?.impedimento === 'so-conhecidos' ? paraQuem.frase : null;
  return (
    <ScrollView
      style={estilos.tela}
      contentContainerStyle={[coluna, { paddingTop: margens.top + 56, paddingBottom: margens.bottom + esp.xl }]}
    >
      <View style={estilos.alto}>
        <Text style={estilos.titulo} accessibilityRole="header">
          {temConversas ? 'Com quem você quer falar hoje?' : 'Alguém daqui já passou pelo que você está passando.'}
        </Text>
        <Text style={estilos.texto}>
          {soConhecidos ??
            (temConversas
              ? 'Abra uma conversa ao lado ou escolha um assunto e escreva para um líder que topa ajudar.'
              : 'Escolha um assunto e escreva para um líder que topa ajudar. A pessoa recebe o seu pedido e decide se quer conversar.')}
        </Text>
      </View>
      <ComQuemFalar limite={6} />
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  parada: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: esp.xl },
  textoDaParada: { maxWidth: 380, textAlign: 'center' },
  alto: { gap: 8, paddingHorizontal: 12, paddingBottom: 28 },
  titulo: { fontFamily: fonte.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: cor.texto },
  texto: { fontFamily: fonte.texto, fontSize: 16, lineHeight: 23, color: cor.texto2 },
});
