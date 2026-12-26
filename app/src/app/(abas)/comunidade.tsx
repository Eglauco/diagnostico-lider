import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { aceitarRegras, foiDenunciado, reagirAoPost, seguirPost, useDenunciados } from '@/api/comunidade';
import { useCatalogo, useInicioDaComunidade, useMural } from '@/api/consultas';
import type { InicioDaComunidade, PostResumo } from '@/api/tipos';
import { FILTROS_DO_MURAL, type FiltroDoMural, primeiroNomeDe } from '@/dominio/comunidade';
import { numero } from '@/dominio/formatos';
import { useSubirAoTocarNaAba } from '@/ui/abas';
import { BotaoDeIcone, Botao, Chip, Falha, Texto, tocar, Toque, Vazio } from '@/ui/base';
import { DialogoDeBloqueio, type AlvoParaBloquear } from '@/ui/bloquear';
import { FolhaDeDenuncia, recadoDaDenuncia, type AlvoParaDenunciar } from '@/ui/denunciar';
import { Folha, type ItemDaFolha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { useAbrirPerfil } from '@/ui/abrir-perfil';
import { mandarParaQuemEscreveu } from '@/ui/mensagens/entradas';
import { BotaoDasMensagens, useMensagensNoAr } from '@/ui/mensagens/icone';
import { CartaoDoPost, RecadoDeDenuncia } from '@/ui/post';
import { useColuna, useEspacoDaBarra } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

type Item = { chave: string; post: PostResumo; marca: 'fixado' | 'emAlta' | null };

/**
 * A aba Comunidade: uma só para todos os líderes do app. Antes de aceitar as regras, as boas-vindas; depois, o
 * mural (mais novo primeiro, a Pergunta de segunda fixada no alto e as conversas em alta no meio), os filtros e o
 * Escrever.
 */
export default function Comunidade() {
  const inicio = useInicioDaComunidade();
  const margens = useSafeAreaInsets();
  const i = inicio.data;
  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]}>
      {inicio.isError && !i ? (
        <>
          <Barra />
          <Falha
            mensagem={(inicio.error as Error)?.message || 'Não deu para abrir a comunidade. Confira a conexão.'}
            aoTentar={() => void inicio.refetch()}
          />
        </>
      ) : !i ? (
        <>
          <Barra />
          <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
        </>
      ) : !i.aceitouRegras && !i.somenteLeitura ? (
        <BoasVindas inicio={i} />
      ) : (
        <MuralDaComunidade inicio={i} />
      )}
    </View>
  );
}

function Barra({ inicio }: { inicio?: InicioDaComunidade }) {
  const abrirPerfil = useAbrirPerfil();
  return (
    <View style={estilos.barra}>
      <Text style={estilos.tituloDaBarra} accessibilityRole="header">
        Comunidade
      </Text>
      {inicio ? (
        <>
          <BotaoDeIcone
            icone="buscar"
            rotulo="Buscar na comunidade"
            aoTocar={() => router.push('/busca-na-comunidade')}
          />
          <BotaoDasMensagens tamanho={24} />
          {inicio.voce ? (
            <BotaoDeIcone icone="perfil" rotulo="Seu perfil na comunidade" aoTocar={() => abrirPerfil(inicio.voce!)} />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** As boas-vindas: quem lê o quê e as regras, com o aceite (antes dele, nada de escrever nem reagir). */
function BoasVindas({ inicio }: { inicio: InicioDaComunidade }) {
  const espacoDaBarra = useEspacoDaBarra();
  const consultas = useQueryClient();
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const c = inicio.comunidade;

  async function entrar() {
    setEntrando(true);
    setErro(null);
    try {
      await aceitarRegras(consultas);
      tocar(true);
    } catch {
      setErro('Não deu para entrar agora. Confira a internet e tente de novo.');
      setEntrando(false);
    }
  }

  return (
    <>
      <Barra />
      <ScrollView contentContainerStyle={[estilos.boasVindas, { paddingBottom: espacoDaBarra }]}>
        <View style={estilos.selo} aria-hidden>
          <Icone nome="comunidade" tamanho={36} cor={cor.sobreDestaque} />
        </View>
        <Texto variante="display" accessibilityRole="header">
          Boas-vindas à sua comunidade
        </Texto>
        <Texto>
          Um lugar para conversar com outros líderes sobre o dia a dia com a equipe
          {c.lideres ? `: ${numero(c.lideres)} líderes já estão aqui.` : '.'}
        </Texto>
        <View style={estilos.bloco}>
          <Texto variante="subtitulo" accessibilityRole="header">
            Quem vê o quê
          </Texto>
          <Texto>{c.quemLe}</Texto>
          <Texto>
            Nunca aparecem: a sua faixa no diagnóstico, a sua posição no ranking, o seu e-mail e o seu WhatsApp.
          </Texto>
        </View>
        <View style={estilos.bloco}>
          <Texto variante="subtitulo" accessibilityRole="header">
            As regras da comunidade
          </Texto>
          {c.regras.map((r) => (
            <View key={r} style={estilos.regra}>
              <Icone nome="check" tamanho={20} cor={cor.sucesso} />
              <Texto style={{ flex: 1 }}>{r}</Texto>
            </View>
          ))}
          <Texto variante="legenda">O que não segue as regras sai da comunidade depois da revisão.</Texto>
        </View>
        {erro ? (
          <Text style={estilos.erro} role="alert">
            {erro}
          </Text>
        ) : null}
        <Botao
          rotulo={entrando ? 'Entrando…' : 'Aceito e quero entrar'}
          carregando={entrando}
          aoTocar={() => void entrar()}
          cheio
        />
      </ScrollView>
    </>
  );
}

function MuralDaComunidade({ inicio }: { inicio: InicioDaComunidade }) {
  const espacoDaBarra = useEspacoDaBarra();
  const coluna = useColuna();
  const lista = useRef<FlatList>(null);
  useSubirAoTocarNaAba('comunidade', lista);
  const [filtro, setFiltro] = useState<FiltroDoMural>(null);
  const mural = useMural(filtro);
  const { titulo } = useCatalogo();
  const consultas = useQueryClient();
  const denunciados = useDenunciados((s) => s.itens);
  const [agora] = useState(Date.now);
  const [menu, setMenu] = useState<PostResumo | null>(null);
  const [denunciar, setDenunciar] = useState<AlvoParaDenunciar | null>(null);
  const [bloqueio, setBloqueio] = useState<AlvoParaBloquear | null>(null);
  const [graves, setGraves] = useState<Record<string, boolean>>({});
  const [erro, setErro] = useState<string | null>(null);
  const somenteLeitura = inicio.somenteLeitura;
  const comMensagens = useMensagensNoAr();

  // A primeira página do mural sem filtro traz as conversas em alta: uma entra a cada três posts novos.
  const itens = useMemo<Item[]>(() => {
    const paginas = mural.data?.pages ?? [];
    const vistos = new Set<string>();
    const lista: Item[] = [];
    const emAlta = filtro ? [] : [...(paginas[0]?.emAlta ?? [])];
    let novos = 0;
    for (const pagina of paginas) {
      for (const p of pagina.posts) {
        if (vistos.has(p.id)) continue;
        vistos.add(p.id);
        lista.push({ chave: p.id, post: p, marca: p.fixado && !filtro ? 'fixado' : null });
        if (!p.fixado) novos++;
        if (novos && novos % 3 === 0 && emAlta.length) {
          const alta = emAlta.shift()!;
          if (!vistos.has(alta.id)) {
            vistos.add(alta.id);
            lista.push({ chave: `alta-${alta.id}`, post: alta, marca: 'emAlta' });
          }
        }
      }
    }
    if (!mural.hasNextPage)
      for (const alta of emAlta)
        if (!vistos.has(alta.id)) lista.push({ chave: `alta-${alta.id}`, post: alta, marca: 'emAlta' });
    return lista;
  }, [mural.data, mural.hasNextPage, filtro]);

  const itensDoMenu: ItemDaFolha[] = menu
    ? [
        {
          chave: 'seguir',
          rotulo: menu.seguindo ? 'Deixar de seguir a conversa' : 'Seguir a conversa',
          icone: 'sino',
          aoTocar: () => void seguirPost(consultas, menu.id, !menu.seguindo).catch((e: Error) => setErro(e.message)),
        },
        ...(!menu.seu && menu.tipo !== 'ritual' && !somenteLeitura
          ? [
              ...(comMensagens ? mandarParaQuemEscreveu(menu.autor, menu.id) : []),
              {
                chave: 'denunciar',
                rotulo: 'Denunciar o post',
                icone: 'denunciar' as const,
                perigo: true,
                aoTocar: () => setDenunciar({ tipo: 'post', id: menu.id }),
              },
              ...(menu.autor
                ? [
                    {
                      chave: 'bloquear',
                      rotulo: `Bloquear ${primeiroNomeDe(menu.autor.nome)}`,
                      icone: 'bloquear' as const,
                      perigo: true,
                      aoTocar: () => setBloqueio({ codigo: menu.autor!.codigo, nome: menu.autor!.nome }),
                    },
                  ]
                : []),
            ]
          : []),
      ]
    : [];

  const vazio = !mural.isLoading && !itens.length;
  return (
    <>
      <Barra inicio={inicio} />
      <FlatList
        data={itens}
        keyExtractor={(item) => item.chave}
        ref={lista}
        contentContainerStyle={[coluna, { paddingBottom: espacoDaBarra + 64 }]}
        ItemSeparatorComponent={() => <View style={{ height: esp.xs }} />}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (mural.hasNextPage && !mural.isFetchingNextPage) void mural.fetchNextPage();
        }}
        refreshControl={
          <RefreshControl
            refreshing={mural.isRefetching && !mural.isFetchingNextPage}
            onRefresh={() => void mural.refetch()}
            tintColor={cor.texto}
            colors={[cor.destaque]}
            progressBackgroundColor={cor.camada2}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: esp.sm, paddingBottom: esp.sm }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={estilos.filtros}
              accessibilityRole="tablist"
            >
              {FILTROS_DO_MURAL.map((f) => (
                <Chip key={f.nome} rotulo={f.nome} ativo={filtro === f.id} aoTocar={() => setFiltro(f.id)} />
              ))}
            </ScrollView>
            {somenteLeitura ? (
              <Texto variante="legenda" style={{ paddingHorizontal: MARGEM }}>
                Contas da equipe só leem a comunidade.
              </Texto>
            ) : null}
            {erro ? (
              <Text style={[estilos.erro, { paddingHorizontal: MARGEM }]} role="alert">
                {erro}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          mural.isError ? (
            <Falha
              mensagem={(mural.error as Error)?.message || 'Não deu para carregar o mural. Confira a conexão.'}
              aoTentar={() => void mural.refetch()}
            />
          ) : mural.isLoading ? (
            <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
          ) : (
            <Vazio
              icone="conversa"
              titulo={filtro ? 'Nada por aqui ainda' : 'O mural está esperando a primeira conversa'}
              texto={
                filtro
                  ? 'Quando houver conversas neste filtro, elas aparecem aqui.'
                  : 'Ninguém escreveu no mural ainda. Abra a primeira conversa: uma dúvida, algo que deu certo, uma situação difícil com a equipe.'
              }
            />
          )
        }
        ListFooterComponent={
          mural.isFetchingNextPage ? (
            <ActivityIndicator color={cor.texto} style={{ marginVertical: esp.lg }} />
          ) : !vazio && !mural.hasNextPage && itens.length ? (
            <Texto variante="legenda" style={estilos.fim}>
              Você viu todas as conversas do mural.
            </Texto>
          ) : undefined
        }
        renderItem={({ item }) =>
          foiDenunciado(denunciados, 'post', item.post.id) ? (
            <RecadoDeDenuncia texto={recadoDaDenuncia('post', !!graves[item.post.id])} />
          ) : (
            <CartaoDoPost
              post={item.post}
              agora={agora}
              marca={item.marca}
              conteudo={titulo(item.post.conteudo)}
              somenteLeitura={somenteLeitura}
              aoReagir={() =>
                void reagirAoPost(consultas, item.post, !item.post.reagiu).catch((e: Error) => setErro(e.message))
              }
              aoMenu={() => setMenu(item.post)}
            />
          )
        }
      />
      {somenteLeitura ? null : (
        <Toque
          accessibilityRole="button"
          accessibilityLabel="Escrever uma conversa"
          onPress={() => router.push('/escrever')}
          style={[estilos.escrever, { bottom: espacoDaBarra - esp.xs }]}
        >
          <Icone nome="editar" tamanho={20} cor={cor.fundo} />
          <Text style={estilos.textoDoEscrever}>Escrever</Text>
        </Toque>
      )}
      <Folha aberta={!!menu} itens={itensDoMenu} aoFechar={() => setMenu(null)} />
      <DialogoDeBloqueio alvo={bloqueio} aoFechar={() => setBloqueio(null)} />
      <FolhaDeDenuncia
        alvo={denunciar}
        aoFechar={() => setDenunciar(null)}
        aoDenunciar={(alvo, grave) => setGraves((g) => ({ ...g, [alvo.id]: grave }))}
      />
    </>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', paddingLeft: MARGEM, paddingRight: esp.xxs, minHeight: 56 },
  tituloDaBarra: { flex: 1, fontFamily: fonte.titulo, fontSize: 22, color: cor.texto },
  filtros: { gap: esp.xs, paddingHorizontal: MARGEM },
  boasVindas: {
    gap: esp.md,
    paddingHorizontal: MARGEM,
    paddingBottom: esp.xxl,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  selo: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: cor.destaque,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: esp.sm,
  },
  bloco: { gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.camada },
  regra: { flexDirection: 'row', gap: esp.sm, alignItems: 'flex-start' },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.erro },
  fim: { textAlign: 'center', paddingVertical: esp.lg },
  escrever: {
    position: 'absolute',
    right: MARGEM,
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    minHeight: 52,
    paddingHorizontal: esp.lg,
    borderRadius: raio.pilula,
    backgroundColor: cor.texto,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  textoDoEscrever: { fontFamily: fonte.textoNegrito, fontSize: 16, color: cor.fundo },
});
