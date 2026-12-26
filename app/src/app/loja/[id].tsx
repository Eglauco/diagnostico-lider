import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { api } from '@/api/cliente';
import { useLoja } from '@/api/consultas';
import type { ItemDaLoja, Loja } from '@/api/tipos';
import { numero } from '@/dominio/formatos';
import { creditos, escada, fotoGrandeDaLoja, iconeDoItem, lojaFechada, prazoDe, restamPoucos } from '@/dominio/loja';
import { Botao, Falha, Texto, tocar, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Icone } from '@/ui/icones';
import { CartaoDoItem, COR_DO_CREDITO } from '@/ui/loja';
import { ConfirmarPedido } from '@/ui/pedido';
import { useEspacoDaBarra, useMedidas } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/** Com o tablet deitado, a parte da largura que fica com as fotos: o nome, o preço e o pedido vão ao lado. */
const PARTE_DAS_FOTOS = 0.55;

/** A página de um item da Loja: as fotos, o preço e o seu saldo, o botão do pedido e os detalhes da entrega. */
export default function ItemDaLojaPagina() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const loja = useLoja();
  const l = loja.data;
  const item = l?.itens.find((i) => i.id === id) ?? null;
  return (
    <View style={estilos.tela}>
      {loja.isError && !l ? (
        <>
          <Cabecalho titulo="Loja" />
          <Falha
            mensagem={(loja.error as Error)?.message || 'Não deu para abrir o item. Confira a conexão.'}
            aoTentar={() => void loja.refetch()}
          />
        </>
      ) : !l ? (
        <>
          <Cabecalho titulo="Loja" />
          <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
        </>
      ) : !item ? (
        <>
          <Cabecalho titulo="Loja" />
          <Vazio
            icone="loja"
            titulo="Item não encontrado"
            texto="Não achamos esse item. Ele pode ter saído do catálogo."
            acao={<Botao rotulo="Ver a Loja" tipo="secundario" aoTocar={() => router.navigate('/loja')} />}
          />
        </>
      ) : (
        <Item item={item} loja={l} />
      )}
    </View>
  );
}

function Item({ item: it, loja: l }: { item: ItemDaLoja; loja: Loja }) {
  const consultas = useQueryClient();
  const espacoDaBarra = useEspacoDaBarra();
  const { largura, tablet, deitado } = useMedidas();
  const ladoALado = tablet && deitado;
  const larguraDaFoto = ladoALado
    ? Math.round((largura - MARGEM * 2 - esp.lg) * PARTE_DAS_FOTOS)
    : largura - MARGEM * 2;
  const emLinha = [estilos.bloco, ladoALado && estilos.ladoALado];
  const aoLado = [estilos.bloco, ladoALado && estilos.aoLado];
  const [pedindo, setPedindo] = useState(false);
  const [salvando, setSalvando] = useState<'meta' | 'aviso' | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const fechada = lojaFechada(l);
  const bloqueio = it.bloqueio;
  const alcanca = l.saldo >= it.preco;
  const eMeta = l.meta === it.id;
  const avisando = l.avisos.includes(it.id);
  const podePedir = !bloqueio && alcanca && l.trocas.ligadas;
  const podeAvisar = bloqueio?.situacao === 'esgotado' || bloqueio?.situacao === 'em-breve';
  const perto = escada(l.itens)
    .filter((i) => i.id !== it.id)
    .sort((a, b) => Math.abs(a.preco - l.saldo) - Math.abs(b.preco - l.saldo))
    .slice(0, 4);

  async function fixarMeta() {
    setSalvando('meta');
    setErro(null);
    const novo = eMeta ? null : it.id;
    try {
      await api('/api/portal/loja/meta', { metodo: 'PUT', corpo: { item: novo } });
      tocar();
      consultas.setQueryData<Loja>(['loja'], (atual) => (atual ? { ...atual, meta: novo } : atual));
    } catch (e) {
      setErro((e as Error).message || 'Não deu para guardar agora. Tente de novo.');
    } finally {
      setSalvando(null);
    }
  }

  async function avisar() {
    setSalvando('aviso');
    setErro(null);
    const ligado = !avisando;
    try {
      await api(`/api/portal/loja/avisos/${encodeURIComponent(it.id)}`, { metodo: 'PUT', corpo: { ligado } });
      tocar();
      consultas.setQueryData<Loja>(['loja'], (atual) =>
        atual
          ? { ...atual, avisos: ligado ? [...atual.avisos, it.id] : atual.avisos.filter((a) => a !== it.id) }
          : atual,
      );
    } catch (e) {
      setErro((e as Error).message || 'Não deu para guardar agora. Tente de novo.');
    } finally {
      setSalvando(null);
    }
  }

  const detalhes: [string, string | null][] = [
    ['Quando chega', it.quando],
    ['Quem entrega', it.quem],
    ['Limite', it.limite],
    [
      'Edição limitada',
      it.edicao
        ? `${numero(it.edicao.total)} exemplares ${it.edicao.periodo}${restamPoucos(it.edicao) ? `; restam ${it.edicao.restam}` : ''}`
        : null,
    ],
    ['Se mudar de ideia', it.cancelamento],
  ];
  return (
    <>
      <Cabecalho titulo={it.nome} />
      <ScrollView contentContainerStyle={[estilos.conteudo, { paddingBottom: espacoDaBarra }]}>
        <View style={emLinha}>
          {/* Girou o tablet: as fotos mudam de tamanho e voltam para a primeira. */}
          <Galeria key={larguraDaFoto} item={it} largura={larguraDaFoto} />
          <View style={aoLado}>
            <View style={estilos.cabeca}>
              {it.novo ? (
                <View style={estilos.novo}>
                  <Text style={estilos.textoDoNovo}>Novo</Text>
                </View>
              ) : null}
              <Texto variante="display" accessibilityRole="header">
                {it.nome}
              </Texto>
              <Texto>{it.resumo}</Texto>
              <View style={estilos.preco}>
                <Icone nome="creditos" tamanho={24} cor={COR_DO_CREDITO} cheio />
                <Text style={estilos.textoDoPreco}>{creditos(it.preco)}</Text>
              </View>
              {it.edicao && restamPoucos(it.edicao) ? (
                <Texto variante="corpoForte" style={{ color: COR_DO_CREDITO }}>
                  Restam {it.edicao.restam} dos {it.edicao.total} exemplares{' '}
                  {it.edicao.periodo === 'por trimestre' ? 'deste trimestre' : 'deste ano'}
                </Texto>
              ) : null}
              <Texto variante="legenda">
                Seu saldo: {creditos(l.saldo)}
                {alcanca && !bloqueio ? ` · depois do pedido, ${numero(l.saldo - it.preco)}` : ''}
              </Texto>
            </View>

            {bloqueio ? (
              <View style={estilos.bloqueio} role="status">
                <Texto variante="corpoForte">
                  {fechada && bloqueio.situacao === 'consulta' ? fechada.titulo : bloqueio.titulo}
                </Texto>
                <Texto>{fechada && bloqueio.situacao === 'consulta' ? fechada.texto : bloqueio.texto}</Texto>
              </View>
            ) : !alcanca ? (
              <View style={estilos.bloqueio}>
                <Texto variante="corpoForte">Ainda não dá para pedir</Texto>
                <Texto>{prazoDe(it, l.saldo, l.porSemana)}</Texto>
              </View>
            ) : null}

            {podePedir || podeAvisar || !fechada || erro ? (
              <View style={estilos.botoes}>
                {podePedir ? (
                  <Botao
                    rotulo={`Usar ${creditos(it.preco)}`}
                    icone="creditos"
                    aoTocar={() => setPedindo(true)}
                    cheio
                  />
                ) : null}
                {podeAvisar && bloqueio ? (
                  <Botao
                    rotulo={
                      avisando
                        ? 'Vamos avisar você'
                        : bloqueio.situacao === 'esgotado'
                          ? 'Avise-me quando voltar'
                          : 'Avise-me quando abrir'
                    }
                    icone="sino"
                    tipo={avisando ? 'fantasma' : 'secundario'}
                    carregando={salvando === 'aviso'}
                    aoTocar={() => void avisar()}
                    cheio
                  />
                ) : null}
                {fechada ? null : (
                  <>
                    <Botao
                      rotulo={eMeta ? 'Tirar da minha meta' : 'Fixar como minha meta'}
                      icone="alvo"
                      tipo={eMeta ? 'fantasma' : 'secundario'}
                      carregando={salvando === 'meta'}
                      aoTocar={() => void fixarMeta()}
                      cheio
                    />
                    <Texto variante="legenda" style={{ textAlign: 'center' }}>
                      {eMeta
                        ? 'Esta é a sua meta.'
                        : l.meta
                          ? 'Fixar este item substitui a sua meta atual.'
                          : 'A meta aparece no topo da Loja, com quanto falta.'}
                    </Texto>
                  </>
                )}
                {erro ? (
                  <Text style={estilos.erro} role="alert">
                    {erro}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>

        <View style={emLinha}>
          <View style={[estilos.secao, ladoALado && { width: larguraDaFoto }]}>
            <Texto variante="fileira" accessibilityRole="header">
              O que você recebe
            </Texto>
            {it.recebe.map((r) => (
              <View key={r} style={estilos.recebe}>
                <Icone nome="check" tamanho={18} cor={cor.sucesso} />
                <Texto style={{ flex: 1 }}>{r}</Texto>
              </View>
            ))}
          </View>

          <View style={aoLado}>
            {it.opcoes.length ? (
              <View style={estilos.secao}>
                <Texto variante="fileira" accessibilityRole="header">
                  {it.etapas[0]?.startsWith('Horário') ? 'Horários abertos' : 'Próximas turmas'}
                </Texto>
                {it.opcoes.map((o) => (
                  <View key={o.id} style={estilos.opcao}>
                    <Icone nome="calendario" tamanho={18} cor={cor.texto2} />
                    <View style={{ flex: 1 }}>
                      <Texto variante="corpoForte">{o.rotulo}</Texto>
                      {o.detalhe || o.restam ? (
                        <Texto variante="legenda">
                          {[o.detalhe, o.restam ? `Restam ${o.restam} ${o.restam === 1 ? 'vaga' : 'vagas'}` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </Texto>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={estilos.secao}>
              {detalhes
                .filter(([, v]) => v)
                .map(([rotulo, valor]) => (
                  <View key={rotulo} style={estilos.detalhe}>
                    <Texto variante="legenda">{rotulo}</Texto>
                    <Texto style={{ color: cor.texto }}>{valor}</Texto>
                  </View>
                ))}
            </View>
          </View>
        </View>

        {perto.length ? (
          <View style={estilos.secao}>
            <Texto variante="fileira" accessibilityRole="header">
              Perto do seu saldo
            </Texto>
            <View style={estilos.perto}>
              {perto.map((p) => (
                <View key={p.id} style={{ width: tablet ? '23.5%' : '47%' }}>
                  <CartaoDoItem item={p} saldo={l.saldo} />
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
      <ConfirmarPedido item={it} loja={l} aberto={pedindo} aoFechar={() => setPedindo(false)} />
    </>
  );
}

/** As fotos do item (4:3), uma por página, com os pontos embaixo; sem foto, o ícone do item. */
function Galeria({ item, largura }: { item: ItemDaLoja; largura: number }) {
  const [atual, setAtual] = useState(0);
  if (!item.fotos.length) {
    return (
      <View style={[estilos.semFoto, { width: largura, height: (largura * 3) / 4 }]}>
        <Icone nome={iconeDoItem(item.icone)} tamanho={64} cor={cor.texto2} />
      </View>
    );
  }
  const aoRolar = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setAtual(Math.round(e.nativeEvent.contentOffset.x / largura));
  return (
    <View style={{ gap: esp.xs }}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={aoRolar}
        onScroll={aoRolar}
        scrollEventThrottle={64}
        style={{ width: largura, borderRadius: raio.folha }}
        accessibilityLabel={`Fotos do item, ${item.fotos.length}`}
      >
        {item.fotos.map((f) => (
          <Image
            key={f.src}
            source={{ uri: fotoGrandeDaLoja(f) }}
            placeholder={{ uri: f.src }}
            style={{ width: largura, height: (largura * 3) / 4 }}
            contentFit="cover"
            accessibilityLabel={f.legenda}
            transition={150}
          />
        ))}
      </ScrollView>
      {item.fotos.length > 1 ? (
        <View style={estilos.pontos} aria-hidden>
          {item.fotos.map((f, i) => (
            <View key={f.src} style={[estilos.ponto, i === atual && estilos.pontoAtual]} />
          ))}
        </View>
      ) : null}
      {item.fotos[atual]?.legenda ? (
        <Texto variante="legenda" style={{ textAlign: 'center' }}>
          {item.fotos[atual].legenda}
        </Texto>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { gap: esp.lg, paddingHorizontal: MARGEM },
  bloco: { gap: esp.lg },
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start' },
  aoLado: { flex: 1 },
  semFoto: { alignItems: 'center', justifyContent: 'center', borderRadius: raio.folha, backgroundColor: cor.camada2 },
  pontos: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  ponto: { width: 6, height: 6, borderRadius: 3, backgroundColor: cor.linhaForte },
  pontoAtual: { width: 18, backgroundColor: cor.texto },
  cabeca: { gap: esp.xs },
  novo: {
    alignSelf: 'flex-start',
    paddingHorizontal: esp.xs,
    paddingVertical: 2,
    borderRadius: raio.pilula,
    backgroundColor: cor.destaque,
  },
  textoDoNovo: { fontFamily: fonte.textoNegrito, fontSize: 12, color: cor.sobreDestaque },
  preco: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, marginTop: esp.xs },
  textoDoPreco: { fontFamily: fonte.titulo, fontSize: 22, color: cor.texto },
  bloqueio: {
    gap: esp.xxs,
    padding: esp.md,
    borderRadius: raio.campo,
    borderWidth: 1,
    borderColor: cor.linhaForte,
    backgroundColor: cor.abeto,
  },
  botoes: { gap: esp.xs },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.erro, textAlign: 'center' },
  secao: { gap: esp.sm },
  recebe: { flexDirection: 'row', gap: esp.sm, alignItems: 'flex-start' },
  opcao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    padding: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  detalhe: {
    gap: 2,
    paddingVertical: esp.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: cor.linha,
  },
  perto: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.sm, justifyContent: 'space-between' },
});
