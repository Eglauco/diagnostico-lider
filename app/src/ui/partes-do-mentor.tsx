import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

import { denunciaDe, useDenunciados } from '@/api/comunidade';
import type { DuvidaRespondida, PerfilDoLider, PostResumo } from '@/api/tipos';
import { iniciais, nomeEmPartes, primeiroNome, type Mentor } from '@/dominio/catalogo';
import { contar, inicialDe, quando } from '@/dominio/comunidade';
import { numero } from '@/dominio/formatos';
import { linksDoMentor, paragrafosDoSobre, rotaDaPaginaDoMentor, type ConteudoDoMentor } from '@/dominio/mentores';

import { Avatar } from './avatar';
import { BotaoDeIcone, Botao, Texto, tocar, Toque } from './base';
import { Icone, type NomeDoIcone } from './icones';
import { LinhaDeTitulo } from './linha-de-titulo';
import { MaisDaPergunta, type PerguntaTocada } from './menu-da-pergunta';
import { abrirPost, RecadoDeDenuncia } from './post';
import { SeloDoMentor } from './selo-do-mentor';
import { cor, esp, fonte, MARGEM, raio } from './tema';

/** Quantos itens cada parte mostra antes do "Ver mais". */
const CONTEUDOS_DE_INICIO = 6;
const CONVERSAS_DE_INICIO = 4;
/** Quantos mentores cabem no fim da página. */
const OUTROS_NO_FIM = 12;

/** O nome de uma parte da página, com uma frase embaixo e, se houver, um atalho à direita. */
function Topo({ nome, frase, acao }: { nome: string; frase?: string; acao?: ReactNode }) {
  return (
    <View style={estilos.topo}>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto variante="subtitulo" accessibilityRole="header">
          {nome}
        </Texto>
        {frase ? <Texto variante="legenda">{frase}</Texto> : null}
      </View>
      {acao}
    </View>
  );
}

function VerMais({ faltam, aoTocar }: { faltam: number; aoTocar: () => void }) {
  if (faltam <= 0) return null;
  return (
    <Toque
      accessibilityRole="button"
      onPress={() => {
        tocar();
        aoTocar();
      }}
      style={estilos.verMais}
    >
      <Text style={estilos.textoDoVerMais}>Ver mais {numero(faltam)}</Text>
      <Icone nome="baixo" tamanho={16} />
    </Toque>
  );
}

/** Os conteúdos do mentor, com o caminho da pessoa por eles: o que ela começou na frente, com o que falta. */
export function ConteudosDoMentor({
  itens,
  nome,
  feitos,
}: {
  itens: ConteudoDoMentor[];
  /** O primeiro nome do mentor. */
  nome: string;
  /** "Você concluiu 1 de 4". */
  feitos: string;
}) {
  const [todos, setTodos] = useState(false);
  const naTela = todos ? itens : itens.slice(0, CONTEUDOS_DE_INICIO);
  return (
    <View style={estilos.parte}>
      <Topo nome={`${itens.length === 1 ? 'Conteúdo' : 'Conteúdos'} com ${nome}`} frase={feitos} />
      <View style={{ gap: esp.sm }}>
        {naTela.map((i) => (
          <LinhaDeTitulo
            key={i.titulo.id}
            titulo={i.titulo}
            detalhe={i.linha}
            fracao={i.vista}
            feito={i.situacao === 'concluido'}
          />
        ))}
      </View>
      <VerMais faltam={itens.length - naTela.length} aoTocar={() => setTodos(true)} />
    </View>
  );
}

/**
 * As dúvidas que o mentor respondeu nas aulas, lado a lado (sem o nome de quem perguntou). Tocar abre a pergunta; o ⋯, na
 * de outra pessoa, denuncia.
 */
export function DuvidasDoMentor({
  mentor: m,
  duvidas,
  largura,
  recuo,
  daParaDenunciar,
  aoMenu,
}: {
  mentor: Mentor;
  duvidas: DuvidaRespondida[];
  largura: number;
  /** O que sobra de cada lado da coluna: a fileira começa nela e vai até a borda da tela. */
  recuo: number;
  /** A pergunta é de outra pessoa, e quem está vendo pode denunciar. */
  daParaDenunciar: (id: string) => boolean;
  aoMenu: (pergunta: PerguntaTocada) => void;
}) {
  const denunciados = useDenunciados((s) => s.itens);
  // Um pedaço da próxima aparece na ponta: chama para arrastar.
  const doCartao = duvidas.length === 1 ? largura - MARGEM * 2 : Math.min(340, largura - 64);
  return (
    <View style={[estilos.parte, { paddingHorizontal: 0 }]}>
      <View style={{ paddingHorizontal: MARGEM + recuo }}>
        <Topo nome={`Dúvidas que ${primeiroNome(m.nome)} respondeu`} frase="Perguntas de líderes, direto das aulas" />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={doCartao + esp.sm}
        decelerationRate="fast"
        contentContainerStyle={[estilos.duvidas, { paddingHorizontal: MARGEM + recuo }]}
      >
        {duvidas.map((d) => {
          if (denunciaDe(denunciados, 'pergunta', d.id))
            return (
              <RecadoDeDenuncia
                key={d.id}
                alvo="pergunta"
                id={d.id}
                style={{ width: doCartao, borderRadius: raio.folha }}
              />
            );
          const comMenu = daParaDenunciar(d.id);
          return (
            <View key={d.id} style={{ width: doCartao }}>
              <Toque
                accessibilityRole="link"
                accessibilityLabel={`${d.pergunta} Resposta: ${d.resposta}${d.resolveu ? ` Resolveu para ${contar(d.resolveu, 'líder', 'líderes')}.` : ''} De ${d.conteudoNome}.`}
                accessibilityHint="Abre a pergunta na aula"
                onPress={() =>
                  router.push({ pathname: '/perguntas/[id]', params: { id: d.conteudo, aula: d.aula, pergunta: d.id } })
                }
                style={[estilos.cartao, { flexGrow: 1 }]}
              >
                <Text style={[estilos.onde, comMenu && { marginRight: 40 }]} numberOfLines={1}>
                  {nomeEmPartes(d.conteudoNome)[0]}
                </Text>
                <Text style={estilos.pergunta} numberOfLines={4}>
                  {d.pergunta}
                </Text>
                <View style={estilos.resposta}>
                  <Avatar foto={m.foto} inicial={iniciais(m.nome)} tamanho={32} fundo={cor.camada3} />
                  <Text style={[estilos.texto, { flex: 1, color: cor.texto2 }]} numberOfLines={5}>
                    {d.resposta}
                  </Text>
                </View>
                <View style={estilos.peDaDuvida}>
                  {d.resolveu ? (
                    <View style={[estilos.fato, { flex: 1 }]}>
                      <Icone nome="check" tamanho={15} cor={cor.sucesso} negrito />
                      <Text style={estilos.detalhe} numberOfLines={1}>
                        Resolveu para {contar(d.resolveu, 'líder', 'líderes')}
                      </Text>
                    </View>
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                  <Text style={estilos.ver}>Ver na aula</Text>
                </View>
              </Toque>
              {/* Fora do cartão, que é um link inteiro: um toque nunca vale pelos dois. */}
              {comMenu ? (
                <View style={estilos.menuDaDuvida}>
                  <MaisDaPergunta aoTocar={() => aoMenu({ id: d.id })} />
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

/**
 * O convite para perguntar, com os temas do "Pergunte-me sobre". Na página do próprio mentor, o lugar de escolher os
 * temas; sem poder perguntar (a equipe), só os temas, quando existem.
 */
export function ConviteParaPerguntar({
  nome,
  temas,
  sua,
  podePerguntar,
  aoPerguntar,
  aoEditar,
  junto,
}: {
  nome: string;
  temas: string[];
  sua: boolean;
  podePerguntar: boolean;
  aoPerguntar: () => void;
  aoEditar: () => void;
  /** Vem logo embaixo das dúvidas. */
  junto: boolean;
}) {
  if (!sua && !podePerguntar && !temas.length) return null;
  const titulo = sua ? 'Pergunte-me sobre' : podePerguntar ? 'Ficou com uma dúvida?' : `Pergunte a ${nome} sobre`;
  const texto = sua
    ? temas.length
      ? ''
      : 'Escolha até 5 temas em que você quer receber dúvidas. Eles aparecem aqui, para os líderes.'
    : podePerguntar
      ? 'Escolha a aula e escreva. Seu nome só aparece se você quiser.'
      : '';
  return (
    <View style={[estilos.convite, junto && { marginTop: esp.sm }]}>
      <LinearGradient
        colors={['#1A4A40', cor.camada2]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0.6 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={{ gap: esp.xxs }}>
        <Texto variante="fileira" accessibilityRole="header">
          {titulo}
        </Texto>
        {texto ? <Texto>{texto}</Texto> : null}
      </View>
      {temas.length ? (
        <View style={estilos.temas} accessibilityLabel={`Temas em que ${nome} gosta de ajudar`}>
          {temas.map((t) => (
            <View key={t} style={estilos.tema}>
              <Text style={estilos.textoDoTema}>{t}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {sua ? (
        <Botao
          rotulo={temas.length ? 'Editar os temas' : 'Escolher os temas'}
          icone="editar"
          tipo="secundario"
          aoTocar={aoEditar}
        />
      ) : podePerguntar ? (
        <Botao rotulo={`Perguntar a ${nome}`} aoTocar={aoPerguntar} />
      ) : null}
    </View>
  );
}

type AbaDaComunidade = 'conversas' | 'respostas';

/** O que o mentor faz na comunidade: as conversas que ele começou e as respostas que deu. */
export function MentorNaComunidade({
  perfil: p,
  nome,
  sua,
  entrou,
  agora,
  nomeDoConteudo,
  aoMandar,
  aoMenu,
}: {
  perfil: PerfilDoLider;
  nome: string;
  sua: boolean;
  /** Já aceitou as regras da comunidade (antes disso, no lugar das conversas vem o convite). */
  entrou: boolean;
  agora: number;
  nomeDoConteudo: (id: string | null) => string | null;
  /** Mandar mensagem (nulo: ele não ligou as mensagens). */
  aoMandar: (() => void) | null;
  /** Denunciar ou bloquear (nulo: a sua página, ou quem só lê). */
  aoMenu: (() => void) | null;
}) {
  const { conversas, respostas, membro } = p;
  const [escolhida, setEscolhida] = useState<AbaDaComunidade>('conversas');
  const [todas, setTodas] = useState<Partial<Record<AbaDaComunidade, boolean>>>({});
  const aba: AbaDaComunidade = !conversas.length ? 'respostas' : !respostas.length ? 'conversas' : escolhida;
  const total = aba === 'conversas' ? conversas.length : respostas.length;
  const quantas = todas[aba] ? total : Math.min(total, CONVERSAS_DE_INICIO);

  return (
    <View style={estilos.parte}>
      <Topo
        nome={`${sua ? 'Você' : nome} na comunidade`}
        acao={
          <View style={estilos.atalhos}>
            <Toque
              accessibilityRole="link"
              onPress={() => router.navigate('/comunidade')}
              hitSlop={{ top: 6, bottom: 6 }}
              style={estilos.atalho}
            >
              <Text style={estilos.textoDoAtalho}>Ir para o mural</Text>
            </Toque>
            {aoMenu ? (
              <BotaoDeIcone
                icone="reticencias"
                rotulo={`Denunciar ou bloquear ${nome}`}
                aoTocar={aoMenu}
                style={estilos.menu}
              />
            ) : null}
          </View>
        }
      />
      {aoMandar ? (
        <Botao rotulo="Mandar mensagem" icone="conversa" tipo="secundario" aoTocar={aoMandar} style={estilos.mandar} />
      ) : null}
      {!entrou ? (
        <View style={[estilos.cartao, { gap: esp.md }]}>
          <Texto>{nome} e os líderes conversam na comunidade. Entre para ler as conversas e escrever.</Texto>
          <Botao rotulo="Entrar na comunidade" tipo="secundario" aoTocar={() => router.navigate('/comunidade')} />
        </View>
      ) : !total ? (
        <View style={[estilos.cartao, { gap: esp.md }]}>
          <Texto>Você ainda não escreveu na comunidade. O que você escrever lá aparece aqui para os líderes.</Texto>
          <Botao rotulo="Escrever no mural" icone="editar" tipo="secundario" aoTocar={() => router.push('/escrever')} />
        </View>
      ) : (
        <>
          {conversas.length && respostas.length ? (
            <View style={estilos.escolha} accessibilityRole="tablist" accessibilityLabel="O que mostrar">
              <ItemDaEscolha
                rotulo={`Conversas · ${numero(conversas.length)}`}
                ativo={aba === 'conversas'}
                aoTocar={() => setEscolhida('conversas')}
              />
              <ItemDaEscolha
                rotulo={`Respostas · ${numero(respostas.length)}`}
                ativo={aba === 'respostas'}
                aoTocar={() => setEscolhida('respostas')}
              />
            </View>
          ) : null}
          <View style={{ gap: esp.sm }}>
            {aba === 'conversas'
              ? conversas
                  .slice(0, quantas)
                  .map((c) => (
                    <ConversaDoMentor
                      key={c.id}
                      post={c}
                      membro={membro}
                      agora={agora}
                      sobre={nomeDoConteudo(c.conteudo)}
                    />
                  ))
              : respostas.slice(0, quantas).map(({ post, resposta }) => (
                  <Toque
                    key={resposta.id}
                    accessibilityRole="link"
                    accessibilityHint="Abre a conversa nesta resposta"
                    onPress={() => abrirPost(post.id, resposta.id)}
                    style={estilos.cartao}
                  >
                    <View style={estilos.citacao}>
                      <Text style={estilos.textoCitado} numberOfLines={3}>
                        Respondeu a: {post.texto}
                      </Text>
                    </View>
                    <Text style={estilos.texto} numberOfLines={8}>
                      {resposta.texto}
                    </Text>
                    <View style={estilos.pe}>
                      {resposta.ajudou ? <Fato icone="curtir" texto={`Ajudou ${numero(resposta.ajudou)}`} /> : null}
                      <Text style={estilos.detalhe}>{quando(resposta.criadoEm, agora)}</Text>
                      <Text style={estilos.ver}>Ver a conversa</Text>
                    </View>
                  </Toque>
                ))}
          </View>
          <VerMais faltam={total - quantas} aoTocar={() => setTodas({ ...todas, [aba]: true })} />
        </>
      )}
    </View>
  );
}

function ConversaDoMentor({
  post: c,
  membro,
  agora,
  sobre,
}: {
  post: PostResumo;
  membro: PerfilDoLider['membro'];
  agora: number;
  sobre: string | null;
}) {
  return (
    <Toque
      accessibilityRole="link"
      accessibilityHint="Abre a conversa"
      onPress={() => abrirPost(c.id)}
      style={estilos.cartao}
    >
      <View style={estilos.quem}>
        <Avatar
          foto={membro.foto}
          foco={membro.foco}
          inicial={inicialDe(membro.nome)}
          tamanho={40}
          fundo={membro.cor}
        />
        <View style={{ flex: 1, gap: 1 }}>
          <View style={estilos.nomeComSelo}>
            <Text style={[estilos.nome, { flexShrink: 1 }]} numberOfLines={1}>
              {membro.nome}
            </Text>
            <SeloDoMentor />
          </View>
          <Text style={estilos.detalhe} numberOfLines={1}>
            {quando(c.criadoEm, agora)}
            {sobre ? ` · sobre ${sobre}` : ''}
          </Text>
        </View>
      </View>
      <Text style={estilos.texto} numberOfLines={8}>
        {c.texto}
      </Text>
      <View style={estilos.pe}>
        {c.ajudou ? <Fato icone="curtir" texto={`Ajudou ${numero(c.ajudou)}`} /> : null}
        <Fato
          icone="conversa"
          texto={c.respostas ? contar(c.respostas, 'resposta', 'respostas') : 'Seja a primeira pessoa a responder'}
        />
      </View>
    </Toque>
  );
}

function ItemDaEscolha({ rotulo, ativo, aoTocar }: { rotulo: string; ativo: boolean; aoTocar: () => void }) {
  return (
    <Toque
      accessibilityRole="tab"
      accessibilityState={{ selected: ativo }}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={() => {
        tocar();
        aoTocar();
      }}
      style={[estilos.itemDaEscolha, ativo && { backgroundColor: cor.texto }]}
    >
      <Text style={[estilos.textoDaEscolha, ativo && { color: cor.fundo }]}>{rotulo}</Text>
    </Toque>
  );
}

function Fato({ icone, texto }: { icone: NomeDoIcone; texto: string }) {
  return (
    <View style={estilos.fato}>
      <Icone nome={icone} tamanho={17} cor={cor.texto2} />
      <Text style={estilos.detalhe}>{texto}</Text>
    </View>
  );
}

/** A bio e os links do cadastro do mentor (o que ele tem para mostrar decide se a parte existe: temSobre). */
export function SobreOMentor({ mentor: m }: { mentor: Mentor }) {
  const nome = primeiroNome(m.nome);
  const links = linksDoMentor(m);
  return (
    <View style={estilos.parte}>
      <Topo nome={`Sobre ${nome}`} />
      {paragrafosDoSobre(m).map((p, i) => (
        <Texto key={i} selectable style={estilos.paragrafo}>
          {p}
        </Texto>
      ))}
      {links.length ? (
        <View style={{ gap: esp.xs, marginTop: esp.xs }}>
          <Texto variante="corpoForte" accessibilityRole="header">
            Acompanhe {nome}
          </Texto>
          {links.map((l) => (
            <Toque
              key={l.url}
              accessibilityRole="link"
              accessibilityHint="Abre fora do app"
              onPress={() => void Linking.openURL(l.url).catch(() => undefined)}
              style={estilos.link}
            >
              <Icone nome={l.icone} tamanho={22} />
              <Text style={[estilos.nome, { flex: 1 }]} numberOfLines={1}>
                {l.rotulo}
              </Text>
              <Icone nome="direita" tamanho={16} cor={cor.texto3} />
            </Toque>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Os outros mentores, no fim da página: a foto redonda e o nome, na ordem do painel. */
export function OutrosMentores({ mentores, menos, recuo }: { mentores: Mentor[]; menos: string; recuo: number }) {
  const outros = mentores.filter((m) => m.id !== menos).slice(0, OUTROS_NO_FIM);
  if (!outros.length) return null;
  return (
    <View style={[estilos.parte, { paddingHorizontal: 0 }]}>
      <View style={{ paddingHorizontal: MARGEM + recuo }}>
        <Topo nome="Outros mentores" />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[estilos.outros, { paddingHorizontal: MARGEM + recuo }]}
      >
        {outros.map((m) => (
          <Toque
            key={m.id}
            accessibilityRole="link"
            accessibilityLabel={m.especialidade ? `${m.nome}, ${m.especialidade}` : m.nome}
            accessibilityHint="Abre a página do mentor"
            onPress={() => router.push(rotaDaPaginaDoMentor(m.id))}
            style={estilos.outro}
          >
            <Avatar foto={m.foto} inicial={iniciais(m.nome)} tamanho={88} fundo={cor.abeto} />
            <Text style={estilos.nomeDoOutro} numberOfLines={2}>
              {m.nome}
            </Text>
          </Toque>
        ))}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  parte: { gap: esp.md, paddingTop: esp.lg + 4, paddingHorizontal: MARGEM },
  topo: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  atalhos: { flexDirection: 'row', alignItems: 'center' },
  atalho: { minHeight: 36, justifyContent: 'center' },
  mandar: { alignSelf: 'flex-start' },
  // O toque tem 48 px sem empurrar o título para longe das conversas.
  menu: { marginVertical: -esp.sm, marginRight: -esp.sm },
  textoDoAtalho: { fontFamily: fonte.textoForte, fontSize: 14.5, color: cor.destaque },
  verMais: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: esp.xs,
    minHeight: 48,
    borderRadius: raio.botao,
    backgroundColor: cor.camada2,
  },
  textoDoVerMais: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
  cartao: { gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.camada },
  duvidas: { gap: esp.sm },
  menuDaDuvida: { position: 'absolute', top: 5, right: esp.md },
  onde: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  pergunta: { fontFamily: fonte.titulo, fontSize: 17, lineHeight: 22, color: cor.texto },
  resposta: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
  texto: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto },
  // O pé fica embaixo mesmo quando a resposta do lado é maior.
  peDaDuvida: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    marginTop: 'auto',
    paddingTop: esp.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: cor.linhaForte,
  },
  pe: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: esp.md, rowGap: 6 },
  fato: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detalhe: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  ver: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 18, color: cor.texto },
  convite: {
    gap: esp.md,
    marginTop: esp.lg + 4,
    marginHorizontal: MARGEM,
    padding: esp.md,
    borderRadius: raio.folha,
    overflow: 'hidden',
    backgroundColor: cor.camada2,
  },
  temas: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.xs },
  tema: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: esp.sm,
    borderRadius: raio.pilula,
    backgroundColor: 'rgba(237, 242, 239, 0.12)',
  },
  textoDoTema: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 18, color: cor.texto },
  escolha: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    padding: 3,
    borderRadius: raio.pilula,
    backgroundColor: cor.camada2,
  },
  itemDaEscolha: { minHeight: 42, justifyContent: 'center', paddingHorizontal: esp.md, borderRadius: raio.pilula },
  textoDaEscolha: { fontFamily: fonte.textoForte, fontSize: 14.5, color: cor.texto2 },
  quem: { flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  nomeComSelo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  citacao: { paddingLeft: esp.sm, borderLeftWidth: 3, borderLeftColor: cor.linhaForte },
  textoCitado: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto3 },
  paragrafo: { fontSize: 16, lineHeight: 25 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 52,
    paddingHorizontal: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  outros: { gap: esp.xs },
  outro: { width: 104, alignItems: 'center', gap: esp.xs },
  nomeDoOutro: {
    fontFamily: fonte.textoForte,
    fontSize: 14,
    lineHeight: 18,
    color: cor.texto,
    textAlign: 'center',
  },
});
