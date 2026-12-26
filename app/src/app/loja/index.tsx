import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { api } from '@/api/cliente';
import { useLoja } from '@/api/consultas';
import { useSessao } from '@/api/sessao';
import type { ItemDaLoja, Loja } from '@/api/tipos';
import { numero } from '@/dominio/formatos';
import { contaDaMeta, creditos, escada, lojaFechada, prazoDe, textoDaEscada } from '@/dominio/loja';
import { soMentor } from '@/dominio/perguntas';
import { BarraDeProgresso, BotaoDeIcone, Botao, Falha, Texto, Toque, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Folha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { abrirItem, CartaoDoItem, COR_DO_CREDITO, Escada, MiniaturaDoItem } from '@/ui/loja';
import { useEspacoDaBarra, useMedidas } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/**
 * A Loja: o saldo de créditos (que vêm do estudo e não vencem), a escada até cada item, a meta e o catálogo. Os
 * créditos não são dinheiro: o que o líder faz aqui é um pedido.
 */
export default function PaginaDaLoja() {
  const loja = useLoja();
  const doMentor = soMentor(useSessao().pessoa);
  const l = loja.data;
  const espacoDaBarra = useEspacoDaBarra();
  const { tablet, deitado } = useMedidas();
  // Com o tablet deitado, a meta (ou o aviso de que a Loja está fechada) fica ao lado do saldo.
  const ladoALado = tablet && deitado;
  const [comoFunciona, setComoFunciona] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void loja.refetch();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  return (
    <View style={estilos.tela}>
      <Cabecalho
        titulo="Loja"
        acao={<BotaoDeIcone icone="info" rotulo="Como a Loja funciona" aoTocar={() => setComoFunciona(true)} />}
      />
      {doMentor ? (
        <Vazio
          icone="loja"
          titulo="A Loja é dos líderes"
          texto="Quem faz pedidos são os líderes, com os créditos que juntam estudando."
        />
      ) : loja.isError && !l ? (
        <Falha
          mensagem={(loja.error as Error)?.message || 'Não deu para abrir a Loja. Confira a conexão.'}
          aoTentar={() => void loja.refetch()}
        />
      ) : !l ? (
        <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
      ) : (
        <ScrollView
          contentContainerStyle={[estilos.conteudo, { paddingBottom: espacoDaBarra }]}
          refreshControl={
            <RefreshControl
              refreshing={loja.isRefetching}
              onRefresh={() => void loja.refetch()}
              tintColor={cor.texto}
              colors={[cor.destaque]}
              progressBackgroundColor={cor.camada2}
            />
          }
        >
          <Texto>
            Use seus créditos em tempo com os mentores, aulas e livros. Eles vêm do seu estudo e não vencem.
          </Texto>
          <View style={ladoALado ? estilos.ladoALado : estilos.umEmbaixoDoOutro}>
            <View style={ladoALado && { flex: 3 }}>
              <Saldo loja={l} />
            </View>
            <View style={ladoALado && { flex: 2 }}>
              <Meta loja={l} />
              <Fechada loja={l} />
            </View>
          </View>
          <Catalogo loja={l} />
        </ScrollView>
      )}
      {l ? <ComoFunciona aberta={comoFunciona} aoFechar={() => setComoFunciona(false)} /> : null}
    </View>
  );
}

function Saldo({ loja: l }: { loja: Loja }) {
  return (
    <View style={estilos.saldo}>
      <Text style={estilos.rotuloDoSaldo}>Seu saldo</Text>
      <View
        style={estilos.linhaDoSaldo}
        accessible
        accessibilityLabel={`Seu saldo: ${creditos(l.saldo)}. Mais ${l.noMes} em ${l.mes}.`}
      >
        <Icone nome="creditos" tamanho={32} cor={COR_DO_CREDITO} cheio />
        <Text style={estilos.numeroDoSaldo}>{numero(l.saldo)}</Text>
        <Text style={estilos.unidade}>{l.saldo === 1 ? 'crédito' : 'créditos'}</Text>
      </View>
      <View style={estilos.fatos}>
        <Texto variante="legenda">
          +{numero(l.noMes)} em {l.mes}
        </Texto>
        {l.reservado ? <Texto variante="legenda">· {numero(l.reservado)} reservados em pedidos</Texto> : null}
        <Texto variante="legenda">· Seus créditos não vencem</Texto>
      </View>
      {l.boasVindas ? (
        <View style={estilos.boasVindas}>
          <Icone nome="novidade" tamanho={20} cor={COR_DO_CREDITO} />
          <Texto style={{ flex: 1 }}>
            Boas-vindas à Loja! Você ganhou {creditos(l.boasVindas.valor)} por concluir o seu primeiro conteúdo.
          </Texto>
        </View>
      ) : null}
      <Escada itens={l.itens} saldo={l.saldo} />
      <Texto>{textoDaEscada(l.itens, l.saldo)}</Texto>
      <Texto variante="legenda">Cada conteúdo concluído vale 10 créditos, e cada certificado, mais 15.</Texto>
      <View style={estilos.atalhos}>
        <Toque
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/loja/pedidos', params: { aba: 'pedidos' } })}
          style={estilos.atalho}
        >
          <Icone nome="pedido" tamanho={22} cor={cor.texto} />
          <View style={{ flex: 1 }}>
            <Text style={estilos.nomeDoAtalho}>Meus pedidos</Text>
            {l.emAndamento ? <Texto variante="legenda">{numero(l.emAndamento)} em andamento</Texto> : null}
          </View>
        </Toque>
        <Toque
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/loja/pedidos', params: { aba: 'extrato' } })}
          style={estilos.atalho}
        >
          <Icone nome="extrato" tamanho={22} cor={cor.texto} />
          <Text style={[estilos.nomeDoAtalho, { flex: 1 }]}>Extrato</Text>
        </Toque>
      </View>
    </View>
  );
}

function Meta({ loja: l }: { loja: Loja }) {
  const consultas = useQueryClient();
  const [salvando, setSalvando] = useState(false);
  const fechada = !!lojaFechada(l);
  const meta = l.itens.find((i) => i.id === l.meta) ?? null;

  async function fixar(item: string | null) {
    setSalvando(true);
    try {
      await api('/api/portal/loja/meta', { metodo: 'PUT', corpo: { item } });
      consultas.setQueryData<Loja>(['loja'], (atual) => (atual ? { ...atual, meta: item } : atual));
    } finally {
      setSalvando(false);
    }
  }

  if (fechada) return null;
  if (meta) {
    const conta = contaDaMeta(meta, l.saldo, l.porSemana);
    return (
      <View style={estilos.cartao}>
        <Texto variante="fileira" accessibilityRole="header">
          Minha meta
        </Texto>
        <Toque accessibilityRole="link" onPress={() => abrirItem(meta.id)} style={estilos.linhaDaMeta}>
          <View style={{ width: 96 }}>
            <MiniaturaDoItem item={meta} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Texto variante="corpoForte" numberOfLines={2}>
              {meta.nome}
            </Texto>
            <Texto variante="legenda">{creditos(meta.preco)}</Texto>
          </View>
        </Toque>
        <BarraDeProgresso fracao={conta.juntou / meta.preco} />
        <Texto variante="corpoForte">{conta.titulo}</Texto>
        <Texto variante="legenda">{conta.prazo}</Texto>
        <Botao rotulo="Tirar a meta" tipo="fantasma" carregando={salvando} aoTocar={() => void fixar(null)} />
      </View>
    );
  }
  const sugestao = escada(l.itens).find((i) => i.preco > l.saldo && !i.bloqueio) ?? null;
  return (
    <View style={estilos.cartao}>
      <Texto variante="fileira" accessibilityRole="header">
        Escolha uma meta
      </Texto>
      <Texto>Fixe um item e veja aqui quanto falta e em quanto tempo você chega lá, no seu ritmo.</Texto>
      {sugestao ? (
        <>
          <Toque accessibilityRole="link" onPress={() => abrirItem(sugestao.id)} style={estilos.linhaDaMeta}>
            <View style={{ width: 96 }}>
              <MiniaturaDoItem item={sugestao} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Texto variante="legenda">Sugestão</Texto>
              <Texto variante="corpoForte" numberOfLines={2}>
                {sugestao.nome}
              </Texto>
              <Texto variante="legenda">{prazoDe(sugestao, l.saldo, l.porSemana)}</Texto>
            </View>
          </Toque>
          <Botao
            rotulo="Fixar como meta"
            icone="alvo"
            tipo="secundario"
            carregando={salvando}
            aoTocar={() => void fixar(sugestao.id)}
          />
        </>
      ) : null}
    </View>
  );
}

function Fechada({ loja: l }: { loja: Loja }) {
  const f = lojaFechada(l);
  if (!f) return null;
  return (
    <View style={[estilos.cartao, estilos.fechada]} role="status">
      <Icone nome="relogio" tamanho={24} cor={cor.texto} />
      <Texto variante="subtitulo">{f.titulo}</Texto>
      <Texto>{f.texto}</Texto>
    </View>
  );
}

function Catalogo({ loja: l }: { loja: Loja }) {
  const { width } = useWindowDimensions();
  const colunas = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const linhas: ItemDaLoja[][] = [];
  for (let i = 0; i < l.itens.length; i += colunas) linhas.push(l.itens.slice(i, i + colunas));
  return (
    <View style={{ gap: esp.md }}>
      <Texto variante="fileira" accessibilityRole="header">
        Catálogo · {l.itens.length} {l.itens.length === 1 ? 'item' : 'itens'}
      </Texto>
      {linhas.map((linha, i) => (
        <View key={i} style={estilos.linhaDoCatalogo}>
          {linha.map((item) => (
            <CartaoDoItem key={item.id} item={item} saldo={l.saldo} />
          ))}
          {Array.from({ length: colunas - linha.length }, (_, j) => (
            <View key={`vazio-${j}`} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

function ComoFunciona({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const { height } = useWindowDimensions();
  const perguntas: [string, string][] = [
    [
      'Por que eu não consigo fazer um pedido?',
      'Os pedidos abrem depois que o regulamento da Loja sair. Até lá, seus créditos continuam juntando e não vencem. As contas da equipe veem a Loja só para consulta.',
    ],
    [
      'Como eu ganho créditos?',
      'Estudando. Os créditos vêm dos pontos do ranking: cada 10 pontos viram 1 crédito. Os pontos do ranking recomeçam todo mês; os créditos ficam com você.',
    ],
    [
      'Meus créditos vencem?',
      'Não. Eles ficam com você enquanto a sua conta existir. Os créditos não têm valor em dinheiro e não podem ser passados para outra pessoa.',
    ],
    [
      'Quanto tempo demora para chegar?',
      'O prazo aparece no item antes de você pedir: os digitais abrem na hora, as vagas com os mentores têm data marcada e os itens pelo correio chegam em até 10 dias úteis depois do envio.',
    ],
    [
      'Posso cancelar um pedido?',
      'Pode, até o pedido entrar em separação ou até 2 dias antes de um encontro, e os créditos voltam na hora. Os itens que abrem na hora não têm cancelamento.',
    ],
  ];
  return (
    <Folha aberta={aberta} titulo="Como a Loja funciona" aoFechar={aoFechar}>
      <ScrollView style={{ maxHeight: height * 0.7 }} contentContainerStyle={{ gap: esp.md, padding: esp.xs }}>
        {perguntas.map(([p, r]) => (
          <View key={p} style={{ gap: esp.xxs }}>
            <Texto variante="corpoForte">{p}</Texto>
            <Texto>{r}</Texto>
          </View>
        ))}
        <Botao rotulo="Entendi" aoTocar={aoFechar} cheio />
      </ScrollView>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { gap: esp.lg, paddingHorizontal: MARGEM },
  umEmbaixoDoOutro: { gap: esp.lg },
  ladoALado: { flexDirection: 'row', gap: esp.sm },
  saldo: { flexGrow: 1, gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.camada },
  rotuloDoSaldo: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.texto2 },
  linhaDoSaldo: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  numeroDoSaldo: {
    fontFamily: fonte.display,
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -1,
    color: cor.texto,
    fontVariant: ['tabular-nums'],
  },
  unidade: { fontFamily: fonte.titulo, fontSize: 18, color: cor.texto2, alignSelf: 'flex-end', marginBottom: 6 },
  fatos: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.xxs },
  boasVindas: {
    flexDirection: 'row',
    gap: esp.sm,
    padding: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
  atalhos: { flexDirection: 'row', gap: esp.xs, marginTop: esp.xs },
  atalho: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 56,
    paddingHorizontal: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
  nomeDoAtalho: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
  cartao: { flexGrow: 1, gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.camada },
  linhaDaMeta: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  fechada: { justifyContent: 'center', borderWidth: 1, borderColor: cor.linhaForte, backgroundColor: cor.abeto },
  linhaDoCatalogo: { flexDirection: 'row', gap: esp.sm },
});
