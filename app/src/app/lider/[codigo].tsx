import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api, ErroDaApi } from '@/api/cliente';
import { foiDenunciado, reagirAoPost, useDenunciados } from '@/api/comunidade';
import { useCatalogo, useInicioDaComunidade, usePerfilDoLider } from '@/api/consultas';
import type { InicioDaComunidade, PerfilDoLider } from '@/api/tipos';
import { contar, fotoGrande, inicialDe, mesEAno, MOMENTOS, primeiroNomeDe, quando } from '@/dominio/comunidade';
import { Avatar } from '@/ui/avatar';
import { BotaoDeIcone, Botao, Chip, Falha, Texto, Toque, Vazio } from '@/ui/base';
import { Cabecalho, voltar } from '@/ui/cabecalho';
import { DialogoDeBloqueio, type AlvoParaBloquear } from '@/ui/bloquear';
import { FolhaDeDenuncia, recadoDaDenuncia, type AlvoParaDenunciar } from '@/ui/denunciar';
import { Folha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { abrirPost, CartaoDoPost, RecadoDeDenuncia } from '@/ui/post';
import { useEspacoDaBarra } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/**
 * O perfil de um líder na comunidade: quem ele é (sobre, temas, trajetória, certificados que ele mostra) e o que
 * escreveu. Nunca a faixa do diagnóstico, a posição no ranking, o e-mail ou o WhatsApp.
 */
export default function PerfilNaComunidade() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const consulta = usePerfilDoLider(codigo);
  const inicio = useInicioDaComunidade().data;
  const denunciados = useDenunciados((s) => s.itens);
  const p = consulta.data;
  const naoExiste =
    consulta.error instanceof ErroDaApi && (consulta.error.status === 404 || consulta.error.status === 403);

  if (foiDenunciado(denunciados, 'perfil', codigo ?? '')) {
    return (
      <View style={estilos.tela}>
        <Cabecalho titulo="Perfil" />
        <RecadoDeDenuncia texto={recadoDaDenuncia('perfil', false)} />
      </View>
    );
  }
  return (
    <View style={estilos.tela}>
      {consulta.isError && !p ? (
        <>
          <Cabecalho titulo="Perfil" />
          {naoExiste ? (
            <Vazio
              icone="perfil"
              titulo="Este perfil não está disponível"
              texto="O líder pode ter saído da comunidade, ou o perfil está em revisão."
            />
          ) : (
            <Falha
              mensagem={(consulta.error as Error)?.message || 'Não deu para abrir o perfil. Confira a conexão.'}
              aoTentar={() => void consulta.refetch()}
            />
          )}
        </>
      ) : !p ? (
        <>
          <Cabecalho titulo="Perfil" />
          <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
        </>
      ) : (
        <Perfil
          perfil={p}
          inicio={inicio}
          atualizando={consulta.isRefetching}
          aoAtualizar={() => void consulta.refetch()}
        />
      )}
    </View>
  );
}

function Perfil({
  perfil: p,
  inicio,
  atualizando,
  aoAtualizar,
}: {
  perfil: PerfilDoLider;
  inicio: InicioDaComunidade | undefined;
  atualizando: boolean;
  aoAtualizar: () => void;
}) {
  const espacoDaBarra = useEspacoDaBarra();
  const consultas = useQueryClient();
  const { titulo } = useCatalogo();
  const denunciados = useDenunciados((s) => s.itens);
  const [agora] = useState(Date.now);
  const [aba, setAba] = useState<'conversas' | 'respostas'>('conversas');
  const [menu, setMenu] = useState(false);
  const [denunciar, setDenunciar] = useState<AlvoParaDenunciar | null>(null);
  const [bloqueio, setBloqueio] = useState<AlvoParaBloquear | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const m = p.membro;
  const eu = inicio?.voce?.codigo === m.codigo;
  const podeEscrever = !!inicio?.aceitouRegras && !inicio.somenteLeitura;
  const primeiro = primeiroNomeDe(m.nome);
  const mostra = !!inicio?.meuPerfil?.mostrarCertificados;

  async function alternarCertificados() {
    const perfil = inicio?.meuPerfil;
    if (!perfil) return;
    setSalvando(true);
    setErro(null);
    try {
      const novo = await api<InicioDaComunidade>('/api/portal/comunidade/perfil', {
        metodo: 'PUT',
        corpo: { ...perfil, mostrarCertificados: !perfil.mostrarCertificados },
      });
      consultas.setQueryData(['comunidade', 'inicio'], novo);
    } catch (e) {
      setErro((e as Error).message || 'Não deu para guardar agora. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <Cabecalho
        titulo={eu ? 'Seu perfil' : primeiro}
        acao={
          eu || inicio?.somenteLeitura ? undefined : (
            <BotaoDeIcone icone="reticencias" rotulo="Mais ações do perfil" aoTocar={() => setMenu(true)} />
          )
        }
      />
      <ScrollView
        contentContainerStyle={[estilos.conteudo, { paddingBottom: espacoDaBarra }]}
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
        <View style={[estilos.capa, { backgroundColor: m.cor }]} aria-hidden />
        <View style={estilos.foto}>
          <Avatar foto={fotoGrande(m.foto) ?? m.foto} inicial={inicialDe(m.nome)} tamanho={112} fundo={m.cor} />
        </View>
        <View style={estilos.quem}>
          <Text style={estilos.nome} accessibilityRole="header">
            {m.nome}
          </Text>
          {m.linha ? <Texto>{m.linha}</Texto> : null}
          <View style={estilos.fatos}>
            {m.momento ? (
              <View style={estilos.fato}>
                <Icone nome="jornada" tamanho={16} cor={cor.texto3} />
                <Texto variante="legenda">{MOMENTOS[m.momento]}</Texto>
              </View>
            ) : null}
            {p.desde ? (
              <View style={estilos.fato}>
                <Icone nome="calendario" tamanho={16} cor={cor.texto3} />
                <Texto variante="legenda">Na comunidade desde {mesEAno(p.desde)}</Texto>
              </View>
            ) : null}
          </View>
          {eu && podeEscrever ? (
            <View style={estilos.botoes}>
              <Botao
                rotulo="Editar perfil"
                icone="editar"
                tipo="secundario"
                aoTocar={() => router.push('/perfil-na-comunidade')}
              />
              <Botao rotulo="Foto e nome" icone="camera" tipo="fantasma" aoTocar={() => router.push('/meu-perfil')} />
            </View>
          ) : null}
          {eu ? (
            <View style={estilos.fato}>
              <Icone nome="trancado" tamanho={16} cor={cor.texto3} />
              <Texto variante="legenda" style={{ flex: 1 }}>
                Nunca aparecem: a sua faixa no diagnóstico, a sua posição no ranking, o seu e-mail e o seu WhatsApp.
              </Texto>
            </View>
          ) : null}
        </View>

        {p.sobre ? (
          <Secao titulo="Sobre">
            <Texto selectable>{p.sobre}</Texto>
          </Secao>
        ) : eu && podeEscrever ? (
          <Secao titulo="Sobre">
            <Texto>
              Conte em poucas linhas como você lidera e o que está aprendendo. É o que os colegas leem primeiro.
            </Texto>
            <Botao
              rotulo="Escrever o sobre"
              icone="editar"
              tipo="fantasma"
              aoTocar={() => router.push('/perfil-na-comunidade')}
            />
          </Secao>
        ) : null}

        {p.temas.length ? (
          <Secao titulo="Pergunte-me sobre">
            <View style={estilos.temas}>
              {p.temas.map((t) => (
                <View key={t} style={estilos.tema}>
                  <Text style={estilos.textoDoTema}>{t}</Text>
                </View>
              ))}
            </View>
            {!eu && podeEscrever ? (
              <Texto variante="legenda">
                Para perguntar, escreva no mural: {primeiro} e os outros líderes da comunidade veem.
              </Texto>
            ) : null}
          </Secao>
        ) : eu && podeEscrever ? (
          <Secao titulo="Pergunte-me sobre">
            <Texto>
              Escolha até 5 temas em que você topa ajudar colegas, como &quot;Escala de turnos&quot; ou &quot;Primeira
              liderança&quot;.
            </Texto>
            <Botao
              rotulo="Escolher os temas"
              icone="mais"
              tipo="fantasma"
              aoTocar={() => router.push('/perfil-na-comunidade')}
            />
          </Secao>
        ) : null}

        {p.trajetoria.length ? (
          <Secao titulo="Trajetória">
            {p.trajetoria.map((c, i) => (
              <View key={`${c.cargo}-${c.inicio}-${i}`} style={estilos.cargo}>
                <View style={estilos.ponto} aria-hidden />
                <View style={{ flex: 1, gap: 2 }}>
                  <Texto variante="corpoForte">{c.cargo}</Texto>
                  <Texto variante="legenda">
                    {c.inicio} – {c.fim ?? 'hoje'}
                    {c.detalhe ? ` · ${c.detalhe}` : ''}
                  </Texto>
                </View>
              </View>
            ))}
          </Secao>
        ) : null}

        {eu || p.certificados?.length ? (
          <Secao titulo="Certificados do portal">
            {eu ? (
              <View style={estilos.fato}>
                <Icone nome={mostra ? 'mostrar' : 'trancado'} tamanho={16} cor={cor.texto3} />
                <Texto variante="legenda" style={{ flex: 1 }}>
                  {mostra
                    ? 'Os colegas veem esta lista.'
                    : 'Só você vê esta lista. Os colegas não veem seus certificados.'}
                </Texto>
              </View>
            ) : null}
            {p.certificados?.length ? (
              p.certificados.map((c) => (
                <Toque
                  key={c.conteudo}
                  accessibilityRole="link"
                  onPress={() =>
                    titulo(c.conteudo) && router.push({ pathname: '/conteudo/[id]', params: { id: c.conteudo } })
                  }
                  style={estilos.certificado}
                >
                  <Icone nome="certificado" tamanho={22} cor={cor.ouro} />
                  <View style={{ flex: 1 }}>
                    <Texto variante="corpoForte" numberOfLines={2}>
                      {c.nome}
                    </Texto>
                    <Texto variante="legenda">Certificado · {quando(c.emitidoEm, agora)}</Texto>
                  </View>
                </Toque>
              ))
            ) : (
              <Texto>Nenhum certificado ainda.</Texto>
            )}
            {eu && podeEscrever ? (
              <Botao
                rotulo={mostra ? 'Esconder dos colegas' : 'Mostrar aos colegas'}
                icone={mostra ? 'esconder' : 'mostrar'}
                tipo="fantasma"
                carregando={salvando}
                aoTocar={() => void alternarCertificados()}
              />
            ) : null}
          </Secao>
        ) : null}

        <View style={estilos.abas} accessibilityRole="tablist">
          <Chip
            rotulo={`Conversas · ${p.conversas.length}`}
            ativo={aba === 'conversas'}
            aoTocar={() => setAba('conversas')}
          />
          <Chip
            rotulo={`Respostas · ${p.respostas.length}`}
            ativo={aba === 'respostas'}
            aoTocar={() => setAba('respostas')}
          />
        </View>
        {erro ? (
          <Text style={estilos.erro} role="alert">
            {erro}
          </Text>
        ) : null}
        {aba === 'conversas' ? (
          p.conversas.length ? (
            <View style={{ gap: esp.xs }}>
              {p.conversas.map((post) =>
                foiDenunciado(denunciados, 'post', post.id) ? (
                  <RecadoDeDenuncia key={post.id} texto={recadoDaDenuncia('post', false)} />
                ) : (
                  <CartaoDoPost
                    key={post.id}
                    post={post}
                    agora={agora}
                    conteudo={titulo(post.conteudo)}
                    somenteLeitura={!podeEscrever}
                    aoReagir={() =>
                      void reagirAoPost(consultas, post, !post.reagiu).catch((e: Error) => setErro(e.message))
                    }
                  />
                ),
              )}
            </View>
          ) : (
            <Texto style={{ paddingHorizontal: MARGEM }}>
              {eu ? 'Você ainda não abriu uma conversa.' : `${primeiro} ainda não abriu uma conversa.`}
            </Texto>
          )
        ) : p.respostas.length ? (
          <View style={{ gap: esp.xs }}>
            {p.respostas.map(({ post, resposta }) => (
              <Toque
                key={resposta.id}
                accessibilityRole="link"
                accessibilityHint="Abre a conversa"
                onPress={() => abrirPost(post.id)}
                style={estilos.respostaDoPerfil}
              >
                <Texto variante="legenda" numberOfLines={1}>
                  Na conversa: {post.texto}
                </Texto>
                <Texto numberOfLines={4} style={{ color: cor.texto }}>
                  {resposta.texto}
                </Texto>
                <Texto variante="legenda">
                  {quando(resposta.criadoEm, agora)}
                  {resposta.ajudou
                    ? ` · ${contar(resposta.ajudou, 'pessoa achou que ajudou', 'pessoas acharam que ajudou')}`
                    : ''}
                </Texto>
              </Toque>
            ))}
          </View>
        ) : (
          <Texto style={{ paddingHorizontal: MARGEM }}>
            {eu ? 'Você ainda não respondeu uma conversa.' : `${primeiro} ainda não respondeu uma conversa.`}
          </Texto>
        )}
      </ScrollView>

      <Folha
        aberta={menu}
        itens={[
          {
            chave: 'denunciar',
            rotulo: 'Denunciar o perfil',
            icone: 'denunciar',
            perigo: true,
            aoTocar: () => setDenunciar({ tipo: 'perfil', id: m.codigo }),
          },
          {
            chave: 'bloquear',
            rotulo: `Bloquear ${primeiro}`,
            icone: 'bloquear',
            perigo: true,
            aoTocar: () => setBloqueio({ codigo: m.codigo, nome: m.nome }),
          },
        ]}
        aoFechar={() => setMenu(false)}
      />
      <FolhaDeDenuncia alvo={denunciar} aoFechar={() => setDenunciar(null)} />
      {/* O perfil de quem você bloqueou some para você: a tela volta. */}
      <DialogoDeBloqueio alvo={bloqueio} aoFechar={() => setBloqueio(null)} aoBloquear={() => voltar()} />
    </>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <View style={estilos.secao}>
      <Texto variante="fileira" accessibilityRole="header">
        {titulo}
      </Texto>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { gap: esp.lg, width: '100%', maxWidth: 720, alignSelf: 'center' },
  capa: { height: 96, marginHorizontal: MARGEM, borderRadius: raio.folha, opacity: 0.85 },
  foto: {
    alignSelf: 'flex-start',
    marginTop: -72,
    marginLeft: MARGEM + esp.md,
    padding: 4,
    borderRadius: 60,
    backgroundColor: cor.fundo,
  },
  quem: { gap: esp.xs, paddingHorizontal: MARGEM, marginTop: -esp.sm },
  nome: { fontFamily: fonte.display, fontSize: 28, lineHeight: 32, letterSpacing: -0.5, color: cor.texto },
  fatos: { gap: esp.xxs },
  fato: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.xs, marginTop: esp.xs },
  secao: { gap: esp.sm, paddingHorizontal: MARGEM },
  temas: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.xs },
  tema: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: esp.sm,
    borderRadius: raio.pilula,
    backgroundColor: cor.camada2,
  },
  textoDoTema: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.texto },
  cargo: { flexDirection: 'row', gap: esp.sm, alignItems: 'flex-start' },
  ponto: { width: 10, height: 10, borderRadius: 5, marginTop: 6, backgroundColor: cor.destaque },
  certificado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 56,
    padding: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  abas: { flexDirection: 'row', gap: esp.xs, paddingHorizontal: MARGEM },
  respostaDoPerfil: { gap: esp.xxs, padding: esp.md, backgroundColor: cor.camada },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.erro, paddingHorizontal: MARGEM },
});
