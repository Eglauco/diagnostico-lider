import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import {
  deixarRecado,
  falhaDe,
  passarParaAEquipe,
  salvarAvisoPorEmail,
  tirarDenunciada,
  useAvisoPorEmail,
  useFilaDoMentor,
  useRecado,
} from '@/api/perguntas';
import { useSessao } from '@/api/sessao';
import type { AvisoPorEmail, ItemDaFila, PerguntaNaFila, SituacaoDaFila } from '@/api/tipos';
import { nomeEmPartes } from '@/dominio/catalogo';
import { recadoDaDenuncia } from '@/dominio/comunidade';
import { contagem, numero } from '@/dominio/formatos';
import {
  AVISOS_POR_EMAIL,
  chaveDoItem,
  conteudoEAula,
  diaDaResposta,
  mentorDe,
  pontoDoVideo,
  temNaFila,
} from '@/dominio/perguntas';
import { Botao, BotaoDeIcone, Chip, Falha, Texto, Toque, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Dialogo } from '@/ui/dialogo';
import { Escolha } from '@/ui/escolha';
import { Folha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { useColuna, useEspacoDaBarra } from '@/ui/medidas';
import { MaisDaPergunta, MenuDaPergunta, type PerguntaTocada } from '@/ui/menu-da-pergunta';
import { Opcoes } from '@/ui/opcoes';
import { PerguntaDoLider, Pilula, QuemRespondeu, Recado } from '@/ui/perguntas';
import { CartaoDoPush } from '@/ui/push';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/** O aviso levou a uma pergunta que saiu da lista (as mesmas frases do site). */
const A_PERGUNTA_SAIU =
  'A pergunta desse aviso não está mais aqui. Quem perguntou pode ter excluído, ou ela foi passada para a equipe.';
const A_RESPOSTA_SAIU = 'A resposta desse aviso não está mais aqui.';

/**
 * A tela do mentor: as dúvidas dos líderes nas aulas dos conteúdos que ele ensina, as respondidas (para corrigir) e
 * quando ele recebe os e-mails. O aviso de uma pergunta abre aqui, com ela no alto. A mesma do site
 * (/portal-lider/mentor); a resposta se escreve numa tela própria (mentor/responder.tsx).
 */
export default function PerguntasDasAulas() {
  const { pessoa } = useSessao();
  if (!mentorDe(pessoa)) {
    return (
      <View style={estilos.tela}>
        <Cabecalho titulo="Perguntas das aulas" />
        <Vazio
          icone="conversa"
          titulo="Esta tela é dos mentores"
          texto="As perguntas que você fez, com as respostas, ficam em Minhas perguntas."
          acao={<Botao rotulo="Ver as minhas perguntas" aoTocar={() => router.replace('/minhas-perguntas')} />}
        />
      </View>
    );
  }
  return <TelaDoMentor />;
}

function TelaDoMentor() {
  const parametros = useLocalSearchParams<{
    pergunta?: string;
    resposta?: string;
    conteudo?: string;
    avisos?: string;
  }>();
  const consultas = useQueryClient();
  const espacoDaBarra = useEspacoDaBarra();
  const coluna = useColuna();
  const recado = useRecado((r) => r.recado);
  const [agora] = useState(Date.now);
  const [situacao, setSituacao] = useState<SituacaoDaFila>(parametros.resposta ? 'respondidas' : 'abertas');
  const [conteudo, setConteudo] = useState<string | null>(parametros.conteudo ?? null);
  const [escolhendo, setEscolhendo] = useState(false);
  const [emails, setEmails] = useState(!!parametros.avisos);
  const [passar, setPassar] = useState<{ pergunta: string; conteudo: string | null; onde: string } | null>(null);
  const [passando, setPassando] = useState(false);
  const [erroAoPassar, setErroAoPassar] = useState<string | null>(null);
  const [menu, setMenu] = useState<PerguntaTocada | null>(null);
  const lista = useRef<FlatList<ItemDaFila>>(null);
  useEffect(() => () => deixarRecado(null), []);

  // O aviso pede uma pergunta ou uma resposta: ela vem primeiro, com a borda acesa. Outro aviso com a tela já aberta
  // muda o pedido: volta à aba e a todos os conteúdos, para ela aparecer.
  const pedida = parametros.pergunta ?? parametros.resposta ?? null;
  const [atendida, setAtendida] = useState(pedida);
  const inicio: SituacaoDaFila = parametros.resposta ? 'respondidas' : 'abertas';
  const [procura, setProcura] = useState<SituacaoDaFila | 'fim'>(inicio);
  const [sumiu, setSumiu] = useState(false);
  if (pedida !== atendida) {
    setAtendida(pedida);
    setProcura(inicio);
    setSumiu(false);
    setConteudo(null);
    setSituacao(inicio);
  }

  const fila = useFilaDoMentor(situacao, conteudo);
  const d = fila.data;
  // Alguém já respondeu a pergunta do aviso (o outro mentor, ou ele mesmo no site): ela está nas respondidas. Nem lá:
  // quem perguntou excluiu, ou ela foi para a equipe; a tela volta às sem resposta e diz isso.
  if (pedida && procura === situacao && d && !fila.isFetching) {
    if (temNaFila(d.itens, pedida)) {
      setProcura('fim');
    } else if (situacao === 'abertas') {
      setProcura('respondidas');
      setSituacao('respondidas');
    } else {
      setProcura('fim');
      setSumiu(true);
      setSituacao(inicio);
    }
  }
  const itens = d?.itens ?? [];
  const doPedido = pedida ? itens.filter((i) => temNaFila([i], pedida)) : [];
  const naOrdem = [...doPedido, ...itens.filter((i) => !doPedido.includes(i))];
  const conteudos = d?.conteudos ?? [];
  const escolhido = conteudos.find((c) => c.id === conteudo);

  function trocarDeAba(qual: SituacaoDaFila) {
    deixarRecado(null);
    setProcura('fim');
    setSumiu(false);
    setSituacao(qual);
  }

  /** A pergunta em que a pessoa estava saiu da lista: o recado do que aconteceu fica no alto, à vista. */
  function dizer(oQue: string) {
    deixarRecado(oQue);
    lista.current?.scrollToOffset({ offset: 0, animated: true });
  }

  async function confirmarPassagem() {
    if (!passar) return;
    setPassando(true);
    setErroAoPassar(null);
    try {
      await passarParaAEquipe(consultas, passar.conteudo, passar.pergunta);
      setPassar(null);
      dizer('Pergunta passada para a equipe da plataforma. A resposta dela chega a quem perguntou.');
    } catch (e) {
      setErroAoPassar(falhaDe(e, 'Não deu para passar agora. Confira a internet e tente de novo.'));
      void consultas.invalidateQueries({ queryKey: ['mentor'] });
    } finally {
      setPassando(false);
    }
  }

  const cabeca = (
    <View style={estilos.cabeca}>
      <Texto>
        As dúvidas dos líderes nos conteúdos que você ensina. Responda no seu tempo: a resposta fica na aula, com o seu
        nome e a sua foto.
      </Texto>
      <CartaoDoPush motivo="mentor" />
      <View style={estilos.filtros} accessibilityRole="tablist">
        <Chip
          rotulo={`Sem resposta${d?.esperando ? ` ${numero(d.esperando)}` : ''}`}
          ativo={situacao === 'abertas'}
          aoTocar={() => trocarDeAba('abertas')}
        />
        <Chip rotulo="Respondidas" ativo={situacao === 'respondidas'} aoTocar={() => trocarDeAba('respondidas')} />
      </View>
      {conteudos.length > 1 ? (
        <Toque
          accessibilityRole="button"
          accessibilityLabel={`Conteúdo: ${escolhido?.nome ?? 'todos os meus conteúdos'}. Toque para mudar`}
          onPress={() => setEscolhendo(true)}
          style={estilos.escolha}
        >
          <Icone nome="aulas" tamanho={20} cor={cor.texto2} />
          <Text style={estilos.textoDaEscolha} numberOfLines={1}>
            {escolhido?.nome ?? 'Todos os meus conteúdos'}
          </Text>
          <Icone nome="baixo" tamanho={18} cor={cor.texto3} />
        </Toque>
      ) : null}
      {recado ? <Recado texto={recado} aoFechar={() => deixarRecado(null)} /> : null}
      {sumiu ? (
        <Recado
          neutro
          texto={parametros.resposta ? A_RESPOSTA_SAIU : A_PERGUNTA_SAIU}
          aoFechar={() => setSumiu(false)}
        />
      ) : null}
    </View>
  );

  const vazio =
    d && !conteudos.length ? (
      <Vazio
        icone="aulas"
        titulo="Você ainda não está em nenhum conteúdo publicado"
        texto="Quando a equipe publicar um conteúdo seu, as perguntas das aulas chegam aqui."
      />
    ) : situacao === 'abertas' ? (
      <Vazio
        icone="check"
        titulo="Nenhuma pergunta esperando você"
        texto="Quando um líder perguntar numa aula sua, você recebe um aviso e a pergunta aparece aqui."
      />
    ) : (
      <Vazio
        icone="conversa"
        titulo="Nenhuma resposta nos últimos 90 dias"
        texto="As respostas que você publicar ficam aqui, para você corrigir."
      />
    );

  return (
    <View style={estilos.tela}>
      <Cabecalho
        titulo="Perguntas das aulas"
        acao={<BotaoDeIcone icone="ajustes" rotulo="Avisos por e-mail" aoTocar={() => setEmails(true)} />}
      />
      {fila.isError && !d ? (
        <Falha
          mensagem="Não deu para abrir as perguntas. Confira a internet e tente de novo."
          aoTentar={() => void fila.refetch()}
        />
      ) : (
        <FlatList
          ref={lista}
          data={naOrdem}
          keyExtractor={chaveDoItem}
          ListHeaderComponent={cabeca}
          renderItem={({ item }) => (
            <Item
              item={item}
              agora={agora}
              marcado={!!pedida && temNaFila([item], pedida)}
              pedida={pedida}
              aoPassar={(p) => {
                setErroAoPassar(null);
                setPassar({
                  pergunta: p.id,
                  conteudo: item.aula?.conteudo ?? null,
                  onde: conteudoEAula(item.aula),
                });
              }}
              aoMenu={setMenu}
            />
          )}
          ItemSeparatorComponent={() => <View style={{ height: esp.sm }} />}
          ListEmptyComponent={d ? vazio : <ActivityIndicator color={cor.texto} style={{ marginTop: esp.lg }} />}
          contentContainerStyle={[estilos.lista, coluna, { paddingBottom: espacoDaBarra }]}
          refreshControl={
            <RefreshControl
              refreshing={!!d && fila.isRefetching}
              onRefresh={() => void consultas.invalidateQueries({ queryKey: ['mentor'] })}
              tintColor={cor.texto}
              colors={[cor.destaque]}
              progressBackgroundColor={cor.camada2}
            />
          }
        />
      )}

      <Escolha
        aberta={escolhendo}
        rotulo="Conteúdo"
        aoFechar={() => setEscolhendo(false)}
        opcoes={[
          { chave: 'todos', rotulo: 'Todos os meus conteúdos', ativa: !conteudo, aoEscolher: () => setConteudo(null) },
          ...conteudos.map((c) => ({
            chave: c.id,
            rotulo: c.esperando ? `${c.nome} (${numero(c.esperando)})` : c.nome,
            ativa: c.id === conteudo,
            aoEscolher: () => setConteudo(c.id),
          })),
        ]}
      />
      <Dialogo
        aberto={!!passar}
        titulo="Passar para a equipe?"
        texto="A equipe da plataforma responde no seu lugar e a pergunta sai da sua lista. Bom para dúvidas de acesso, certificado ou vídeo."
        sim="Passar para a equipe"
        nao="Ficar com ela"
        carregando={passando}
        erro={erroAoPassar}
        aoConfirmar={() => void confirmarPassagem()}
        aoFechar={() => setPassar(null)}
      />
      <MenuDaPergunta
        pergunta={menu}
        aoFechar={() => setMenu(null)}
        aoDenunciar={(id, motivo) => {
          tirarDenunciada(consultas, situacao, itens.find((i) => temNaFila([i], id))?.aula?.conteudo ?? null, id);
          dizer(recadoDaDenuncia('pergunta', motivo));
        }}
      />
      <EmailsDoMentor aberta={emails} aoFechar={() => setEmails(false)} />
    </View>
  );
}

/** As perguntas de uma aula sem resposta, ou uma resposta com as perguntas que ela cobriu. */
function Item({
  item,
  agora,
  marcado,
  pedida,
  aoPassar,
  aoMenu,
}: {
  item: ItemDaFila;
  agora: number;
  marcado: boolean;
  pedida: string | null;
  aoPassar: (p: PerguntaNaFila) => void;
  aoMenu: (p: PerguntaTocada) => void;
}) {
  const r = item.resposta;
  const abrir = () =>
    router.push({
      pathname: '/mentor/responder',
      params: {
        item: chaveDoItem(item),
        conteudo: item.aula?.conteudo ?? '',
        situacao: r ? 'respondidas' : 'abertas',
        ...(marcado && pedida ? { pergunta: pedida } : {}),
      },
    });
  return (
    <View style={[estilos.cartao, marcado && { borderColor: cor.destaque }]}>
      <View style={{ gap: 2 }}>
        <Text style={estilos.conteudo} numberOfLines={1}>
          {item.aula ? nomeEmPartes(item.aula.conteudoNome)[0] : 'Sobre a plataforma'}
        </Text>
        {item.aula ? (
          <Texto variante="corpoForte">
            {item.aula.numero ? `Aula ${item.aula.numero}: ${item.aula.nome}` : item.aula.nome}
          </Texto>
        ) : null}
      </View>
      {item.particular ? <Texto variante="legenda">Particular: só quem perguntou vê a resposta.</Texto> : null}
      {item.perguntas.map((p, i) => (
        <View key={p.id} style={[{ gap: esp.xs }, i > 0 && estilos.outra]}>
          <View style={estilos.daPergunta}>
            <View style={{ flex: 1 }}>
              <PerguntaDoLider pergunta={p} agora={agora} respondida={!!r} />
            </View>
            <MaisDaPergunta aoTocar={() => aoMenu({ id: p.id })} style={estilos.mais} />
          </View>
          <View style={estilos.acoes}>
            {item.aula?.numero ? (
              <Pilula
                rotulo={p.noVideo !== null ? `Ver aos ${pontoDoVideo(p.noVideo)}` : 'Ver a aula'}
                icone="play"
                aoTocar={() =>
                  router.push({
                    pathname: '/assistir/[id]',
                    params: {
                      id: item.aula!.conteudo,
                      aula: item.aula!.id,
                      ...(p.noVideo !== null ? { em: String(p.noVideo) } : {}),
                    },
                  })
                }
              />
            ) : null}
            {r ? null : <Pilula rotulo="Passar para a equipe" icone="comunidade" aoTocar={() => aoPassar(p)} />}
          </View>
        </View>
      ))}
      {r ? (
        <View style={estilos.resposta}>
          <QuemRespondeu
            autor={r.autor}
            detalhe={`Respondeu ${diaDaResposta(r.respondidaEm, agora)}${r.editadaEm ? ' · corrigida' : ''}`}
          />
          <Text style={estilos.texto} selectable>
            {r.texto}
          </Text>
          {r.resolveu ? (
            <View style={estilos.fato}>
              <Icone nome="check" tamanho={16} cor={cor.sucesso} negrito />
              <Texto variante="legenda" style={{ color: cor.texto2 }}>
                Resolveu a dúvida de {contagem(r.resolveu, 'pessoa', 'pessoas')}
              </Texto>
            </View>
          ) : null}
          {r.podeCorrigir ? (
            <Botao rotulo="Corrigir a resposta" icone="editar" tipo="secundario" aoTocar={abrir} cheio />
          ) : null}
        </View>
      ) : (
        <Botao rotulo="Responder" icone="editar" aoTocar={abrir} cheio />
      )}
    </View>
  );
}

/** Quando chegam os e-mails das perguntas novas. O do celular fica em "Avisos no celular". */
function EmailsDoMentor({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const consultas = useQueryClient();
  const preferencia = useAvisoPorEmail(aberta);
  const [estado, setEstado] = useState<{ texto: string; erro: boolean } | null>(null);
  const [salvando, setSalvando] = useState<AvisoPorEmail | null>(null);

  async function salvar(novo: AvisoPorEmail) {
    setSalvando(novo);
    setEstado(null);
    try {
      await salvarAvisoPorEmail(consultas, novo);
      setEstado({ texto: 'Escolha salva.', erro: false });
    } catch (e) {
      setEstado({ texto: falhaDe(e, 'Não deu para salvar agora. Confira a internet e tente de novo.'), erro: true });
    } finally {
      setSalvando(null);
    }
  }

  return (
    <Folha
      aberta={aberta}
      titulo="Avisos por e-mail"
      aoFechar={() => {
        setEstado(null);
        aoFechar();
      }}
    >
      <View style={{ gap: esp.sm, paddingHorizontal: esp.md }}>
        <Texto>Quando avisar você de uma pergunta nova?</Texto>
        {preferencia.isError && !preferencia.data ? (
          <Falha
            mensagem="Não deu para abrir a sua escolha. Confira a internet e tente de novo."
            aoTentar={() => void preferencia.refetch()}
          />
        ) : !preferencia.data ? (
          <ActivityIndicator color={cor.texto} style={{ marginVertical: esp.lg }} />
        ) : (
          <Opcoes
            rotulo="Quando avisar você de uma pergunta nova?"
            opcoes={AVISOS_POR_EMAIL}
            escolha={preferencia.data.avisoPorEmail}
            salvando={salvando}
            aoEscolher={(o) => void salvar(o)}
          />
        )}
        {estado ? (
          <Text style={[estilos.estado, { color: estado.erro ? cor.erro : cor.sucesso }]} role="status">
            {estado.texto}
          </Text>
        ) : (
          <Texto variante="legenda">
            No celular, o aviso chega na hora; das 21h às 8h, ele espera a manhã seguinte.
          </Texto>
        )}
        <Toque
          accessibilityRole="link"
          onPress={() => {
            aoFechar();
            router.push('/avisos-no-celular');
          }}
          style={estilos.antes}
        >
          <Icone nome="sino" tamanho={18} cor={cor.destaque} />
          <Text style={estilos.textoDoAntes}>Avisos no celular</Text>
        </Toque>
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  lista: { padding: MARGEM, paddingTop: 0 },
  cabeca: { gap: esp.md, paddingBottom: esp.md },
  filtros: { flexDirection: 'row', gap: esp.xs },
  escolha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 52,
    paddingHorizontal: esp.sm,
    borderRadius: raio.campo,
    borderWidth: 1,
    borderColor: cor.linhaForte,
    backgroundColor: cor.camada,
  },
  textoDaEscolha: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 16, color: cor.texto },
  cartao: {
    gap: esp.md,
    padding: esp.md,
    borderRadius: raio.folha,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: cor.camada,
  },
  conteudo: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: cor.destaque },
  outra: { paddingTop: esp.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: cor.linhaForte },
  texto: { fontFamily: fonte.texto, fontSize: 16, lineHeight: 24, color: cor.texto },
  daPergunta: { flexDirection: 'row', gap: esp.xs },
  /** Na altura da primeira linha do texto. */
  mais: { marginTop: -esp.sm },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.xs },
  resposta: { gap: esp.sm, paddingLeft: esp.sm, borderLeftWidth: 2, borderLeftColor: cor.destaque },
  fato: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  antes: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
  textoDoAntes: { fontFamily: fonte.textoForte, fontSize: 14, color: cor.destaque },
  estado: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18 },
});
