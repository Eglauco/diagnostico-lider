import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect, useGlobalSearchParams, usePathname } from 'expo-router';
import { useCallback, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAoVivo } from '@/api/ao-vivo';
import { useSaida } from '@/api/caixa-de-saida';
import { jaPerguntei, useJaPerguntei } from '@/api/ja-perguntei';
import {
  relerInicio,
  semMensagens,
  useAjustesDasMensagens,
  useBuscaNasMensagens,
  useInicioDasMensagens,
  useParaQuem,
} from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { useSessao } from '@/api/sessao';
import { numero } from '@/dominio/formatos';
import {
  ACHADAS,
  arquivadas,
  comoChamar,
  conversasDaLista,
  naoLida,
  ninguemAgora,
  passaNoFiltro,
  pedidosRecebidos,
  podeComecar,
  quandoNaLista,
  temConversa,
  type FiltroDaLista,
  type InicioDasMensagens,
  type ItemDaLista,
} from '@/dominio/mensagens';
import { Botao, BotaoDeIcone, Chip, Falha, tocar, Toque, Vazio } from '@/ui/base';
import { AvisoDeDemonstracao } from '@/ui/demonstracao';
import { Icone } from '@/ui/icones';
import { useEspacoDaBarra } from '@/ui/medidas';
import { avisarNoApp } from '@/ui/recado-do-app';
import { cor, esp, fonte } from '@/ui/tema';
import { AtalhoDoSuporte, useSuporteChama } from '@/ui/suporte/atalho';
import { useVoltarDoAndroid } from '@/ui/voltar-do-android';

import { abrirConversa } from './abrir';
import { useAgora } from './agora';
import { AvisosDoEstado } from './avisos-do-estado';
import { CampoDeBusca } from './campo-de-busca';
import { CartaoDeHoje, CartaoDosPedidos } from './cartoes-da-lista';
import { ComQuemFalar } from './com-quem-falar';
import { useDuasColunas } from './larga';
import { EsqueletoDaLinha, LinhaDaLista, NumeroNovo } from './linha';
import { OpcoesDaConversa } from './opcoes-da-conversa';
import { nomeParaProcurar, useTextoParaOCampo } from './passar';
import { usePausa } from './pausa';
import { AvatarDe } from './quem';
import { rascunhoDaqui } from './rascunho';
import { SoAsMaisNovas, TrechoAchado } from './trecho-achado';

/**
 * As minhas conversas: a busca, os filtros, o que chegou hoje, os pedidos e cada conversa. No tablet deitado fica do lado
 * esquerdo (naColuna), com a conversa aberta ao lado; no celular e no tablet em pé, é a tela inteira.
 */
export function ListaDeMensagens({ naColuna, aoVoltar }: { naColuna?: boolean; aoVoltar: () => void }) {
  const margens = useSafeAreaInsets();
  const [texto, setTexto] = useState('');
  const digitado = texto.trim();
  const parado = usePausa(digitado);
  // Apagou a busca: as conversas voltam na hora.
  const q = digitado.length < 2 ? '' : parado;
  const [vendoArquivadas, setVendoArquivadas] = useState(false);
  useVoltarDoAndroid(!!texto || vendoArquivadas, () => (texto ? setTexto('') : setVendoArquivadas(false)));
  const agora = useAgora();
  const { data: ajustes } = useAjustesDasMensagens();
  const { data: inicio } = useInicioDasMensagens(false);
  const comeca = !ajustes || podeComecar(ajustes, agora);
  // Desligadas e sem conversa nenhuma, não há o que buscar.
  const temOQueBuscar = comeca || !inicio || inicio.conversas.length > 0;
  // O Suporte chama (chegou a vez, uma resposta): o caminho dele fica preso em cima das conversas.
  const suporteChama = useSuporteChama();
  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]}>
      <View style={estilos.barra}>
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={aoVoltar} />
        <Text style={estilos.titulo} accessibilityRole="header" numberOfLines={1} allowFontScaling={false}>
          Mensagens
        </Text>
        <BotaoDeIcone
          icone="ajustes"
          rotulo="Ajustes das mensagens"
          aoTocar={() => router.navigate('/mensagens/ajustes')}
        />
        {comeca ? (
          <BotaoDeIcone
            icone="novaMensagem"
            rotulo="Nova mensagem"
            aoTocar={() => router.navigate('/mensagens/nova')}
          />
        ) : null}
      </View>
      {temOQueBuscar ? (
        <CampoDeBusca texto={texto} dica="Buscar pessoas e mensagens" aoMudar={setTexto} style={estilos.busca} />
      ) : null}
      {suporteChama ? <AtalhoDoSuporte /> : null}
      {temOQueBuscar && q.length >= 2 ? (
        <Achados q={q} comeca={comeca} />
      ) : (
        <Conversas
          naColuna={naColuna}
          vendoArquivadas={vendoArquivadas}
          aoVerArquivadas={(ver) => (naColuna ? setVendoArquivadas(ver) : router.push('/mensagens/arquivadas'))}
        />
      )}
    </View>
  );
}

/** As arquivadas numa tela só delas, no celular. */
export function ConversasArquivadas() {
  return <Conversas vendoArquivadas />;
}

function Conversas({
  naColuna,
  vendoArquivadas,
  aoVerArquivadas,
}: {
  naColuna?: boolean;
  vendoArquivadas?: boolean;
  aoVerArquivadas?: (ver: boolean) => void;
}) {
  const consultas = useQueryClient();
  const margens = useSafeAreaInsets();
  const espacoDaBarra = useEspacoDaBarra();
  const inicio = useInicioDasMensagens();
  const agora = useAgora();
  const digitando = useAoVivo((e) => e.digitando);
  const saindo = useSaida((e) => e.itens);
  const dono = useSessao().pessoa?.email ?? '';
  const { codigo } = useGlobalSearchParams<{ codigo?: string }>();
  // Sem nada aberto ao lado, o endereço pode ainda trazer a conversa que um aviso abriu.
  const nadaAberto = usePathname() === '/mensagens';
  const aberta = naColuna && !nadaAberto ? codigo : undefined;
  const lista = useRef<ComponentRef<typeof FlatList<ItemDaLista>>>(null);

  const [filtro, setFiltro] = useState<FiltroDaLista>('todas');
  // Quem estava no filtro quando ele foi escolhido continua à vista: ler uma conversa não a faz sumir da mão.
  const [noFiltro, setNoFiltro] = useState<readonly string[]>([]);
  const [opcoesDe, setOpcoesDe] = useState<ItemDaLista | null>(null);
  const [puxando, setPuxando] = useState(false);
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({});

  const d = inicio.data;
  // A que está aberta ao lado já está sendo lida: o número não pisca nela a cada mensagem que chega.
  const conversas = (d?.conversas ?? []).map((i) => (i.codigo === aberta && i.naoLidas ? { ...i, naoLidas: 0 } : i));
  const todas = conversasDaLista(conversas);
  const guardadas = arquivadas(conversas);
  const pedidos = pedidosRecebidos(conversas);
  const codigos = d?.conversas.map((i) => i.codigo).join('|') ?? '';

  // O que ficou no campo de cada conversa, neste aparelho: lido ao chegar à lista e ao trocar de conversa ao lado dela.
  useFocusEffect(
    useCallback(() => {
      const daqui: Record<string, string> = {};
      for (const c of codigos ? codigos.split('|') : []) {
        const r = c === aberta ? undefined : rascunhoDaqui(dono, c);
        if (r !== undefined) daqui[c] = r;
      }
      setRascunhos(daqui);
    }, [codigos, dono, aberta]),
  );

  if (!d)
    return inicio.isError ? (
      <Falha
        mensagem={falhaDe(inicio.error, 'Não deu para abrir as mensagens agora. Confira a internet e tente de novo.')}
        aoTentar={semMensagens(inicio.error) ? undefined : () => void inicio.refetch()}
      />
    ) : (
      <View accessibilityLabel="Abrindo as suas mensagens" style={{ paddingTop: 4 }}>
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <EsqueletoDaLinha key={n} curta={n % 2 === 1} />
        ))}
      </View>
    );

  /** Na lista só há pedidos que alguém apagou: a primeira conversa ainda não começou. */
  const soApagados = todas.length > 0 && !temConversa(todas);
  const linhas = vendoArquivadas
    ? guardadas
    : filtro === 'todas'
      ? todas
      : todas.filter((i) => passaNoFiltro(i, filtro) || noFiltro.includes(i.codigo));

  function filtrar(f: FiltroDaLista) {
    tocar();
    setNoFiltro(todas.filter((i) => passaNoFiltro(i, f)).map((i) => i.codigo));
    setFiltro(f);
    lista.current?.scrollToOffset({ offset: 0, animated: false });
  }

  return (
    <>
      <FlatList
        ref={lista}
        data={linhas}
        keyExtractor={(i) => i.codigo}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: naColuna || vendoArquivadas ? margens.bottom + esp.lg : espacoDaBarra }}
        refreshControl={
          <RefreshControl
            refreshing={puxando}
            onRefresh={() => {
              setPuxando(true);
              void relerInicio(consultas).finally(() => setPuxando(false));
            }}
            tintColor={cor.destaque}
            colors={[cor.destaque]}
            progressBackgroundColor={cor.camada2}
          />
        }
        ListHeaderComponent={
          vendoArquivadas ? (
            aoVerArquivadas ? (
              <View style={estilos.nasArquivadas}>
                <BotaoDeIcone icone="voltar" rotulo="Voltar para todas" aoTocar={() => aoVerArquivadas(false)} />
                <Text style={estilos.tituloDasArquivadas} accessibilityRole="header">
                  Arquivadas
                </Text>
              </View>
            ) : undefined
          ) : (
            <Alto
              inicio={d}
              agora={agora}
              filtro={filtro}
              todas={todas}
              comFiltros={todas.length > 0 && !soApagados}
              pedidos={pedidos}
              guardadas={guardadas}
              aberta={aberta}
              aoFiltrar={filtrar}
              aoVerArquivadas={() => aoVerArquivadas?.(true)}
            />
          )
        }
        renderItem={({ item: i }) => (
          <LinhaDaLista
            item={i}
            agora={agora}
            selecionada={naColuna ? i.codigo === aberta : undefined}
            digitando={!!digitando[i.codigo] && i.situacao === 'aceita'}
            naoEnviada={saindo.some((s) => s.codigo === i.codigo && s.situacao === 'falhou')}
            rascunho={i.codigo === aberta ? '' : rascunhos[i.codigo]}
            aoTocar={() => abrirConversa(i.codigo)}
            aoAbrirOpcoes={() => setOpcoesDe(i)}
          />
        )}
        ListEmptyComponent={
          vendoArquivadas ? (
            naColuna ? (
              <Vazia>Nenhuma conversa arquivada.</Vazia>
            ) : (
              <Vazio
                icone="arquivar"
                titulo="Nenhuma conversa arquivada"
                texto="Arquivar tira a conversa da lista. Ela volta quando chegar mensagem nova."
              />
            )
          ) : !todas.length ? (
            podeComecar(d.ajustes, agora) ? (
              <SemConversas
                naColuna={naColuna}
                soArquivadas={guardadas.length > 0}
                depoisDeAlgo={pedidos.length + guardadas.length > 0}
              />
            ) : undefined
          ) : filtro === 'nao-lidas' ? (
            <Vazia>Você já leu tudo.</Vazia>
          ) : filtro === 'combinados' ? (
            <Vazia>Nenhum combinado aberto. Numa conversa, toque no + e escolha “Um combinado”.</Vazia>
          ) : undefined
        }
        ListFooterComponent={
          !vendoArquivadas && filtro === 'todas' && todas.length ? (
            <>
              {guardadas.length ? (
                <LinhaDasArquivadas guardadas={guardadas} aoTocar={() => aoVerArquivadas?.(true)} />
              ) : null}
              {soApagados && !naColuna && podeComecar(d.ajustes, agora) ? (
                <SemConversas soArquivadas={guardadas.length > 0} depoisDeAlgo />
              ) : null}
            </>
          ) : undefined
        }
      />
      <OpcoesDaConversa
        alvo={
          opcoesDe && {
            codigo: opcoesDe.codigo,
            nome: opcoesDe.nome,
            existe: !!opcoesDe.pessoa,
            // O pedido apagado só está na lista enquanto dá para denunciar.
            denunciavel: !!opcoesDe.pessoa || opcoesDe.situacao === 'nova',
            situacao: opcoesDe.situacao,
            silenciada: opcoesDe.silenciada,
            fixada: opcoesDe.fixada,
            arquivada: opcoesDe.arquivada,
            naoLida: naoLida(opcoesDe),
            bloqueada: opcoesDe.bloqueada,
          }
        }
        aoFechar={() => setOpcoesDe(null)}
        avisar={avisarNoApp}
      />
    </>
  );
}

function LinhaDasArquivadas({ guardadas, aoTocar }: { guardadas: ItemDaLista[]; aoTocar: () => void }) {
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={`Arquivadas, ${numero(guardadas.length)}`}
      onPress={aoTocar}
      style={estilos.arquivadas}
    >
      <View style={estilos.iconeDasArquivadas}>
        <Icone nome="arquivar" tamanho={22} cor={cor.texto2} />
      </View>
      <Text style={estilos.nomeDasArquivadas}>Arquivadas</Text>
      {guardadas.some(naoLida) ? <NumeroNovo quantas={guardadas.filter(naoLida).length} /> : null}
      <Text style={estilos.quantas}>{numero(guardadas.length)}</Text>
    </Toque>
  );
}

/** O que vem antes das conversas: os filtros, o que está fora do comum, o combinado de hoje e os pedidos. */
function Alto({
  inicio: d,
  agora,
  filtro,
  todas,
  comFiltros,
  pedidos,
  guardadas,
  aberta,
  aoFiltrar,
  aoVerArquivadas,
}: {
  inicio: InicioDasMensagens;
  agora: number;
  filtro: FiltroDaLista;
  todas: ItemDaLista[];
  /** Há conversas para filtrar. */
  comFiltros: boolean;
  pedidos: ItemDaLista[];
  guardadas: ItemDaLista[];
  aberta?: string;
  aoFiltrar: (f: FiltroDaLista) => void;
  aoVerArquivadas: () => void;
}) {
  const suporteChama = useSuporteChama();
  const perguntados = useJaPerguntei((e) => e.ids);
  // O meu vem antes; o de um colega, só até eu perguntar.
  const hoje =
    d.hoje.find((h) => h.combinado.meu) ??
    d.hoje.find((h) => !h.combinado.meu && !perguntados.includes(h.combinado.id));
  const quantas = (f: FiltroDaLista) => todas.filter((i) => passaNoFiltro(i, f)).length;
  const chip = (nome: string, f: FiltroDaLista) => (quantas(f) ? `${nome} · ${numero(quantas(f))}` : nome);
  return (
    <View>
      <AvisoDeDemonstracao style={estilos.demonstracao} />
      {suporteChama ? null : <AtalhoDoSuporte />}
      {comFiltros ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={estilos.chips}
          accessibilityRole="toolbar"
          accessibilityLabel="Filtrar as conversas"
        >
          <Chip rotulo="Todas" ativo={filtro === 'todas'} aoTocar={() => aoFiltrar('todas')} />
          <Chip
            rotulo={chip('Não lidas', 'nao-lidas')}
            ativo={filtro === 'nao-lidas'}
            aoTocar={() => aoFiltrar('nao-lidas')}
          />
          <Chip
            rotulo={chip('Combinados', 'combinados')}
            ativo={filtro === 'combinados'}
            aoTocar={() => aoFiltrar('combinados')}
          />
        </ScrollView>
      ) : null}
      <AvisosDoEstado
        ajustes={d.ajustes}
        agora={agora}
        temConversas={todas.length + guardadas.length + pedidos.length > 0}
      />
      {hoje && filtro === 'todas' ? (
        <CartaoDeHoje
          key={hoje.combinado.id}
          hoje={hoje}
          agora={agora}
          aoTocar={() => {
            if (hoje.combinado.meu) abrirConversa(hoje.codigo, { combinado: hoje.combinado.id });
            else {
              useTextoParaOCampo.setState({
                codigo: hoje.codigo,
                texto: 'Como foi?',
                combinado: hoje.combinado.id,
              });
              jaPerguntei(hoje.combinado.id);
              abrirConversa(hoje.codigo);
            }
          }}
        />
      ) : null}
      {pedidos.length && filtro === 'todas' ? (
        <CartaoDosPedidos
          pedidos={pedidos}
          selecionado={!!aberta && pedidos.some((p) => p.codigo === aberta)}
          aoTocar={() =>
            pedidos.length === 1 ? abrirConversa(pedidos[0].codigo) : router.navigate('/mensagens/pedidos')
          }
        />
      ) : null}
      {/* Com todas guardadas, elas vêm antes do convite: é o que a pessoa procura aqui. */}
      {!todas.length && guardadas.length ? (
        <LinhaDasArquivadas guardadas={guardadas} aoTocar={aoVerArquivadas} />
      ) : null}
    </View>
  );
}

function Vazia({ children }: { children: ReactNode }) {
  return <Text style={estilos.vazia}>{children}</Text>;
}

/** A primeira conversa ainda não começou: um convite com gente de verdade, não uma tela vazia. */
function SemConversas({
  naColuna,
  soArquivadas,
  depoisDeAlgo,
}: {
  naColuna?: boolean;
  soArquivadas: boolean;
  /** Vem depois de um pedido ou das arquivadas: mais ar em cima. */
  depoisDeAlgo: boolean;
}) {
  const { data: paraQuem } = useParaQuem(null, '', !naColuna);
  // No tablet deitado, o convite fica ao lado.
  if (naColuna && soArquivadas) return <Vazia>As suas conversas estão todas arquivadas.</Vazia>;
  if (naColuna)
    return (
      <View style={estilos.semConversas}>
        <Text style={estilos.tituloDoVazio}>Nenhuma conversa ainda</Text>
        <Text style={estilos.textoDoVazio}>Quando você mandar a primeira mensagem, ela aparece aqui.</Text>
      </View>
    );
  // As novas conversas estão paradas: a frase diz por quê, sem convidar para o que não dá.
  if (ninguemAgora(paraQuem)) return <ComQuemFalar limite={6} />;
  return (
    <View>
      <View style={[estilos.semConversas, depoisDeAlgo && { paddingTop: 20 }]}>
        <Text style={estilos.convite} accessibilityRole="header">
          {soArquivadas ? 'Com quem você quer falar hoje?' : 'Alguém daqui já passou pelo que você está passando.'}
        </Text>
        <Text style={estilos.textoDoVazio}>
          {(paraQuem?.impedimento === 'so-conhecidos' && paraQuem.frase) ||
            'Escolha um assunto e escreva para um líder que topa ajudar. A pessoa recebe o seu pedido e decide se quer conversar.'}
        </Text>
      </View>
      <ComQuemFalar limite={6} />
    </View>
  );
}

// ------------------------------------------------------------------ a busca

/** O que a busca achou: as pessoas com quem converso e as mensagens que têm as palavras. */
function Achados({ q, comeca }: { q: string; comeca: boolean }) {
  const margens = useSafeAreaInsets();
  const espacoDaBarra = useEspacoDaBarra();
  const larga = useDuasColunas();
  const agora = useAgora();
  const { data: d, isError, error, refetch, isPlaceholderData } = useBuscaNasMensagens(q);
  const conversas = useInicioDasMensagens(false).data?.conversas;
  // A linha é a de agora: ler a conversa e voltar para a busca já tira o número dela.
  const pessoas = (d?.pessoas ?? []).map((i) => conversas?.find((x) => x.codigo === i.codigo) ?? i);
  const mensagens = d?.mensagens ?? [];
  const nada = !!d && !pessoas.length && !mensagens.length;
  if (isError && !d)
    return <Falha mensagem={falhaDe(error, 'Não deu para buscar agora.')} aoTentar={() => void refetch()} />;
  if (!d) return <ActivityIndicator color={cor.destaque} style={{ marginTop: esp.xl }} accessibilityLabel="Buscando" />;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      style={isPlaceholderData ? { opacity: 0.6 } : null}
      contentContainerStyle={{ paddingBottom: larga ? margens.bottom + esp.lg : espacoDaBarra }}
    >
      {pessoas.length ? (
        <>
          <Text style={estilos.secao} accessibilityRole="header">
            Pessoas
          </Text>
          {pessoas.map((i) => (
            <LinhaDaLista key={i.codigo} item={i} agora={agora} aoTocar={() => abrirConversa(i.codigo)} />
          ))}
        </>
      ) : null}
      {mensagens.length ? (
        <>
          <Text style={estilos.secao} accessibilityRole="header">
            Mensagens
          </Text>
          {mensagens.map((m) => (
            <Toque
              key={`${m.codigo}-${m.seq}`}
              accessibilityRole="button"
              accessibilityHint="Abre a conversa nesta mensagem"
              onPress={() => abrirConversa(m.codigo, { mensagem: String(m.seq) })}
              style={estilos.achada}
            >
              <AvatarDe pessoa={m.pessoa} tamanho={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={estilos.altoDaAchada}>
                  <Text style={estilos.nome} numberOfLines={1}>
                    {m.minha ? `Você para ${comoChamar(m.nome)}` : m.nome}
                  </Text>
                  <Text style={estilos.quando}>{quandoNaLista(m.em, agora)}</Text>
                </View>
                <TrechoAchado texto={m.texto} busca={q} linhas={2} />
              </View>
            </Toque>
          ))}
          {mensagens.length >= ACHADAS ? <SoAsMaisNovas /> : null}
        </>
      ) : null}
      <View style={estilos.procurar}>
        {nada ? (
          <Text style={estilos.textoDoVazio} accessibilityLiveRegion="polite">
            Nada com “{q}” nas suas conversas.
          </Text>
        ) : null}
        {comeca ? (
          <Botao
            rotulo={`Procurar “${q.length > 18 ? `${q.slice(0, 17)}…` : q}” entre os líderes`}
            nome={`Procurar ${q} entre os líderes`}
            tipo="secundario"
            aoTocar={() => {
              nomeParaProcurar.deixar(q);
              router.navigate('/mensagens/nova');
            }}
            style={{ paddingHorizontal: esp.md }}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: esp.xxs },
  titulo: { flex: 1, fontFamily: fonte.titulo, fontSize: 24, lineHeight: 30, letterSpacing: -0.3, color: cor.texto },
  busca: { marginHorizontal: 12, marginBottom: 12 },
  demonstracao: { marginHorizontal: 12, marginBottom: 8 },
  chips: { gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  nasArquivadas: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 48, paddingHorizontal: esp.xxs },
  tituloDasArquivadas: { fontFamily: fonte.titulo, fontSize: 18, lineHeight: 24, color: cor.texto },
  arquivadas: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  iconeDasArquivadas: { width: 52, alignItems: 'center' },
  nomeDasArquivadas: { flex: 1, fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto2 },
  quantas: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.texto3 },
  vazia: {
    paddingHorizontal: 24,
    paddingVertical: 32,
    textAlign: 'center',
    fontFamily: fonte.texto,
    fontSize: 15,
    lineHeight: 22,
    color: cor.texto2,
  },
  semConversas: { gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 20 },
  convite: { fontFamily: fonte.display, fontSize: 25, lineHeight: 29, letterSpacing: -0.5, color: cor.texto },
  tituloDoVazio: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.texto },
  textoDoVazio: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  secao: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    fontFamily: fonte.titulo,
    fontSize: 16,
    lineHeight: 22,
    color: cor.texto,
  },
  achada: { flexDirection: 'row', gap: 12, minHeight: 68, paddingHorizontal: 12, paddingVertical: 10 },
  altoDaAchada: { flexDirection: 'row', gap: 8 },
  nome: { flex: 1, fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 21, color: cor.texto },
  quando: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 21, color: cor.texto3 },
  procurar: { gap: 12, alignItems: 'flex-start', paddingHorizontal: 12, paddingTop: 16 },
});
