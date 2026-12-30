import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { denunciaDe, useDenunciados } from '@/api/comunidade';
import { useCatalogo } from '@/api/consultas';
import { deixarRecado, usePerguntasDaAula, useRecado } from '@/api/perguntas';
import { usePlano } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import { aulasDe, rotuloDaAula, umVideoSo } from '@/dominio/catalogo';
import { contagem } from '@/dominio/formatos';
import { perguntasNaOrdem, podePerguntar } from '@/dominio/perguntas';
import { oQueNaoAbre } from '@/dominio/planos';
import { Botao, Falha, Texto, Toque, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Icone } from '@/ui/icones';
import { COLUNA, useColuna } from '@/ui/medidas';
import { MenuDaPergunta, type PerguntaTocada } from '@/ui/menu-da-pergunta';
import { CartaoDaPergunta, Recado } from '@/ui/perguntas';
import { mostrarPlano } from '@/ui/planos/abrir';
import { pedirPonto } from '@/ui/ponto-do-video';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/**
 * As perguntas de uma aula, com o celular em pé: as suas primeiro, as dos colegas depois, e o botão de perguntar preso
 * embaixo. Abre pelo "Perguntas" do player (que pausa e espera), pela página do conteúdo e pelo aviso da resposta (que
 * põe a pergunta dela no alto). O mesmo do painel do player no site. As perguntas de um conteúdo do plano pago todos leem; perguntar é
 * de quem assiste a ele.
 */
export default function PerguntasDaAula() {
  const {
    id,
    aula: aulaPedida,
    pergunta: pedida,
    em,
    doPlayer,
  } = useLocalSearchParams<{ id: string; aula?: string; pergunta?: string; em?: string; doPlayer?: string }>();
  const { titulo, isPending, isError: semCatalogo } = useCatalogo();
  const { pessoa } = useSessao();
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const colunaDoBotao = useColuna(COLUNA - MARGEM * 2);
  const recado = useRecado((r) => r.recado);
  const denunciados = useDenunciados((s) => s.itens);
  const [agora] = useState(Date.now);
  const [menu, setMenu] = useState<PerguntaTocada | null>(null);
  useEffect(() => () => deixarRecado(null), []);

  const t = titulo(id);
  const aula = t ? (aulasDe(t).find((a) => a.id === aulaPedida) ?? aulasDe(t)[0]) : undefined;
  const aulaId = aula?.id ?? aulaPedida;
  const consulta = usePerguntasDaAula(id, aulaId);
  const d = consulta.data;
  const naOrdem = perguntasNaOrdem(d?.perguntas ?? []);
  const daPedida = pedida ? naOrdem.filter((p) => p.id === pedida) : [];
  const perguntas = [...daPedida, ...naOrdem.filter((p) => !daPedida.includes(p))];
  // No lugar da que você denunciou fica um recado, que não conta como pergunta.
  const quantas = perguntas.filter((p) => !denunciaDe(denunciados, 'pergunta', p.id)).length;
  const escreve = podePerguntar(pessoa);
  const nomeDaAula = !t || !aula ? '' : umVideoSo(t) ? t.nome : `${rotuloDaAula(t, aula)} · ${aula.nome}`;

  /** O conteúdo não abre para esta pessoa: a folha do plano mostra o que há nele, aqui mesmo. */
  const plano = usePlano();
  const fechada = t?.bloqueado ? aula : null;

  function verNoVideo(segundos: number) {
    if (t && fechada) {
      mostrarPlano(t, 'aula');
      return;
    }
    if (doPlayer) {
      // O player espera embaixo, pausado: volta para ele já no ponto.
      pedirPonto(segundos);
      router.back();
      return;
    }
    router.push({ pathname: '/assistir/[id]', params: { id, aula: aulaId!, em: String(segundos) } });
  }

  const cabeca = (
    <View style={estilos.cabeca}>
      {nomeDaAula ? (
        <Texto variante="corpoForte" numberOfLines={2}>
          {nomeDaAula}
        </Texto>
      ) : null}
      {quantas ? <Texto variante="legenda">{contagem(quantas, 'pergunta', 'perguntas')} nesta aula</Texto> : null}
      {recado ? <Recado texto={recado} aoFechar={() => deixarRecado(null)} /> : null}
      {d?.suaAula ? (
        <View style={estilos.suaAula}>
          <Texto style={{ color: cor.texto }}>
            <Text style={{ fontFamily: fonte.textoNegrito }}>Você ensina este conteúdo.</Text> As perguntas dos líderes
            chegam na sua tela.
          </Texto>
          <Botao
            rotulo="Responder as perguntas"
            tipo="secundario"
            icone="conversa"
            aoTocar={() => router.push({ pathname: '/mentor', params: { conteudo: id } })}
            cheio
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Perguntas desta aula" />
      {!aulaId && !isPending ? (
        <Falha
          mensagem={
            semCatalogo
              ? 'Não deu para carregar os conteúdos. Confira a sua conexão e tente de novo.'
              : 'Esta aula não existe ou saiu do app.'
          }
        />
      ) : consulta.isError && !d ? (
        <Falha
          mensagem="Não deu para abrir as perguntas desta aula. Confira a internet e tente de novo."
          aoTentar={() => void consulta.refetch()}
        />
      ) : !d ? (
        <View style={estilos.abrindo} accessibilityLabel="Abrindo as perguntas desta aula" accessible>
          <ActivityIndicator color={cor.texto} />
        </View>
      ) : (
        <FlatList
          data={perguntas}
          keyExtractor={(p) => p.id}
          ListHeaderComponent={cabeca}
          renderItem={({ item }) => (
            <CartaoDaPergunta
              pergunta={item}
              titulo={t}
              agora={agora}
              mentorResponde={d.mentorResponde}
              suaAula={d.suaAula}
              marcada={item.id === pedida}
              aoPonto={verNoVideo}
              aoMenu={setMenu}
            />
          )}
          ItemSeparatorComponent={() => <View style={{ height: esp.sm }} />}
          ListEmptyComponent={
            <Vazio
              icone="conversa"
              titulo="Ainda não há perguntas nesta aula"
              texto={
                escreve && !d.suaAula && !fechada
                  ? 'A primeira pode ser a sua. A resposta fica aqui para todos que assistem.'
                  : 'Quando alguém perguntar, a dúvida e a resposta aparecem aqui.'
              }
            />
          }
          ListFooterComponent={
            escreve && !d.suaAula ? (
              <Toque accessibilityRole="link" onPress={() => router.push('/minhas-perguntas')} style={estilos.verTodas}>
                <Text style={estilos.textoDoVerTodas}>Ver todas as minhas perguntas</Text>
                <Icone nome="direita" tamanho={16} cor={cor.destaque} />
              </Toque>
            ) : undefined
          }
          contentContainerStyle={[estilos.lista, coluna]}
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
      {d && !d.suaAula ? (
        <View style={[estilos.embaixo, { paddingBottom: margens.bottom + esp.sm }]}>
          {escreve ? (
            <Botao
              rotulo="Tirar uma dúvida"
              nome={fechada ? `Tirar uma dúvida, ${oQueNaoAbre(plano)}` : undefined}
              icone={fechada ? 'trancado' : 'conversa'}
              tipo="destaque"
              cheio
              style={colunaDoBotao}
              aoTocar={() =>
                t && fechada
                  ? mostrarPlano(t, 'aula')
                  : router.push({
                      pathname: '/perguntar',
                      params: { conteudo: id, aula: aulaId!, ...(em ? { em } : {}) },
                    })
              }
            />
          ) : (
            <Texto variante="legenda" style={{ textAlign: 'center' }}>
              Contas da equipe só leem as perguntas.
            </Texto>
          )}
        </View>
      ) : null}
      <MenuDaPergunta pergunta={menu} aoFechar={() => setMenu(null)} />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  abrindo: { paddingTop: esp.xl, alignItems: 'center' },
  lista: { padding: MARGEM, paddingTop: 0 },
  cabeca: { gap: esp.xs, paddingBottom: esp.md },
  suaAula: { gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.abeto, marginTop: esp.xs },
  verTodas: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, marginTop: esp.xs },
  textoDoVerTodas: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.destaque },
  embaixo: {
    paddingTop: esp.sm,
    paddingHorizontal: MARGEM,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: cor.linha,
    backgroundColor: cor.fundo,
    alignItems: 'center',
  },
});
