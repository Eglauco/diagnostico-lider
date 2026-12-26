import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColuna } from '@/ui/medidas';
import { BarraDasMensagens } from '@/ui/mensagens/barra';
import { cor, esp, fonte } from '@/ui/tema';

const GUARDAMOS: [string, string][] = [
  ['As conversas', 'Enquanto as duas contas existirem e ninguém apagar.'],
  [
    'Mensagens apagadas',
    'Somem na hora para os dois. Ficam 14 dias numa área restrita, só para o caso de uma denúncia.',
  ],
  [
    'Mensagens de quem exclui a conta',
    'Somem na hora para os dois. Ficam 30 dias na área restrita, só para o caso de uma denúncia.',
  ],
  ['O que foi denunciado', 'Até 6 meses depois da decisão, ou até 3 anos nos casos graves.'],
];

const CONTROLA: [string, string][] = [
  ['Recusar um pedido', ': a pessoa não fica sabendo.'],
  ['Silenciar uma conversa', ': ela continua, sem avisos.'],
  ['Arquivar', ' tira a conversa da lista. Ela volta quando chegar mensagem nova.'],
  [
    'Bloquear',
    ': vocês deixam de se falar e de se ver na comunidade. A equipe da comunidade fica sabendo do bloqueio; a pessoa, não.',
  ],
  ['Denunciar', ': a equipe analisa as mensagens que você marcar.'],
  ['Desligar as mensagens', ': ninguém escreve para você, e o que já foi conversado fica guardado.'],
];

/** Quem lê, o que o sistema faz sozinho, por quanto tempo tudo fica e o que a pessoa controla. Sem prometer o que não há. */
export default function ComoCuidamos() {
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  return (
    <View style={estilos.tela}>
      <BarraDasMensagens titulo="" />
      <ScrollView contentContainerStyle={[estilos.dentro, coluna, { paddingBottom: margens.bottom + esp.xl }]}>
        <Text style={estilos.titulo} accessibilityRole="header">
          Como cuidamos das suas mensagens
        </Text>
        <Parte nome="Quem lê">
          <P>
            Vocês dois. A nossa equipe não lê as suas conversas. Se alguém denunciar, a equipe vê só as mensagens que a
            pessoa escolheu enviar na denúncia, e cada leitura fica registrada.
          </P>
          <P>Nenhuma empresa vê nada, nem a sua. Fora isso, só um juiz pode mandar entregar mensagens.</P>
        </Parte>
        <Parte nome="O que o sistema faz sozinho">
          <P>
            Um filtro automático procura ofensas graves e, nas mensagens de quem você acabou de conhecer, links, pedidos
            de pix e convites para falar em outro lugar. Ele só avisa quem recebe: não pune ninguém e não mostra a
            conversa à equipe.
          </P>
          <P>
            Num pedido de conversa, não passam links, telefones, e-mails nem ofensas: primeiro a pessoa decide se quer
            conversar.
          </P>
        </Parte>
        <Parte nome="Por quanto tempo guardamos">
          {GUARDAMOS.map(([oQue, quanto]) => (
            <View key={oQue} style={{ gap: 2 }}>
              <Text style={estilos.forte}>{oQue}</Text>
              <P>{quanto}</P>
            </View>
          ))}
        </Parte>
        <Parte nome="O que você controla">
          {CONTROLA.map(([oQue, efeito]) => (
            <P key={oQue}>
              <Text style={estilos.forte}>{oQue}</Text>
              {efeito}
            </P>
          ))}
        </Parte>
        <Parte nome="O que não fazemos">
          <P>
            O texto das suas mensagens não entra em relatórios, em anúncios nem em ferramentas de inteligência
            artificial.
          </P>
        </Parte>
      </ScrollView>
    </View>
  );
}

function Parte({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <View style={estilos.parte}>
      <Text style={estilos.nome} accessibilityRole="header">
        {nome}
      </Text>
      {children}
    </View>
  );
}

const P = ({ children }: { children: ReactNode }) => <Text style={estilos.texto}>{children}</Text>;

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  dentro: { gap: 28, paddingHorizontal: 20 },
  titulo: { fontFamily: fonte.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.6, color: cor.texto },
  parte: { gap: 10 },
  nome: { fontFamily: fonte.titulo, fontSize: 19, lineHeight: 24, letterSpacing: -0.2, color: cor.texto },
  texto: { fontFamily: fonte.texto, fontSize: 16, lineHeight: 24, color: cor.texto2 },
  forte: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 24, color: cor.texto },
});
