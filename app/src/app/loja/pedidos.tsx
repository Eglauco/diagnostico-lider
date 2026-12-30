import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef, type Ref } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/cliente';
import { useExtrato, useLoja, usePedidos } from '@/api/consultas';
import type { EncontroDaLoja, Loja, MovimentoDosCreditos, PedidoDaLoja, PedidoFeito } from '@/api/tipos';
import { diaPorExtenso, faixa, faltaDoPedido, noSeuRelogio, textoDaSala } from '@/dominio/encontros';
import { numero } from '@/dominio/formatos';
import {
  creditos,
  dataDaEtapa,
  diaCurto,
  diaEMes,
  maiuscula,
  pedidoAberto,
  situacaoDoPedido,
  VALIDADE_CURTA,
} from '@/dominio/loja';
import { Botao, Chip, Falha, Texto, tocar, Toque, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Dialogo } from '@/ui/dialogo';
import { abrirFora, entrarNaSala, FolhaDaData, PorNaAgenda } from '@/ui/encontros';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { abrirItem, COR_DO_CREDITO, MiniaturaDoItem } from '@/ui/loja';
import { useColuna, useEspacoDaBarra } from '@/ui/medidas';
import { useAgora } from '@/ui/mensagens/agora';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

type Aba = 'pedidos' | 'extrato';

/** Meus pedidos e o Extrato, numa tela com duas abas (o atalho da Loja diz qual abre). `pedido`: o que o aviso apontou. */
export default function PedidosEExtrato() {
  const params = useLocalSearchParams<{ aba?: string; pedido?: string }>();
  const [aba, setAba] = useState<Aba>(params.aba === 'extrato' ? 'extrato' : 'pedidos');
  const coluna = useColuna();
  return (
    <View style={estilos.tela}>
      <Cabecalho titulo={aba === 'pedidos' ? 'Meus pedidos' : 'Extrato'} />
      <View style={[estilos.abas, coluna]} accessibilityRole="tablist">
        <Chip rotulo="Meus pedidos" icone="pedido" ativo={aba === 'pedidos'} aoTocar={() => setAba('pedidos')} />
        <Chip rotulo="Extrato" icone="extrato" ativo={aba === 'extrato'} aoTocar={() => setAba('extrato')} />
      </View>
      {aba === 'pedidos' ? <Pedidos apontado={params.pedido} /> : <Extrato />}
    </View>
  );
}

function Pedidos({ apontado }: { apontado?: string }) {
  const pedidos = usePedidos();
  const loja = useLoja();
  const agora = useAgora();
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const cartaoApontado = useRef<ComponentRef<typeof View>>(null);
  const desceu = useRef(false);
  const consultas = useQueryClient();
  const espacoDaBarra = useEspacoDaBarra();
  const coluna = useColuna();
  const [aCancelar, setACancelar] = useState<PedidoDaLoja | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const [cancelado, setCancelado] = useState<PedidoDaLoja | null>(null);
  const [apagandoEndereco, setApagandoEndereco] = useState(false);
  const [enderecoApagado, setEnderecoApagado] = useState(false);

  async function cancelar() {
    const p = aCancelar;
    if (!p) return;
    setCancelando(true);
    setFalha(null);
    try {
      const r = await api<PedidoFeito>(`/api/portal/loja/pedidos/${encodeURIComponent(p.numero)}/cancelar`, {
        metodo: 'POST',
        corpo: {},
      });
      tocar(true);
      consultas.setQueryData<PedidoDaLoja[]>(['loja', 'pedidos'], (lista) =>
        lista?.map((x) => (x.numero === p.numero ? r.pedido : x)),
      );
      consultas.setQueryData<Loja>(['loja'], (l) => (l ? { ...l, saldo: r.saldo } : l));
      void consultas.invalidateQueries({ queryKey: ['loja'] });
      setCancelado(p);
      setACancelar(null);
    } catch (e) {
      setFalha((e as Error).message || 'Não deu para cancelar agora. Confira a internet e tente de novo.');
    } finally {
      setCancelando(false);
    }
  }

  /** Uma vez só, na chegada: o pedido que o aviso apontou fica no alto. */
  function descerAteOApontado() {
    const dentro = rolagem.current?.getInnerViewRef();
    if (desceu.current || !dentro) return;
    desceu.current = true;
    cartaoApontado.current?.measureLayout(dentro, (_x, y) =>
      rolagem.current?.scrollTo({ y: Math.max(0, y - esp.sm), animated: true }),
    );
  }

  async function apagarEndereco() {
    setApagandoEndereco(true);
    try {
      await api('/api/portal/loja/endereco', { metodo: 'DELETE' });
      consultas.setQueryData<Loja>(['loja'], (l) => (l ? { ...l, endereco: null } : l));
      setEnderecoApagado(true);
    } finally {
      setApagandoEndereco(false);
    }
  }

  if (pedidos.isError && !pedidos.data)
    return (
      <Falha
        mensagem={(pedidos.error as Error)?.message || 'Não deu para abrir os seus pedidos. Confira a conexão.'}
        aoTentar={() => void pedidos.refetch()}
      />
    );
  if (!pedidos.data) return <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />;

  const lista = pedidos.data;
  const abertos = lista.filter(pedidoAberto);
  const fechados = lista.filter((p) => !pedidoAberto(p));
  const l = loja.data;
  const maisBarato = l?.itens.reduce<number | null>((m, i) => (m === null || i.preco < m ? i.preco : m), null);
  const cartao = (p: PedidoDaLoja) => (
    <CartaoDoPedido
      key={p.numero}
      ref={p.numero === apontado ? cartaoApontado : undefined}
      pedido={p}
      loja={l}
      agora={agora}
      apontado={p.numero === apontado}
      aoMedir={p.numero === apontado ? descerAteOApontado : undefined}
      aoCancelar={() => setACancelar(p)}
    />
  );
  return (
    <ScrollView
      ref={rolagem}
      contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: espacoDaBarra }]}
      refreshControl={
        <RefreshControl
          refreshing={pedidos.isRefetching}
          onRefresh={() => void pedidos.refetch()}
          tintColor={cor.texto}
          colors={[cor.destaque]}
          progressBackgroundColor={cor.camada2}
        />
      }
    >
      <Texto>
        Acompanhe cada pedido até a entrega. Enquanto ele não avança, dá para cancelar, e os créditos voltam na hora.
      </Texto>
      {cancelado ? (
        <View style={estilos.recado} role="status">
          <Icone nome="devolver" tamanho={20} cor={cor.sucesso} />
          <View style={{ flex: 1 }}>
            <Texto variante="corpoForte">Pedido {cancelado.numero} cancelado.</Texto>
            <Texto>Os {creditos(cancelado.preco)} voltaram para o seu saldo.</Texto>
          </View>
        </View>
      ) : null}
      {!lista.length ? (
        <Vazio
          icone="pedido"
          titulo="Você ainda não fez nenhum pedido"
          texto={
            l && maisBarato !== null && maisBarato !== undefined
              ? l.saldo >= maisBarato
                ? 'Seu saldo já alcança itens da Loja.'
                : `Seu saldo é de ${creditos(l.saldo)}. O primeiro item da Loja custa ${creditos(maisBarato)}.`
              : 'Seus pedidos aparecem aqui assim que você pedir o primeiro item.'
          }
          acao={<Botao rotulo="Ver a Loja" tipo="secundario" aoTocar={() => router.navigate('/loja')} />}
        />
      ) : null}
      {abertos.length ? <Grupo titulo="Em andamento">{abertos.map(cartao)}</Grupo> : null}
      {fechados.length ? <Grupo titulo="Concluídos e cancelados">{fechados.map(cartao)}</Grupo> : null}
      {l?.endereco ? (
        <View style={estilos.cartao}>
          <Texto variante="corpoForte">Endereço guardado</Texto>
          <Texto>
            {l.endereco.rua}, {l.endereco.numero} · {l.endereco.cidade}/{l.endereco.uf}. Ele vem preenchido nos próximos
            pedidos de itens físicos.
          </Texto>
          <Botao
            rotulo="Apagar o endereço guardado"
            tipo="fantasma"
            icone="lixeira"
            carregando={apagandoEndereco}
            aoTocar={() => void apagarEndereco()}
          />
        </View>
      ) : enderecoApagado ? (
        <Texto role="status">Endereço apagado. Os pedidos em andamento continuam com o endereço deles.</Texto>
      ) : null}
      <Texto variante="legenda">
        O endereço vai só para quem entrega e é apagado 90 dias depois da entrega, a menos que você peça para guardar.
        Nenhuma empresa vê os seus pedidos.
      </Texto>
      <Dialogo
        aberto={!!aCancelar}
        titulo={`Cancelar o pedido ${aCancelar?.numero ?? ''}?`}
        texto={
          aCancelar
            ? `${aCancelar.nome}. Os ${creditos(aCancelar.preco)} voltam para o seu saldo na hora, ${aCancelar.encontro ? 'e a sua vaga fica para outra pessoa.' : 'e você pode pedir de novo quando quiser.'}`
            : ''
        }
        sim={cancelando ? 'Cancelando…' : 'Cancelar o pedido'}
        nao="Manter o pedido"
        perigo
        carregando={cancelando}
        erro={falha}
        aoConfirmar={() => void cancelar()}
        aoFechar={() => {
          setACancelar(null);
          setFalha(null);
        }}
      />
    </ScrollView>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: esp.sm }}>
      <Texto variante="fileira" accessibilityRole="header">
        {titulo}
      </Texto>
      {children}
    </View>
  );
}

function iconeDoPedido(p: PedidoDaLoja): NomeDoIcone {
  if (p.situacao === 'cancelado' || p.situacao === 'recusado') return 'devolver';
  if (!pedidoAberto(p) || (p.encontro && !p.reservado)) return 'check';
  return p.etapas[p.etapa] === 'A caminho' ? 'caminhao' : 'relogio';
}

function CartaoDoPedido({
  ref,
  pedido: p,
  loja: l,
  agora,
  apontado,
  aoMedir,
  aoCancelar,
}: {
  ref?: Ref<ComponentRef<typeof View>>;
  pedido: PedidoDaLoja;
  loja?: Loja;
  agora: number;
  apontado: boolean;
  aoMedir?: () => void;
  aoCancelar: () => void;
}) {
  const aberto = pedidoAberto(p);
  const devolvido = p.situacao === 'cancelado' || p.situacao === 'recusado';
  const garantido = !!p.encontro && !p.reservado;
  const item = l?.itens.find((i) => i.id === p.item);
  return (
    <View ref={ref} onLayout={aoMedir} style={[estilos.cartao, apontado && estilos.apontado]}>
      <View style={estilos.topoDoPedido}>
        <Toque
          accessibilityRole="link"
          accessibilityLabel={`${p.nome}. Pedido ${p.numero}, de ${diaEMes(p.feitoEm)}`}
          disabled={!item}
          onPress={() => abrirItem(p.item!)}
          style={estilos.nomeDoPedido}
        >
          <View style={{ width: 60 }}>
            <MiniaturaDoItem item={item ?? { fotos: [], icone: p.icone }} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Texto variante="corpoForte">{p.nome}</Texto>
            <Texto variante="legenda">
              Pedido {p.numero} · {diaEMes(p.feitoEm)}
              {p.exemplar ? ` · exemplar nº ${p.exemplar}` : ''}
            </Texto>
          </View>
        </Toque>
        <View style={estilos.custo} accessible accessibilityLabel={`Custou ${creditos(p.preco)}`}>
          <Text style={[estilos.valorDoCusto, devolvido && estilos.riscado]}>−{numero(p.preco)}</Text>
          <Texto variante="mini">créditos</Texto>
        </View>
      </View>
      <View style={estilos.situacao}>
        <Icone
          nome={iconeDoPedido(p)}
          tamanho={18}
          cor={devolvido ? cor.texto2 : aberto && !garantido ? COR_DO_CREDITO : cor.sucesso}
        />
        <Texto style={{ flex: 1, color: garantido ? cor.sucesso : cor.texto }}>{situacaoDoPedido(p)}</Texto>
      </View>
      {p.motivo && devolvido ? <Texto variante="legenda">Motivo da equipe: {p.motivo}</Texto> : null}
      {p.detalhe && !p.encontro ? <Texto variante="legenda">{p.detalhe}</Texto> : null}
      {p.encontro ? (
        <EncontroDoPedido pedido={p} encontro={p.encontro} agora={agora} />
      ) : aberto && p.etapas.length > 1 ? (
        <View style={estilos.etapas} accessibilityLabel={`Etapa ${p.etapa + 1} de ${p.etapas.length}`}>
          {p.etapas.map((e, i) => {
            const feita = i <= p.etapa;
            const data = dataDaEtapa(p, i);
            return (
              <View key={e} style={estilos.etapa}>
                <View style={estilos.trilho} aria-hidden>
                  <View style={[estilos.marco, feita && estilos.marcoFeito, i === p.etapa && estilos.marcoAtual]}>
                    {feita && i < p.etapa ? <Icone nome="check" tamanho={10} cor={cor.sobreDestaque} negrito /> : null}
                  </View>
                  {i < p.etapas.length - 1 ? <View style={[estilos.linha, i < p.etapa && estilos.linhaFeita]} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: i < p.etapas.length - 1 ? esp.sm : 0 }}>
                  <Text style={[estilos.nomeDaEtapa, !feita && { color: cor.texto3 }]}>{e}</Text>
                  {data ? <Texto variante="mini">{data}</Texto> : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {p.link ? (
        <Botao
          rotulo={`Abrir ${p.nome}`}
          icone="play"
          tipo="secundario"
          aoTocar={() => abrirFora(p.link!, 'Não deu para abrir agora. O link também está no seu e-mail.')}
          cheio
        />
      ) : null}
      {p.reservado && aberto ? (
        <Texto variante="legenda">
          Os {creditos(p.preco)} estão reservados até a equipe confirmar. Se não der, eles voltam na hora.
        </Texto>
      ) : null}
      {p.rastreio && aberto ? (
        <View style={estilos.rastreio}>
          <Texto variante="legenda">Código de rastreio</Texto>
          <Text selectable style={estilos.codigo}>
            {p.rastreio}
          </Text>
        </View>
      ) : null}
      {p.podeCancelar ? (
        <View style={{ gap: esp.xs }}>
          <Botao rotulo="Cancelar pedido" nome={`Cancelar o pedido ${p.numero}`} tipo="fantasma" aoTocar={aoCancelar} />
          {p.encontro && !p.encontro.antes ? (
            <Texto variante="legenda" style={{ textAlign: 'center' }}>
              Dá para cancelar até {diaEMes(p.encontro.cancelaAte)}.
            </Texto>
          ) : null}
        </View>
      ) : p.encontro ? (
        <View style={{ gap: esp.xs }}>
          <Texto variante="legenda">
            O prazo para cancelar acabou em {diaEMes(p.encontro.cancelaAte)}. Aconteceu alguma coisa?
          </Texto>
          <Botao rotulo="Falar com o Suporte" icone="suporte" tipo="fantasma" aoTocar={() => router.push('/suporte')} />
        </View>
      ) : aberto && !p.link && p.etapa > 0 ? (
        <Texto variante="legenda">Este pedido já passou da etapa em que dá para cancelar.</Texto>
      ) : null}
    </View>
  );
}

/** O encontro ao vivo troca a linha do tempo pela data, com quanto falta, a sala (de um dia antes até o fim) e a agenda. */
function EncontroDoPedido({
  pedido: p,
  encontro: e,
  agora,
}: {
  pedido: PedidoDaLoja;
  encontro: EncontroDaLoja;
  agora: number;
}) {
  const daqui = noSeuRelogio(e.inicio);
  return (
    <>
      <View style={estilos.encontro}>
        <FolhaDaData data={e.inicio} />
        <View style={{ flex: 1, gap: 1 }}>
          <Texto variante="corpoForte">{maiuscula(diaPorExtenso(e.inicio))}</Texto>
          <Texto>
            {faixa(e.inicio, e.fim)}
            {daqui ? ` (${daqui})` : ''}
          </Texto>
          <Text style={estilos.falta}>{faltaDoPedido(p, e, agora)}</Text>
        </View>
      </View>
      {e.antes ? (
        <View style={estilos.mudou}>
          <Icone nome="calendario" tamanho={20} cor={COR_DO_CREDITO} />
          <Texto style={{ flex: 1 }}>
            <Text style={estilos.forte}>A data mudou.</Text> Antes era {e.antes}. Se a nova não servir, dá para cancelar
            até a hora do encontro.
          </Texto>
        </View>
      ) : null}
      {e.levar ? <Texto>Você quer levar: “{e.levar}”</Texto> : null}
      {e.sala ? (
        <Botao
          rotulo="Entrar na sala"
          icone="videochamada"
          tipo="destaque"
          aoTocar={() => entrarNaSala(e.sala!)}
          cheio
        />
      ) : (
        <Texto variante="legenda">{textoDaSala(p, e)}</Texto>
      )}
      {p.reservado ? null : <PorNaAgenda encontro={e} />}
    </>
  );
}

type Filtro = 'tudo' | 'ganhos' | 'trocas';

const MES_E_ANO = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' });

function iconeDoMovimento(m: MovimentoDosCreditos): NomeDoIcone {
  if (m.tipo === 'boas-vindas') return 'presente';
  if (m.tipo === 'troca') return 'pedido';
  if (m.tipo === 'devolucao') return 'devolver';
  if (m.tipo === 'ajuste') return 'ajustes';
  if (/certificado/i.test(m.titulo)) return 'certificado';
  if (/avalia/i.test(m.titulo)) return 'avaliacoes';
  return 'aulas';
}

function Extrato() {
  const extrato = useExtrato();
  const loja = useLoja();
  const espacoDaBarra = useEspacoDaBarra();
  const coluna = useColuna();
  const [filtro, setFiltro] = useState<Filtro>('tudo');

  if (extrato.isError && !extrato.data)
    return (
      <Falha
        mensagem={(extrato.error as Error)?.message || 'Não deu para abrir o extrato. Confira a conexão.'}
        aoTentar={() => void extrato.refetch()}
      />
    );
  if (!extrato.data) return <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />;

  const lista = extrato.data.movimentos.filter((m) =>
    filtro === 'tudo'
      ? true
      : filtro === 'ganhos'
        ? m.tipo === 'ganho' || m.tipo === 'boas-vindas' || (m.tipo === 'ajuste' && m.valor > 0)
        : m.tipo === 'troca' || m.tipo === 'devolucao',
  );
  const meses: { titulo: string; total: number; lista: MovimentoDosCreditos[] }[] = [];
  for (const m of lista) {
    const t = MES_E_ANO.format(new Date(m.quando));
    const titulo = t.charAt(0).toLocaleUpperCase('pt-BR') + t.slice(1);
    let g = meses.at(-1);
    if (!g || g.titulo !== titulo) meses.push((g = { titulo, total: 0, lista: [] }));
    g.lista.push(m);
    g.total += m.valor;
  }
  const l = loja.data;
  return (
    <ScrollView
      contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: espacoDaBarra }]}
      refreshControl={
        <RefreshControl
          refreshing={extrato.isRefetching}
          onRefresh={() => void extrato.refetch()}
          tintColor={cor.texto}
          colors={[cor.destaque]}
          progressBackgroundColor={cor.camada2}
        />
      }
    >
      <Texto>
        Tudo o que entrou e saiu dos seus créditos. Cada 10 pontos do ranking viram 1 crédito. {VALIDADE_CURTA}
      </Texto>
      <View style={estilos.numeros}>
        <Numero rotulo="Disponível para usar" valor={numero(extrato.data.saldo)} destaque />
        {l ? <Numero rotulo="Reservado em pedidos" valor={numero(l.reservado)} /> : null}
        {l ? <Numero rotulo={`Ganhos em ${l.mes}`} valor={`+${numero(l.noMes)}`} /> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: esp.xs }}>
        <Chip rotulo="Tudo" ativo={filtro === 'tudo'} aoTocar={() => setFiltro('tudo')} />
        <Chip rotulo="Ganhos" ativo={filtro === 'ganhos'} aoTocar={() => setFiltro('ganhos')} />
        <Chip rotulo="Pedidos" ativo={filtro === 'trocas'} aoTocar={() => setFiltro('trocas')} />
      </ScrollView>
      {!meses.length ? (
        <Vazio
          icone={filtro === 'trocas' ? 'pedido' : 'creditos'}
          titulo={filtro === 'trocas' ? 'Nenhum pedido ainda' : 'Nenhum crédito ainda'}
          texto={
            filtro === 'trocas'
              ? 'Seus pedidos aparecem aqui assim que você pedir o primeiro item.'
              : 'Seus créditos aparecem aqui a partir da primeira aula concluída.'
          }
          acao={
            <Botao
              rotulo={filtro === 'trocas' ? 'Ver a Loja' : 'Escolher uma aula'}
              tipo="secundario"
              aoTocar={() => router.navigate(filtro === 'trocas' ? '/loja' : '/')}
            />
          }
        />
      ) : (
        meses.map((g) => (
          <View key={g.titulo} style={{ gap: esp.xs }}>
            <View style={estilos.cabecaDoMes}>
              <Texto variante="fileira" accessibilityRole="header">
                {g.titulo}
              </Texto>
              <Texto variante="legenda">
                {g.total < 0 ? '−' : '+'}
                {numero(Math.abs(g.total))}
              </Texto>
            </View>
            {g.lista.map((m) => (
              <View key={m.id} style={estilos.movimento}>
                <View style={estilos.iconeDoMovimento}>
                  <Icone nome={iconeDoMovimento(m)} tamanho={18} cor={cor.texto2} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Texto variante="corpoForte" numberOfLines={2}>
                    {m.titulo}
                  </Texto>
                  <Texto variante="legenda" numberOfLines={2}>
                    {m.detalhe ? `${m.detalhe} · ` : ''}
                    {diaCurto(m.quando)}
                  </Texto>
                </View>
                <Text style={[estilos.valor, m.valor > 0 && { color: COR_DO_CREDITO }]}>
                  {m.valor < 0 ? '−' : '+'}
                  {numero(Math.abs(m.valor))}
                </Text>
              </View>
            ))}
          </View>
        ))
      )}
    </ScrollView>
  );
}

function Numero({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <View style={estilos.numero}>
      <Texto variante="mini">{rotulo}</Texto>
      <Text style={[estilos.valorDoNumero, destaque && { color: COR_DO_CREDITO }]}>{valor}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  abas: { flexDirection: 'row', gap: esp.xs, paddingHorizontal: MARGEM, paddingBottom: esp.sm },
  conteudo: { gap: esp.lg, paddingHorizontal: MARGEM },
  recado: {
    flexDirection: 'row',
    gap: esp.sm,
    padding: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
  cartao: { gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.camada },
  apontado: { borderWidth: 1.5, borderColor: cor.destaque },
  topoDoPedido: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
  nomeDoPedido: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm, minHeight: 48 },
  encontro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    padding: 10,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
  falta: { fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 21, color: cor.texto },
  mudou: {
    flexDirection: 'row',
    gap: esp.sm,
    padding: esp.sm,
    borderRadius: raio.campo,
    borderWidth: 1,
    borderColor: 'rgba(242, 193, 78, 0.4)',
  },
  forte: { fontFamily: fonte.textoNegrito, color: cor.texto },
  custo: { alignItems: 'flex-end' },
  valorDoCusto: { fontFamily: fonte.textoNegrito, fontSize: 16, color: cor.texto, fontVariant: ['tabular-nums'] },
  riscado: { textDecorationLine: 'line-through', color: cor.texto3 },
  situacao: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.xs },
  etapas: { paddingTop: esp.xs },
  etapa: { flexDirection: 'row', gap: esp.sm },
  trilho: { alignItems: 'center', width: 18 },
  marco: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: cor.linhaForte,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  marcoFeito: { backgroundColor: cor.destaque, borderColor: cor.destaque },
  marcoAtual: { backgroundColor: cor.fundo, borderWidth: 4 },
  linha: { flex: 1, width: 2, backgroundColor: cor.linha, marginVertical: 2 },
  linhaFeita: { backgroundColor: cor.destaque },
  nomeDaEtapa: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.texto },
  rastreio: { gap: 2, padding: esp.sm, borderRadius: raio.campo, backgroundColor: cor.camada2 },
  codigo: { fontFamily: fonte.textoNegrito, fontSize: 16, letterSpacing: 1, color: cor.texto },
  numeros: { flexDirection: 'row', gap: esp.xs },
  numero: { flex: 1, gap: 2, padding: esp.sm, borderRadius: raio.campo, backgroundColor: cor.camada },
  valorDoNumero: { fontFamily: fonte.titulo, fontSize: 22, color: cor.texto, fontVariant: ['tabular-nums'] },
  cabecaDoMes: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  movimento: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    paddingVertical: esp.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: cor.linha,
  },
  iconeDoMovimento: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.camada2,
  },
  valor: { fontFamily: fonte.textoNegrito, fontSize: 16, color: cor.texto, fontVariant: ['tabular-nums'] },
});
