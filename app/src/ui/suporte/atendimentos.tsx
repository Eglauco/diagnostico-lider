import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { atualDe, lerLista, lerMaisDaLista, novoAtendimento, useSuporte } from '@/api/suporte';
import { quandoNaLista } from '@/dominio/mensagens';
import { daParaEscrever, type IconeDoAssunto, type Resumo } from '@/dominio/suporte';
import { Botao, BotaoDeIcone, Esqueleto, Falha, tocar, Toque } from '@/ui/base';
import { useColuna } from '@/ui/medidas';
import { useAgora } from '@/ui/mensagens/agora';
import { NumeroNovo } from '@/ui/mensagens/linha';
import { cor, esp, fonte, noPeDaTela } from '@/ui/tema';

import { abrirAtendimento } from './abrir';
import { SobreOSuporte } from './folhas';
import { HorarioDeAgora } from './horario';
import { DesenhoDoAssunto } from './icones-dos-assuntos';

const NUM_ATENDIMENTO = /^\/suporte\/\d+$/;

/**
 * No tablet deitado, a coluna do lado: a hora de atendimento e tudo o que já foi conversado com o Suporte, com o que está aberto
 * à direita.
 */
export function ColunaDoSuporte({ aoVoltar }: { aoVoltar: () => void }) {
  const margens = useSafeAreaInsets();
  const inicio = useSuporte((s) => s.inicio);
  const [sobre, setSobre] = useState(false);
  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]}>
      <View style={estilos.barra}>
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={aoVoltar} />
        <Text style={estilos.titulo} accessibilityRole="header">
          Suporte
        </Text>
      </View>
      {inicio ? (
        <View style={estilos.doHorario}>
          <HorarioDeAgora f={inicio.funcionamento} aoTocar={() => setSobre(true)} />
        </View>
      ) : null}
      <Text style={estilos.secao} accessibilityRole="header">
        Meus atendimentos
      </Text>
      <ListaDeAtendimentos naColuna />
      <NovoAtendimento naColuna />
      <SobreOSuporte aberta={sobre} aoFechar={() => setSobre(false)} />
    </View>
  );
}

/** Todos os atendimentos da pessoa, do mais novo ao mais antigo. */
export function ListaDeAtendimentos({ naColuna }: { naColuna?: boolean }) {
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const agora = useAgora();
  const caminho = usePathname();
  const { id } = useGlobalSearchParams<{ id?: string }>();
  const lista = useSuporte((s) => s.lista);
  const temMais = useSuporte((s) => s.temMais);
  const erro = useSuporte((s) => s.erroDaLista);
  const assuntos = useSuporte((s) => s.inicio?.assuntos);
  const naTela = useSuporte((s) => (s.naTela ? (s.atendimentos[s.naTela]?.id ?? null) : null));
  const [puxando, setPuxando] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  useEffect(() => {
    void lerLista();
  }, []);

  if (!lista)
    return erro ? (
      <Falha mensagem={erro} aoTentar={() => void lerLista()} />
    ) : (
      <View accessibilityLabel="Abrindo os seus atendimentos" style={estilos.carregando}>
        {[0, 1, 2, 3].map((n) => (
          <View key={n} style={estilos.linha}>
            <Esqueleto style={estilos.icone} />
            <View style={{ flex: 1, gap: 8 }}>
              <Esqueleto style={{ height: 15, width: n % 2 ? '45%' : '60%' }} />
              <Esqueleto style={{ height: 13, width: '85%' }} />
            </View>
          </View>
        ))}
      </View>
    );

  const noNumero = NUM_ATENDIMENTO.test(caminho);
  const escolhido = !naColuna ? null : noNumero ? Number(id) : naTela;

  async function verMais() {
    tocar();
    setFalha(null);
    setBuscando(true);
    setFalha(await lerMaisDaLista());
    setBuscando(false);
  }

  return (
    <FlatList
      data={lista}
      keyExtractor={(r) => String(r.id)}
      style={{ flex: 1 }}
      contentContainerStyle={[
        { paddingHorizontal: naColuna ? 10 : 4, paddingTop: esp.xxs, paddingBottom: naColuna ? esp.md : 0 },
        naColuna ? null : coluna,
        !naColuna && { paddingBottom: margens.bottom + esp.lg },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={puxando}
          onRefresh={() => {
            setPuxando(true);
            void lerLista().finally(() => setPuxando(false));
          }}
          tintColor={cor.destaque}
          colors={[cor.destaque]}
          progressBackgroundColor={cor.camada2}
        />
      }
      renderItem={({ item: r }) => (
        <LinhaDoAtendimento
          r={r}
          icone={assuntos?.find((s) => s.nome === r.assunto)?.icone ?? 'outro'}
          agora={agora}
          escolhido={naColuna ? r.id === escolhido : undefined}
          aoTocar={() => {
            tocar();
            abrirAtendimento(r.id, naColuna && noNumero);
          }}
        />
      )}
      ListEmptyComponent={
        <Text style={estilos.vazia}>
          Os seus atendimentos aparecem aqui, com tudo o que foi conversado e o protocolo de cada um.
        </Text>
      }
      ListFooterComponent={
        temMais || falha ? (
          <View style={{ gap: esp.xs, paddingTop: esp.xs }}>
            {falha ? (
              <Text style={estilos.falha} role="alert">
                {falha}
              </Text>
            ) : null}
            <Toque
              accessibilityRole="button"
              accessibilityState={{ busy: buscando }}
              disabled={buscando}
              onPress={() => void verMais()}
              style={estilos.verMais}
            >
              {buscando ? (
                <ActivityIndicator color={cor.texto2} />
              ) : (
                <Text style={estilos.nomeDoVerMais}>Ver os mais antigos</Text>
              )}
            </Toque>
          </View>
        ) : undefined
      }
    />
  );
}

function LinhaDoAtendimento({
  r,
  icone,
  agora,
  escolhido,
  aoTocar,
}: {
  r: Resumo;
  icone: IconeDoAssunto;
  agora: number;
  /** Ao lado do que está aberto (indefinido: a lista ocupa a tela). */
  escolhido?: boolean;
  aoTocar: () => void;
}) {
  const vivo = r.situacao !== 'encerrado';
  const situacao =
    r.situacao === 'fila' ? 'Na fila' : r.situacao === 'conversa' ? 'Em atendimento' : (r.fimPorExtenso ?? 'Encerrado');
  const quando = quandoNaLista(r.ultima, agora);
  const nome = r.assunto ?? 'Atendimento';
  return (
    <Toque
      accessibilityRole="button"
      accessibilityState={escolhido === undefined ? undefined : { selected: escolhido }}
      accessibilityLabel={[
        nome,
        situacao,
        r.novas ? `${r.novas} ${r.novas === 1 ? 'mensagem nova' : 'mensagens novas'}` : null,
        r.comeco,
        `protocolo ${r.protocolo}`,
        quando,
      ]
        .filter(Boolean)
        .join('. ')}
      onPress={aoTocar}
      style={[estilos.linha, escolhido && { backgroundColor: cor.camada2 }]}
    >
      <View style={[estilos.icone, vivo && { backgroundColor: 'rgba(63, 208, 201, 0.16)' }]}>
        <DesenhoDoAssunto icone={icone} tamanho={22} cor={vivo ? cor.destaque : cor.texto2} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={estilos.doAlto}>
          <Text style={estilos.nome} numberOfLines={1}>
            {nome}
          </Text>
          <Text style={estilos.quando}>{quando}</Text>
        </View>
        {r.comeco ? (
          <Text style={estilos.comeco} numberOfLines={1}>
            {r.comeco}
          </Text>
        ) : null}
        <View style={estilos.doPe}>
          <Text style={[estilos.situacao, vivo && { color: cor.destaque }]} numberOfLines={1}>
            {situacao}
          </Text>
          {r.novas ? (
            <NumeroNovo quantas={r.novas} />
          ) : (
            // Só um pedaço do número não serve a ninguém: sem espaço, ele sai inteiro.
            <View style={estilos.doProtocolo}>
              <Text style={estilos.protocolo}>{r.protocolo}</Text>
            </View>
          )}
        </View>
      </View>
    </Toque>
  );
}

/**
 * "Novo atendimento", quando não há um aberto: um por vez, para a equipe e a pessoa não se perderem. naColuna: ao lado do que
 * está na tela, só enquanto não é o próprio começo.
 */
export function NovoAtendimento({ naColuna }: { naColuna?: boolean }) {
  const margens = useSafeAreaInsets();
  const noComeco = useSuporte((s) => !s.naTela);
  const ligado = useSuporte((s) => !!s.inicio?.ligado);
  const temAberto = useSuporte((s) => {
    const a = atualDe(s);
    return !!a && daParaEscrever(a);
  });
  if (!ligado || temAberto || (naColuna && noComeco)) return null;
  return (
    <View style={[estilos.novo, { paddingBottom: noPeDaTela(margens.bottom, esp.md) }]}>
      <Botao
        rotulo="Novo atendimento"
        icone="suporte"
        aoTocar={() => {
          tocar();
          novoAtendimento();
          router.dismissTo('/suporte');
        }}
        cheio
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingLeft: 2 },
  titulo: { fontFamily: fonte.titulo, fontSize: 22, lineHeight: 28, color: cor.texto },
  doHorario: { alignItems: 'flex-start', paddingHorizontal: 14, paddingBottom: esp.sm },
  secao: {
    paddingHorizontal: 20,
    paddingTop: esp.xs,
    paddingBottom: esp.xxs,
    fontFamily: fonte.textoForte,
    fontSize: 14,
    lineHeight: 20,
    color: cor.texto2,
  },
  carregando: { paddingHorizontal: 10, paddingTop: esp.xxs },
  linha: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  icone: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada2,
  },
  doAlto: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  nome: { flex: 1, fontFamily: fonte.textoForte, fontSize: 15.5, lineHeight: 21, color: cor.texto },
  quando: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  comeco: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto2 },
  doPe: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 20, marginTop: 2 },
  situacao: {
    flexShrink: 0,
    maxWidth: '100%',
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    color: cor.texto2,
  },
  // Uma linha de altura: o que não cabe ao lado desce, e some.
  doProtocolo: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    height: 18,
    overflow: 'hidden',
  },
  protocolo: {
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
    color: cor.texto3,
  },
  vazia: { padding: 20, fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  falha: { paddingHorizontal: 12, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  verMais: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  nomeDoVerMais: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.destaque },
  novo: { paddingHorizontal: esp.md, paddingTop: esp.sm, borderTopWidth: 1, borderTopColor: cor.linha },
});
