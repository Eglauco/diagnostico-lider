import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api, enderecoDaPagina } from '@/api/cliente';
import { useCatalogo, useContagemDeAvisos } from '@/api/consultas';
import type { Aviso, Avisos } from '@/api/tipos';
import { apareceNoApp } from '@/dominio/avisos';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';
import { rotaDoLink } from '@/dominio/links';
import { haQuanto } from '@/dominio/quando';
import { BotaoDeIcone, Chip, Falha, Texto, Toque, useLetraGrande, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Folha } from '@/ui/folha';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { useEspacoDaBarra } from '@/ui/medidas';
import { CartaoDoPush } from '@/ui/push';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

type Filtro = 'todos' | 'naoLidos';

/** O ícone de cada tipo de aviso, quando ele não tem a capa de um conteúdo. */
const ICONE_DO_TIPO: Record<string, NomeDoIcone> = {
  CERTIFICADO: 'certificado',
  INDICACAO: 'ideia',
  ESTREIA: 'novidade',
  REVISAO: 'avaliacoes',
  CHECK_IN: 'relogio',
  MEDIR: 'jornada',
  SEMANA: 'jornada',
  NOVIDADE: 'novidade',
  NOVO_MODULO: 'novidade',
  LOJA: 'loja',
  PLANO: 'cartao',
  COMUNIDADE: 'comunidade',
  MENTOR: 'conversa',
  COMBINADO: 'combinado',
};

/**
 * Os avisos (o sino do site, os mesmos): os não lidos com a bolinha, a capa do conteúdo quando há, o "Novo" no que
 * chegou desde a última vez. Tocar abre e marca como lido; o ⋯ marca, adia ou remove. Abrir a lista zera o número
 * do sino. Os que falam do que o app não tem ficam só no sino do site (dominio/avisos.ts).
 */
export default function PaginaDeAvisos() {
  const espacoDaBarra = useEspacoDaBarra();
  const letraGrande = useLetraGrande();
  const cliente = useQueryClient();
  const { titulo } = useCatalogo();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [acoesDe, setAcoesDe] = useState<Aviso | null>(null);
  const [agora] = useState(() => Date.now());

  const consulta = useInfiniteQuery({
    queryKey: ['avisos', 'lista', filtro],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api<Avisos>(`/api/portal/avisos?pagina=${pageParam}&naoLidos=${filtro === 'naoLidos'}`),
    getNextPageParam: (ultima, todas) => (ultima.mais ? todas.length : undefined),
  });
  const avisos = consulta.data?.pages.flatMap((p) => p.avisos).filter(apareceNoApp) ?? [];
  const naoLidos = useContagemDeAvisos().data?.naoLidos ?? 0;

  // A lista está à vista: o que chegou foi visto (o número do sino zera; o "Novo" fica até a próxima vez).
  const novos = consulta.data?.pages[0]?.contagem.novos ?? 0;
  useEffect(() => {
    if (!novos) return;
    void api('/api/portal/avisos/vistos', { metodo: 'POST' })
      .then(() => cliente.invalidateQueries({ queryKey: ['avisos', 'contagem'] }))
      .catch(() => undefined);
  }, [novos, cliente]);

  /** Manda uma ação. A lista e o número do sino são lidos de novo depois. */
  async function enviar(caminho: string, corpo?: unknown) {
    try {
      await api(`/api/portal/avisos${caminho}`, { metodo: 'POST', corpo });
    } finally {
      void cliente.invalidateQueries({ queryKey: ['avisos'] });
    }
  }

  function abrir(a: Aviso) {
    if (!a.lido) void enviar(`/${a.id}/lido`, { lido: true });
    const rota = rotaDoLink(a.link, a.conteudo);
    if (rota) router.push(rota);
    else if (a.link) void WebBrowser.openBrowserAsync(a.link.startsWith('/') ? enderecoDaPagina(a.link) : a.link);
  }

  return (
    <View style={estilos.tela}>
      <Cabecalho
        titulo="Avisos"
        acao={
          <View style={{ flexDirection: 'row' }}>
            {naoLidos ? (
              <BotaoDeIcone icone="check" rotulo="Marcar todos como lidos" aoTocar={() => void enviar('/lidos')} />
            ) : null}
            <BotaoDeIcone
              icone="ajustes"
              rotulo="Avisos no celular"
              aoTocar={() => router.push('/avisos-no-celular')}
            />
          </View>
        }
      />
      <View style={estilos.filtros}>
        <Chip rotulo="Todos" ativo={filtro === 'todos'} aoTocar={() => setFiltro('todos')} />
        <Chip
          rotulo={naoLidos ? `Não lidos (${naoLidos})` : 'Não lidos'}
          ativo={filtro === 'naoLidos'}
          aoTocar={() => setFiltro('naoLidos')}
        />
      </View>
      {consulta.isError && !avisos.length ? (
        <Falha
          mensagem="Não deu para carregar os avisos agora. Confira a conexão e tente de novo."
          aoTentar={() => void consulta.refetch()}
        />
      ) : consulta.isPending ? (
        <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
      ) : (
        <FlatList
          data={avisos}
          keyExtractor={(a) => String(a.id)}
          contentContainerStyle={{ paddingBottom: espacoDaBarra, flexGrow: 1 }}
          onEndReached={() => consulta.hasNextPage && !consulta.isFetchingNextPage && void consulta.fetchNextPage()}
          onEndReachedThreshold={0.5}
          refreshControl={
            <RefreshControl
              refreshing={consulta.isRefetching && !consulta.isFetchingNextPage}
              onRefresh={() => {
                void consulta.refetch();
                void cliente.invalidateQueries({ queryKey: ['avisos', 'contagem'] });
              }}
              tintColor={cor.texto}
              colors={[cor.destaque]}
              progressBackgroundColor={cor.camada2}
            />
          }
          ListHeaderComponent={
            <View style={estilos.convite}>
              <CartaoDoPush motivo="avisos" />
            </View>
          }
          ListEmptyComponent={
            <Vazio
              icone="sino"
              titulo={filtro === 'naoLidos' ? 'Tudo lido por aqui' : 'Nenhum aviso ainda'}
              texto="Os seus certificados, as novidades e as respostas da comunidade aparecem aqui."
            />
          }
          ListFooterComponent={
            consulta.isFetchingNextPage ? <ActivityIndicator color={cor.texto} style={{ margin: esp.lg }} /> : undefined
          }
          renderItem={({ item: a }) => {
            const capa = a.conteudo ? fonteDaImagem(titulo(a.conteudo)?.foto, 112, 16 / 9) : null;
            return (
              <View style={estilos.linha}>
                <Toque
                  accessibilityRole="button"
                  accessibilityLabel={`${a.lido ? '' : 'Não lido: '}${a.titulo}. ${a.texto} ${haQuanto(a.quando, agora)}`}
                  onPress={() => abrir(a)}
                  onLongPress={() => setAcoesDe(a)}
                  style={estilos.principal}
                >
                  <View
                    style={[estilos.midia, !capa && a.paraVoce && estilos.midiaSua, letraGrande && estilos.midiaMenor]}
                  >
                    {capa ? (
                      <Image
                        source={capa}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        contentPosition={focoDa(titulo(a.conteudo)?.foto)}
                        accessible={false}
                      />
                    ) : (
                      <Icone nome={ICONE_DO_TIPO[a.tipo] ?? 'sino'} tamanho={24} cor={cor.texto2} />
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[estilos.titulo, a.lido && { color: cor.texto2 }]} numberOfLines={letraGrande ? 5 : 3}>
                      {a.titulo}
                    </Text>
                    {a.texto ? (
                      <Texto variante="legenda" numberOfLines={letraGrande ? 4 : 2}>
                        {a.texto}
                      </Texto>
                    ) : null}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: esp.xs }}>
                      {a.novo && !a.lido ? <Text style={estilos.novo}>Novo</Text> : null}
                      <Texto variante="mini">{haQuanto(a.quando, agora)}</Texto>
                    </View>
                  </View>
                  {!a.lido ? <View style={estilos.bolinha} aria-hidden /> : null}
                </Toque>
                <BotaoDeIcone
                  icone="reticencias"
                  rotulo={`Mais ações: ${a.titulo}`}
                  tamanho={20}
                  aoTocar={() => setAcoesDe(a)}
                />
              </View>
            );
          }}
        />
      )}

      <Folha
        aberta={!!acoesDe}
        titulo={acoesDe?.titulo}
        aoFechar={() => setAcoesDe(null)}
        itens={
          acoesDe
            ? [
                {
                  chave: 'lido',
                  rotulo: acoesDe.lido ? 'Marcar como não lido' : 'Marcar como lido',
                  icone: 'check',
                  aoTocar: () => void enviar(`/${acoesDe.id}/lido`, { lido: !acoesDe.lido }),
                },
                ...(acoesDe.adiavel
                  ? [
                      {
                        chave: 'amanha',
                        rotulo: 'Lembrar amanhã',
                        icone: 'relogio' as const,
                        aoTocar: () => void enviar(`/${acoesDe.id}/adiar`, { para: 'AMANHA' }),
                      },
                      {
                        chave: 'segunda',
                        rotulo: 'Lembrar na segunda',
                        icone: 'relogio' as const,
                        aoTocar: () => void enviar(`/${acoesDe.id}/adiar`, { para: 'SEGUNDA' }),
                      },
                    ]
                  : []),
                {
                  chave: 'remover',
                  rotulo: 'Remover',
                  icone: 'lixeira',
                  perigo: true,
                  aoTocar: () => void enviar(`/${acoesDe.id}/remover`),
                },
              ]
            : []
        }
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  filtros: { flexDirection: 'row', gap: esp.xs, paddingHorizontal: MARGEM, paddingBottom: esp.sm },
  convite: { paddingHorizontal: MARGEM },
  linha: { flexDirection: 'row', alignItems: 'center', paddingLeft: MARGEM, paddingRight: esp.xxs },
  principal: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: esp.sm, paddingVertical: esp.sm },
  midia: {
    width: 112,
    aspectRatio: 16 / 9,
    borderRadius: raio.cartaz,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada2,
  },
  midiaSua: { backgroundColor: cor.abeto },
  midiaMenor: { width: 88 },
  titulo: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 19, color: cor.texto },
  novo: {
    fontFamily: fonte.textoNegrito,
    fontSize: 11,
    color: cor.sobreDestaque,
    backgroundColor: cor.destaque,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  bolinha: { width: 10, height: 10, borderRadius: 5, backgroundColor: cor.destaque },
});
