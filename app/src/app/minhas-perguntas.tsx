import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { useCatalogo } from '@/api/consultas';
import { deixarRecado, useMinhasPerguntas, useRecado } from '@/api/perguntas';
import { useSessao } from '@/api/sessao';
import type { MinhaPergunta } from '@/api/tipos';
import { nomeEmPartes } from '@/dominio/catalogo';
import { podePerguntar } from '@/dominio/perguntas';
import { Botao, Falha, Texto, Toque, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Icone } from '@/ui/icones';
import { useColuna, useEspacoDaBarra } from '@/ui/medidas';
import { CartaoDaPergunta, Recado } from '@/ui/perguntas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/**
 * Tudo o que a pessoa perguntou nas aulas (e o que perguntou à equipe, antes do Suporte), com as respostas. O que é sobre a
 * plataforma vai para o Suporte. O aviso da resposta a uma pergunta particular abre aqui, com ela no alto.
 */
export default function MinhasPerguntas() {
  const { pergunta: pedida } = useLocalSearchParams<{ pergunta?: string }>();
  const espacoDaBarra = useEspacoDaBarra();
  const coluna = useColuna();
  const { pessoa } = useSessao();
  const { titulo } = useCatalogo();
  const consulta = useMinhasPerguntas();
  const recado = useRecado((r) => r.recado);
  const [agora] = useState(Date.now);
  useEffect(() => () => deixarRecado(null), []);

  const todas = consulta.data?.perguntas ?? [];
  const daPedida = todas.filter((p) => p.id === pedida);
  const perguntas = [...daPedida, ...todas.filter((p) => p.id !== pedida)];
  const escreve = podePerguntar(pessoa);

  const cabeca = (
    <View style={estilos.cabeca}>
      <Texto>O que você perguntou nas aulas, com as respostas.</Texto>
      {recado ? <Recado texto={recado} aoFechar={() => deixarRecado(null)} /> : null}
      {escreve ? (
        <View style={estilos.equipe}>
          <Texto variante="corpoForte">É sobre a plataforma?</Texto>
          <Texto>
            Acesso, certificado, vídeo que não abre: converse ao vivo com o Suporte. A dúvida sobre uma aula você faz ao
            mentor, dentro dela.
          </Texto>
          <Botao
            rotulo="Falar com o Suporte"
            icone="suporte"
            tipo="secundario"
            aoTocar={() => router.push('/suporte')}
            cheio
            style={{ marginTop: esp.xxs }}
          />
        </View>
      ) : (
        <Texto variante="legenda">Contas da equipe só leem as perguntas.</Texto>
      )}
    </View>
  );

  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Minhas perguntas" />
      {consulta.isError && !consulta.data ? (
        <Falha
          mensagem="Não deu para abrir as suas perguntas. Confira a internet e tente de novo."
          aoTentar={() => void consulta.refetch()}
        />
      ) : !consulta.data ? (
        <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
      ) : (
        <FlatList
          data={perguntas}
          keyExtractor={(p) => p.id}
          ListHeaderComponent={cabeca}
          renderItem={({ item }) => (
            <CartaoDaPergunta
              pergunta={item}
              titulo={titulo(item.conteudo)}
              agora={agora}
              marcada={item.id === pedida}
              onde={<Onde pergunta={item} />}
              aoPonto={
                item.conteudo && item.aula
                  ? (s) =>
                      router.push({
                        pathname: '/assistir/[id]',
                        params: { id: item.conteudo!, aula: item.aula!, em: String(s) },
                      })
                  : undefined
              }
            />
          )}
          ItemSeparatorComponent={() => <View style={{ height: esp.sm }} />}
          ListEmptyComponent={
            <Vazio
              icone="conversa"
              titulo="Você ainda não fez nenhuma pergunta"
              texto="Durante uma aula, toque em “Perguntas” no player para tirar uma dúvida com o mentor."
            />
          }
          contentContainerStyle={[estilos.lista, coluna, { paddingBottom: espacoDaBarra }]}
          refreshControl={
            <RefreshControl
              refreshing={consulta.isRefetching}
              onRefresh={() => void consulta.refetch()}
              tintColor={cor.texto}
              colors={[cor.destaque]}
              progressBackgroundColor={cor.camada2}
            />
          }
        />
      )}
    </View>
  );
}

/** De qual aula é a pergunta (abre as perguntas dela) ou "Sobre a plataforma". */
function Onde({ pergunta: p }: { pergunta: MinhaPergunta }) {
  if (!p.conteudo || !p.conteudoNome) return <Texto variante="legenda">Sobre a plataforma</Texto>;
  const nome = [nomeEmPartes(p.conteudoNome)[0], p.aulaNome].filter(Boolean).join(' · ');
  if (!p.aula) return <Texto variante="legenda">{nome}</Texto>;
  return (
    <Toque
      accessibilityRole="link"
      accessibilityLabel={`${nome}. Abre as perguntas desta aula`}
      onPress={() => router.push({ pathname: '/perguntas/[id]', params: { id: p.conteudo!, aula: p.aula! } })}
      style={estilos.onde}
    >
      <Icone nome="aulas" tamanho={16} cor={cor.destaque} />
      <Text style={estilos.textoDoOnde} numberOfLines={2}>
        {nome}
      </Text>
      <Icone nome="direita" tamanho={14} cor={cor.destaque} />
    </Toque>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  lista: { padding: MARGEM, paddingTop: 0 },
  cabeca: { gap: esp.md, paddingBottom: esp.md },
  equipe: { gap: esp.xs, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.abeto },
  onde: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, marginVertical: -esp.sm },
  textoDoOnde: { flexShrink: 1, fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: cor.destaque },
});
