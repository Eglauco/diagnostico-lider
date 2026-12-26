import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErroDaApi } from '@/api/cliente';
import {
  apagarPost,
  apagarResposta,
  foiDenunciado,
  reagirAoPost,
  reagirAResposta,
  responder,
  seguirPost,
  useDenunciados,
} from '@/api/comunidade';
import { useCatalogo, useInicioDaComunidade, usePost } from '@/api/consultas';
import { convidarParaOPush } from '@/api/push';
import type { Post, Resposta } from '@/api/tipos';
import { contar, LIMITE_DA_RESPOSTA, MINIMO_DA_RESPOSTA, primeiroNomeDe } from '@/dominio/comunidade';
import { BotaoDeIcone, Botao, Falha, Texto, tocar, Toque, Vazio } from '@/ui/base';
import { DialogoDeBloqueio, type AlvoParaBloquear } from '@/ui/bloquear';
import { Cabecalho, voltar } from '@/ui/cabecalho';
import { FolhaDeDenuncia, recadoDaDenuncia, type AlvoParaDenunciar } from '@/ui/denunciar';
import { Dialogo } from '@/ui/dialogo';
import { Folha, type ItemDaFolha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { useColuna } from '@/ui/medidas';
import { mandarParaQuemEscreveu } from '@/ui/mensagens/entradas';
import { useMensagensNoAr } from '@/ui/mensagens/icone';
import { BotaoDeReacao, CartaoDoPost, LinhaDoAutor, RecadoDeDenuncia } from '@/ui/post';
import { SobeComOTeclado } from '@/ui/rolagem';
import { cor, esp, fonte, MARGEM, noPeDaTela, raio } from '@/ui/tema';

/** A quem você está respondendo: a resposta tocada e o fio (a resposta de cima) em que a sua vai entrar. */
interface Alvo {
  fio: Resposta;
  para: Resposta;
}

type Menu = { tipo: 'post' } | { tipo: 'resposta'; resposta: Resposta };
type Exclusao = { tipo: 'post' } | { tipo: 'resposta'; id: string };

/** A conversa inteira: o post, as respostas em dois níveis e o campo de responder, preso em cima do teclado. */
export default function Conversa() {
  const { id, publicado, resposta } = useLocalSearchParams<{ id: string; publicado?: string; resposta?: string }>();
  const consulta = usePost(id);
  const post = consulta.data;
  const inicio = useInicioDaComunidade().data;
  const denunciados = useDenunciados((s) => s.itens);
  const [graves, setGraves] = useState<Record<string, boolean>>({});

  const naoExiste =
    consulta.error instanceof ErroDaApi && (consulta.error.status === 404 || consulta.error.status === 403);
  return (
    <View style={estilos.tela}>
      {consulta.isError && !post ? (
        <>
          <Cabecalho titulo="Conversa" />
          {naoExiste ? (
            <Vazio
              icone="conversa"
              titulo="Esta conversa não está mais aqui"
              texto="Quem escreveu pode ter apagado, ou ela saiu depois de uma denúncia."
              acao={<Botao rotulo="Voltar ao mural" tipo="secundario" aoTocar={() => router.navigate('/comunidade')} />}
            />
          ) : (
            <Falha
              mensagem={(consulta.error as Error)?.message || 'Não deu para abrir a conversa. Confira a conexão.'}
              aoTentar={() => void consulta.refetch()}
            />
          )}
        </>
      ) : !post ? (
        <>
          <Cabecalho titulo="Conversa" />
          <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
        </>
      ) : foiDenunciado(denunciados, 'post', post.id) ? (
        <>
          <Cabecalho titulo="Conversa" />
          <RecadoDeDenuncia texto={recadoDaDenuncia('post', !!graves[post.id])} />
        </>
      ) : (
        <ConversaAberta
          post={post}
          atualizando={consulta.isRefetching}
          aoAtualizar={() => void consulta.refetch()}
          somenteLeitura={!!inicio?.somenteLeitura}
          aceitou={!!inicio?.aceitouRegras}
          graves={graves}
          publicado={publicado === '1'}
          pedida={resposta}
          aoDenunciar={(alvo, grave) => setGraves((g) => ({ ...g, [alvo.id]: grave }))}
        />
      )}
    </View>
  );
}

function ConversaAberta({
  post,
  atualizando,
  aoAtualizar,
  somenteLeitura,
  aceitou,
  graves,
  publicado,
  pedida,
  aoDenunciar,
}: {
  post: Post;
  atualizando: boolean;
  aoAtualizar: () => void;
  somenteLeitura: boolean;
  aceitou: boolean;
  graves: Record<string, boolean>;
  publicado: boolean;
  /** A resposta que o link pediu: a conversa desce até ela, com a borda acesa. */
  pedida?: string;
  aoDenunciar: (alvo: AlvoParaDenunciar, grave: boolean) => void;
}) {
  const consultas = useQueryClient();
  const { titulo } = useCatalogo();
  const pe = noPeDaTela(useSafeAreaInsets().bottom, esp.sm);
  const coluna = useColuna();
  const denunciados = useDenunciados((s) => s.itens);
  const [agora] = useState(Date.now);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [denunciar, setDenunciar] = useState<AlvoParaDenunciar | null>(null);
  const [bloqueio, setBloqueio] = useState<AlvoParaBloquear | null>(null);
  const [exclusao, setExclusao] = useState<Exclusao | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [erroDaExclusao, setErroDaExclusao] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erroDoEnvio, setErroDoEnvio] = useState<string | null>(null);
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const conteudo = useRef<ComponentRef<typeof View>>(null);
  const respostaPedida = useRef<ComponentRef<typeof View>>(null);
  const desceu = useRef(false);
  const podeEscrever = !somenteLeitura && aceitou;
  const comMensagens = useMensagensNoAr() && !somenteLeitura;

  /** Uma vez só, na chegada: a resposta pedida fica no alto, com um respiro. */
  function descerAteAPedida() {
    if (desceu.current || !respostaPedida.current || !conteudo.current) return;
    desceu.current = true;
    respostaPedida.current.measureLayout(
      conteudo.current,
      (_x, y) => rolagem.current?.scrollTo({ y: Math.max(0, y - esp.md), animated: false }),
      () => undefined,
    );
  }

  function responderA(fio: Resposta, para: Resposta) {
    setAlvo({ fio, para });
    // No segundo nível, a sua entra no mesmo fio: o @nome diz a quem ela responde.
    if (fio.id !== para.id && para.autor) setTexto((t) => (t.trim() ? t : `@${primeiroNomeDe(para.autor!.nome)} `));
    campo.current?.focus();
  }

  async function enviar() {
    const limpo = texto.trim();
    if (limpo.length < MINIMO_DA_RESPOSTA || enviando) return;
    setEnviando(true);
    setErroDoEnvio(null);
    try {
      await responder(consultas, post.id, limpo, alvo?.para.id ?? null);
      tocar(true);
      setTexto('');
      setAlvo(null);
      campo.current?.blur();
      convidarParaOPush('comunidade', 1200);
      if (!alvo) setTimeout(() => rolagem.current?.scrollToEnd({ animated: true }), 300);
    } catch (e) {
      setErroDoEnvio((e as Error).message || 'Não deu para enviar agora. Confira a internet e tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  async function excluir() {
    if (!exclusao) return;
    setExcluindo(true);
    setErroDaExclusao(null);
    try {
      if (exclusao.tipo === 'post') {
        await apagarPost(consultas, post.id);
        setExclusao(null);
        voltar();
      } else {
        await apagarResposta(consultas, post.id, exclusao.id);
        setExclusao(null);
      }
    } catch (e) {
      setErroDaExclusao((e as Error).message || 'Não deu para excluir agora. Tente de novo.');
    } finally {
      setExcluindo(false);
    }
  }

  function itemDeBloquear(autor: AlvoParaBloquear): ItemDaFolha {
    return {
      chave: 'bloquear',
      rotulo: `Bloquear ${primeiroNomeDe(autor.nome)}`,
      icone: 'bloquear',
      perigo: true,
      aoTocar: () => setBloqueio({ codigo: autor.codigo, nome: autor.nome }),
    };
  }

  const itensDoMenu: ItemDaFolha[] = !menu
    ? []
    : menu.tipo === 'post'
      ? [
          {
            chave: 'seguir',
            rotulo: post.seguindo ? 'Deixar de seguir a conversa' : 'Seguir a conversa',
            icone: 'sino',
            aoTocar: () => void seguirPost(consultas, post.id, !post.seguindo).catch((e: Error) => setErro(e.message)),
          },
          ...(post.seu
            ? [
                {
                  chave: 'excluir',
                  rotulo: 'Excluir a conversa',
                  icone: 'lixeira' as const,
                  perigo: true,
                  aoTocar: () => setExclusao({ tipo: 'post' }),
                },
              ]
            : post.tipo !== 'ritual' && !somenteLeitura
              ? [
                  ...(comMensagens ? mandarParaQuemEscreveu(post.autor, post.id) : []),
                  {
                    chave: 'denunciar',
                    rotulo: 'Denunciar o post',
                    icone: 'denunciar' as const,
                    perigo: true,
                    aoTocar: () => setDenunciar({ tipo: 'post', id: post.id }),
                  },
                  ...(post.autor ? [itemDeBloquear(post.autor)] : []),
                ]
              : []),
        ]
      : menu.resposta.sua
        ? [
            {
              chave: 'excluir',
              rotulo: 'Excluir a resposta',
              icone: 'lixeira',
              perigo: true,
              aoTocar: () => setExclusao({ tipo: 'resposta', id: menu.resposta.id }),
            },
          ]
        : [
            ...(comMensagens ? mandarParaQuemEscreveu(menu.resposta.autor, post.id) : []),
            {
              chave: 'denunciar',
              rotulo: 'Denunciar a resposta',
              icone: 'denunciar',
              perigo: true,
              aoTocar: () => setDenunciar({ tipo: 'resposta', id: menu.resposta.id }),
            },
            ...(menu.resposta.autor && !somenteLeitura ? [itemDeBloquear(menu.resposta.autor)] : []),
          ];

  const umaResposta = (r: Resposta, fio: Resposta, nivel: 1 | 2) =>
    foiDenunciado(denunciados, 'resposta', r.id) ? (
      <RecadoDeDenuncia key={r.id} texto={recadoDaDenuncia('resposta', !!graves[r.id])} />
    ) : (
      <View
        key={r.id}
        ref={r.id === pedida ? respostaPedida : undefined}
        onLayout={r.id === pedida ? descerAteAPedida : undefined}
        style={[estilos.resposta, nivel === 2 && estilos.respostaDoFio, r.id === pedida && estilos.pedida]}
      >
        <View style={estilos.topoDaResposta}>
          <LinhaDoAutor autor={r.autor} criadoEm={r.criadoEm} agora={agora} tamanho={nivel === 1 ? 36 : 32} />
          {somenteLeitura ? null : (
            <BotaoDeIcone
              icone="reticencias"
              rotulo="Mais ações da resposta"
              aoTocar={() => setMenu({ tipo: 'resposta', resposta: r })}
            />
          )}
        </View>
        <Text style={estilos.textoDaResposta} selectable>
          {r.texto}
        </Text>
        <View style={estilos.acoes}>
          <BotaoDeReacao
            rotulo="Ajudou"
            icone="curtir"
            total={r.ajudou}
            ativo={r.reagiu}
            aoTocar={
              podeEscrever
                ? () => void reagirAResposta(consultas, post.id, r, !r.reagiu).catch((e: Error) => setErro(e.message))
                : undefined
            }
          />
          {podeEscrever ? (
            <Toque accessibilityRole="button" onPress={() => responderA(fio, r)} style={estilos.acao}>
              <Icone nome="conversa" tamanho={18} cor={cor.texto2} />
              <Text style={estilos.rotuloDaAcao}>Responder</Text>
            </Toque>
          ) : null}
        </View>
      </View>
    );

  const limpo = texto.trim();
  const nomeDoAlvo = alvo?.para.autor ? primeiroNomeDe(alvo.para.autor.nome) : null;
  return (
    <SobeComOTeclado style={{ flex: 1 }} barra={pe - esp.sm}>
      <Cabecalho
        titulo={post.tipo === 'ritual' ? 'Pergunta de segunda' : 'Conversa'}
        acao={
          <BotaoDeIcone icone="reticencias" rotulo="Mais ações da conversa" aoTocar={() => setMenu({ tipo: 'post' })} />
        }
      />
      <ScrollView
        ref={rolagem}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={atualizando}
            onRefresh={aoAtualizar}
            tintColor={cor.texto}
            colors={[cor.destaque]}
            progressBackgroundColor={cor.camada2}
          />
        }
      >
        <View ref={conteudo} style={[estilos.conteudo, coluna]}>
          {publicado ? (
            <View style={estilos.publicado} role="status">
              <Icone nome="check" tamanho={20} cor={cor.sucesso} />
              <Texto style={{ flex: 1 }}>
                Publicado. Só os líderes e mentores desta comunidade e a equipe que cuida dela veem.
              </Texto>
            </View>
          ) : null}
          <CartaoDoPost
            post={post}
            agora={agora}
            conteudo={titulo(post.conteudo)}
            somenteLeitura={!podeEscrever}
            aoReagir={() => void reagirAoPost(consultas, post, !post.reagiu).catch((e: Error) => setErro(e.message))}
            completo
          />
          {post.conteudo && titulo(post.conteudo) ? (
            <Botao
              rotulo="Ver o conteúdo"
              icone="play"
              tipo="secundario"
              aoTocar={() => router.push({ pathname: '/conteudo/[id]', params: { id: post.conteudo! } })}
              style={{ marginHorizontal: MARGEM }}
            />
          ) : null}
          {erro ? (
            <Text style={[estilos.erro, { paddingHorizontal: MARGEM }]} role="alert">
              {erro}
            </Text>
          ) : null}
          <Texto variante="fileira" accessibilityRole="header" style={{ paddingHorizontal: MARGEM }}>
            {post.respostas ? contar(post.respostas, 'resposta', 'respostas') : 'Respostas'}
          </Texto>
          {post.lista.length ? (
            <View style={{ gap: esp.xs }}>
              {post.lista.map((r) => (
                <View key={r.id} style={{ gap: 2 }}>
                  {umaResposta(r, r, 1)}
                  {r.respostas.map((filha) => umaResposta(filha, r, 2))}
                </View>
              ))}
            </View>
          ) : (
            <Texto style={{ paddingHorizontal: MARGEM }}>
              Ninguém respondeu ainda.{podeEscrever ? ' Que tal ser a primeira resposta?' : ''}
            </Texto>
          )}
        </View>
      </ScrollView>

      {somenteLeitura ? null : !aceitou ? (
        <View style={[estilos.campoDeResposta, { paddingBottom: pe }]}>
          <Botao
            rotulo="Entrar na comunidade para responder"
            tipo="secundario"
            aoTocar={() => router.navigate('/comunidade')}
            cheio
          />
        </View>
      ) : (
        <View style={[estilos.campoDeResposta, { paddingBottom: pe }]}>
          {alvo && nomeDoAlvo ? (
            <View style={estilos.respondendo}>
              <Text style={estilos.textoDoRespondendo} numberOfLines={1}>
                Respondendo a {nomeDoAlvo}
              </Text>
              <BotaoDeIcone
                icone="fechar"
                rotulo="Não responder a ninguém em especial"
                tamanho={18}
                aoTocar={() => setAlvo(null)}
              />
            </View>
          ) : null}
          {erroDoEnvio ? (
            <Text style={estilos.erro} role="alert">
              {erroDoEnvio}
            </Text>
          ) : null}
          <View style={estilos.linhaDoCampo}>
            <TextInput
              ref={campo}
              value={texto}
              onChangeText={(t) => setTexto(t.slice(0, LIMITE_DA_RESPOSTA))}
              placeholder={nomeDoAlvo ? `Responder a ${nomeDoAlvo}…` : 'Adicionar uma resposta…'}
              accessibilityLabel={nomeDoAlvo ? `Responder a ${nomeDoAlvo}` : 'Adicionar uma resposta'}
              placeholderTextColor={cor.texto3}
              selectionColor={cor.destaque}
              multiline
              maxLength={LIMITE_DA_RESPOSTA}
              style={estilos.campo}
              textAlignVertical="top"
            />
            <BotaoDeIcone
              icone="enviar"
              rotulo={enviando ? 'Enviando…' : 'Responder'}
              cheio
              corDoIcone={limpo.length >= MINIMO_DA_RESPOSTA ? cor.destaque : cor.texto3}
              aoTocar={limpo.length >= MINIMO_DA_RESPOSTA && !enviando ? () => void enviar() : undefined}
            />
          </View>
          {texto.length > LIMITE_DA_RESPOSTA - 200 ? (
            <Text style={estilos.contador}>
              {texto.length >= LIMITE_DA_RESPOSTA
                ? 'Você chegou ao limite de 2.000 caracteres'
                : `Ainda cabem ${LIMITE_DA_RESPOSTA - texto.length} caracteres`}
            </Text>
          ) : null}
        </View>
      )}

      <Folha aberta={!!menu} itens={itensDoMenu} aoFechar={() => setMenu(null)} />
      <FolhaDeDenuncia alvo={denunciar} aoFechar={() => setDenunciar(null)} aoDenunciar={aoDenunciar} />
      <DialogoDeBloqueio
        alvo={bloqueio}
        aoFechar={() => setBloqueio(null)}
        aoBloquear={(b) => {
          // Quem você bloqueou escreveu a conversa: ela some para você, então a tela volta.
          if (post.autor?.codigo === b.codigo) voltar();
        }}
      />
      <Dialogo
        aberto={!!exclusao}
        titulo={exclusao?.tipo === 'post' ? 'Excluir a sua conversa?' : 'Excluir a sua resposta?'}
        texto={
          exclusao?.tipo === 'post'
            ? 'Ela some do mural e das páginas dos conteúdos para todos, com as respostas dos colegas. Não dá para desfazer.'
            : 'Ela some da conversa para todos. Não dá para desfazer.'
        }
        sim={exclusao?.tipo === 'post' ? 'Excluir a conversa' : 'Excluir a resposta'}
        nao={exclusao?.tipo === 'post' ? 'Manter a conversa' : 'Manter a resposta'}
        perigo
        carregando={excluindo}
        erro={erroDaExclusao}
        aoConfirmar={() => void excluir()}
        aoFechar={() => {
          setExclusao(null);
          setErroDaExclusao(null);
        }}
      />
    </SobeComOTeclado>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { gap: esp.md, paddingBottom: esp.xl },
  resposta: { gap: esp.xs, paddingHorizontal: MARGEM, paddingTop: esp.xs, backgroundColor: cor.camada },
  respostaDoFio: {
    marginLeft: MARGEM + esp.md,
    borderLeftWidth: 2,
    borderLeftColor: cor.linhaForte,
    backgroundColor: 'transparent',
  },
  pedida: { borderWidth: 1.5, borderColor: cor.destaque, borderRadius: raio.campo, paddingBottom: esp.xxs },
  topoDaResposta: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  textoDaResposta: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, marginLeft: -esp.xs },
  acao: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, minHeight: 48, paddingHorizontal: esp.xs },
  rotuloDaAcao: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.texto2 },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.erro },
  campoDeResposta: {
    gap: esp.xxs,
    paddingTop: esp.xs,
    paddingHorizontal: MARGEM,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: cor.linhaForte,
    backgroundColor: cor.camada,
  },
  respondendo: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  textoDoRespondendo: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 13, color: cor.texto2 },
  linhaDoCampo: { flexDirection: 'row', alignItems: 'flex-end', gap: esp.xs },
  campo: {
    flex: 1,
    minHeight: 48,
    maxHeight: 140,
    paddingHorizontal: esp.sm,
    paddingVertical: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
    color: cor.texto,
    fontFamily: fonte.texto,
    fontSize: 16,
    lineHeight: 22,
  },
  contador: { fontFamily: fonte.texto, fontSize: 12, color: cor.texto3 },
  publicado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    marginHorizontal: MARGEM,
    marginTop: esp.xs,
    padding: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
});
