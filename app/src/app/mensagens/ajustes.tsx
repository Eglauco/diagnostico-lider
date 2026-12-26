import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { mudarAjustes, useAjustesDasMensagens, type MudancaNosAjustes } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { Falha, tocar, Toque } from '@/ui/base';
import { Chave, Interruptor } from '@/ui/chave';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { useColuna } from '@/ui/medidas';
import { useAgora } from '@/ui/mensagens/agora';
import { AvisosDoEstado } from '@/ui/mensagens/avisos-do-estado';
import { BarraDasMensagens } from '@/ui/mensagens/barra';
import { AceiteDasRegras } from '@/ui/mensagens/regras';
import { tom } from '@/ui/mensagens/tons';
import { cor, esp, fonte } from '@/ui/tema';

const LEVA_A: { nome: string; icone: NomeDoIcone; destino: Href }[] = [
  { nome: 'Avisos no celular', icone: 'sino', destino: '/avisos-no-celular' },
  { nome: 'Pessoas bloqueadas', icone: 'bloquear', destino: '/pessoas-bloqueadas' },
  { nome: 'Como cuidamos das suas mensagens', icone: 'trancado', destino: '/mensagens/cuidados' },
];

/** Liga e desliga as mensagens (mandar e receber juntos) e escolhe o que os outros e o celular mostram. */
export default function AjustesDasMensagens() {
  const consultas = useQueryClient();
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const agora = useAgora();
  const { data: a, isError, error, refetch } = useAjustesDasMensagens();
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function mudar(mudanca: MudancaNosAjustes) {
    tocar();
    setErro(null);
    setSalvando(true);
    try {
      await mudarAjustes(consultas, mudanca);
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para guardar agora. Confira a internet e tente de novo.'));
    } finally {
      setSalvando(false);
    }
  }

  const ligadas = a?.ligadas === true;
  return (
    <View style={estilos.tela}>
      <BarraDasMensagens titulo="Ajustes das mensagens" />
      {!a ? (
        isError ? (
          <Falha mensagem={falhaDe(error, 'Não deu para abrir os ajustes agora.')} aoTentar={() => void refetch()} />
        ) : (
          <ActivityIndicator color={cor.destaque} style={{ marginTop: esp.xl }} />
        )
      ) : (
        <ScrollView contentContainerStyle={[estilos.dentro, coluna, { paddingBottom: margens.bottom + esp.xl }]}>
          <AvisosDoEstado ajustes={a} agora={agora} semLigar />
          <Toque
            accessibilityRole="switch"
            accessibilityLabel="Mensagens"
            accessibilityHint={ligadas ? 'Desliga mandar e receber' : 'Liga mandar e receber'}
            accessibilityState={{ checked: ligadas, busy: salvando, disabled: salvando }}
            aria-checked={ligadas}
            disabled={salvando}
            onPress={() => void mudar(ligadas ? { ligadas: false } : { ligadas: true, aceitoAsRegras: true })}
            style={estilos.principal}
          >
            <LinearGradient
              colors={ligadas ? [tom.degrade, cor.camada] : [cor.camada, cor.camada]}
              locations={[0, 0.8]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0.7 }}
              style={estilos.fundoDoPrincipal}
            >
              <Icone nome="conversa" tamanho={26} cor={ligadas ? cor.destaque : cor.texto3} cheio={ligadas} />
              <View style={{ flex: 1 }}>
                <Text style={estilos.nome}>{ligadas ? 'Mensagens ligadas' : 'Mensagens desligadas'}</Text>
                <Text style={estilos.explica}>
                  {ligadas
                    ? 'Você manda e recebe. Quem ainda não conversa com você manda um pedido, e você decide.'
                    : 'Você não manda nem recebe. O que já foi conversado continua guardado.'}
                </Text>
              </View>
              <Interruptor ligado={ligadas} />
            </LinearGradient>
          </Toque>
          {erro ? (
            <Text style={estilos.erro} role="alert">
              {erro}
            </Text>
          ) : ligadas ? (
            <Text style={estilos.legenda}>
              Desligadas, ninguém manda mensagem para você e você também não manda. O que já foi conversado fica
              guardado.
            </Text>
          ) : !a.aceitouRegras ? (
            <AceiteDasRegras ao="ligar" style={{ marginHorizontal: 24 }} />
          ) : (
            <View style={{ height: 14 }} />
          )}

          <View style={estilos.cartao}>
            <Chave
              nome="Mostrar quando eu li"
              descricao="Só aparece quando os dois ligam. Desligado, você também não vê se os outros leram."
              ligada={a.mostrarLeitura}
              ocupada={salvando}
              aoTrocar={(mostrarLeitura) => void mudar({ mostrarLeitura })}
            />
            <View style={estilos.divisa} />
            <Chave
              nome="Mostrar o texto no aviso"
              descricao="Desligado, o celular mostra só quem escreveu."
              ligada={a.textoNoAviso}
              ocupada={salvando}
              aoTrocar={(textoNoAviso) => void mudar({ textoNoAviso })}
            />
            <View style={estilos.divisa} />
            <Chave
              nome="Avisar por e-mail"
              descricao="No máximo um por dia, só com os nomes, quando uma mensagem passa horas sem ser aberta."
              ligada={a.porEmail}
              ocupada={salvando}
              aoTrocar={(porEmail) => void mudar({ porEmail })}
            />
          </View>

          <View style={estilos.cartao}>
            {LEVA_A.map((l, i) => (
              <View key={l.nome}>
                {i ? <View style={estilos.divisa} /> : null}
                <Toque accessibilityRole="button" onPress={() => router.push(l.destino)} style={estilos.leva}>
                  <Icone nome={l.icone} tamanho={22} cor={cor.texto2} />
                  <Text style={estilos.nomeDoLeva}>{l.nome}</Text>
                  <Icone nome="direita" tamanho={18} cor={cor.texto3} />
                </Toque>
              </View>
            ))}
          </View>

          <View style={estilos.nota}>
            <Icone nome="trancado" tamanho={18} cor={cor.texto3} style={{ marginTop: 1 }} />
            <Text style={estilos.textoDaNota}>
              As mensagens são só de vocês dois. A equipe da plataforma só lê o que alguém denunciar, e nenhuma empresa
              lê nada.
            </Text>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  dentro: { paddingTop: esp.xxs },
  principal: { marginHorizontal: 12, borderRadius: 14, overflow: 'hidden' },
  fundoDoPrincipal: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 96, padding: 16 },
  nome: { fontFamily: fonte.titulo, fontSize: 18, lineHeight: 24, letterSpacing: -0.2, color: cor.texto },
  explica: { marginTop: 2, fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  legenda: {
    marginTop: 12,
    marginBottom: 20,
    marginHorizontal: 24,
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    color: cor.texto3,
  },
  erro: {
    marginTop: 12,
    marginBottom: 20,
    marginHorizontal: 24,
    fontFamily: fonte.textoMedio,
    fontSize: 14,
    lineHeight: 20,
    color: cor.erro,
  },
  cartao: {
    marginHorizontal: 12,
    marginBottom: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: cor.camada,
  },
  divisa: { height: 1, backgroundColor: cor.linha },
  leva: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 },
  nomeDoLeva: { flex: 1, fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 21, color: cor.texto },
  nota: { flexDirection: 'row', gap: 10, marginTop: 8, marginHorizontal: 24 },
  textoDaNota: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
});
