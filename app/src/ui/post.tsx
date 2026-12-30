import { router } from 'expo-router';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { denunciaDe, useDenunciados } from '@/api/comunidade';
import type { Membro, PostResumo } from '@/api/tipos';
import { nomeEmPartes, type Titulo } from '@/dominio/catalogo';
import {
  type AlvoDaDenuncia,
  contar,
  inicialDe,
  MOMENTOS,
  quando,
  reacaoDo,
  recadoDaDenuncia,
} from '@/dominio/comunidade';
import { numero } from '@/dominio/formatos';

import { useAbrirPerfil } from './abrir-perfil';
import { Avatar } from './avatar';
import { BotaoDeIcone, tocar, Toque } from './base';
import { Icone, type NomeDoIcone } from './icones';
import { SeloDoMentor } from './selo-do-mentor';
import { cor, esp, fonte, raio } from './tema';

/** resposta: a conversa já desce até ela. */
export const abrirPost = (id: string, resposta?: string) =>
  router.push({ pathname: '/post/[id]', params: { id, ...(resposta ? { resposta } : {}) } });

/** Quem escreveu e quando: a foto (ou a inicial na cor do líder), o nome, a linha do perfil e o tempo. */
export function LinhaDoAutor({
  autor,
  criadoEm,
  agora,
  ritual,
  tamanho = 40,
}: {
  autor: Membro | null;
  criadoEm: string;
  agora: number;
  ritual?: boolean;
  tamanho?: number;
}) {
  const abrirPerfil = useAbrirPerfil();
  const tempo = quando(criadoEm, agora);
  if (!autor) {
    return (
      <View style={estilos.autor}>
        <View style={[estilos.selo, { width: tamanho, height: tamanho, borderRadius: tamanho / 2 }]} aria-hidden>
          <Icone nome={ritual ? 'calendario' : 'comunidade'} tamanho={tamanho * 0.5} cor={cor.sobreDestaque} />
        </View>
        <View style={estilos.nomes}>
          <Text style={estilos.nome} numberOfLines={1}>
            {ritual ? 'Pergunta de segunda' : 'Líder que saiu da comunidade'}
          </Text>
          <Text style={estilos.detalhe} numberOfLines={1}>
            {ritual ? `Toda semana · ${tempo}` : tempo}
          </Text>
        </View>
      </View>
    );
  }
  const sub = autor.linha || (autor.momento ? MOMENTOS[autor.momento] : '');
  return (
    <Toque
      accessibilityRole="link"
      accessibilityLabel={`${autor.nome}${autor.mentor ? ', mentor' : ''}${sub ? `, ${sub}` : ''}, ${tempo}. Abre ${autor.mentor ? 'a página' : 'o perfil'}`}
      onPress={() => abrirPerfil(autor)}
      style={estilos.autor}
    >
      <Avatar foto={autor.foto} foco={autor.foco} inicial={inicialDe(autor.nome)} tamanho={tamanho} fundo={autor.cor} />
      <View style={estilos.nomes}>
        <View style={estilos.nomeComSelo}>
          <Text style={[estilos.nome, { flexShrink: 1 }]} numberOfLines={1}>
            {autor.nome}
          </Text>
          {autor.mentor ? <SeloDoMentor /> : null}
        </View>
        {/* A linha do perfil encurta; o tempo aparece sempre inteiro. */}
        <View style={estilos.linhaComTempo}>
          {sub ? (
            <Text style={[estilos.detalhe, { flexShrink: 1 }]} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
          <Text style={[estilos.detalhe, { flexShrink: 0 }]}>{sub ? ` · ${tempo}` : tempo}</Text>
        </View>
      </View>
    </Toque>
  );
}

/** O botão da reação ("Ajudou" ou "Apoio"), preenchido quando você marcou. */
export function BotaoDeReacao({
  rotulo,
  icone,
  total,
  ativo,
  aoTocar,
}: {
  rotulo: string;
  icone: NomeDoIcone;
  total: number;
  ativo: boolean;
  aoTocar?: () => void;
}) {
  return (
    <Toque
      accessibilityRole="button"
      accessibilityState={{ selected: ativo, disabled: !aoTocar }}
      accessibilityLabel={`${rotulo}${total ? `, ${total}` : ''}`}
      onPress={
        aoTocar
          ? () => {
              tocar();
              aoTocar();
            }
          : undefined
      }
      style={estilos.acao}
    >
      <Icone nome={icone} tamanho={20} cor={ativo ? cor.destaque : cor.texto2} cheio={ativo} />
      <Text style={[estilos.rotuloDaAcao, ativo && { color: cor.destaque }]}>
        {rotulo}
        {total ? ` ${numero(total)}` : ''}
      </Text>
    </Toque>
  );
}

/**
 * Um post no mural, no perfil e na busca: quem escreveu, o texto (até 6 linhas; a conversa mostra tudo), o conteúdo
 * de que ele fala e as ações (a reação, as respostas e o ⋯).
 */
export function CartaoDoPost({
  post,
  agora,
  marca,
  conteudo,
  somenteLeitura,
  aoReagir,
  aoMenu,
  completo,
}: {
  post: PostResumo;
  agora: number;
  marca?: 'fixado' | 'emAlta' | null;
  conteudo?: Titulo | null;
  somenteLeitura?: boolean;
  aoReagir?: () => void;
  aoMenu?: () => void;
  completo?: boolean;
}) {
  const reacao = reacaoDo(post);
  const ritual = post.tipo === 'ritual';
  const respostas = post.respostas
    ? `Responder · ${contar(post.respostas, 'resposta', 'respostas')}`
    : somenteLeitura
      ? 'Ver a conversa'
      : 'Seja o primeiro a responder';
  return (
    <View style={[estilos.cartao, ritual && estilos.cartaoDoRitual]}>
      {marca ? (
        <View style={estilos.marca}>
          <Icone nome={marca === 'fixado' ? 'fixado' : 'emAlta'} tamanho={14} cor={cor.texto3} cheio />
          <Text style={estilos.textoDaMarca}>{marca === 'fixado' ? 'Fixado' : 'Em alta'}</Text>
        </View>
      ) : null}
      <View style={estilos.topo}>
        <LinhaDoAutor autor={post.autor} criadoEm={post.criadoEm} agora={agora} ritual={ritual} />
        {aoMenu ? <BotaoDeIcone icone="reticencias" rotulo="Mais ações do post" aoTocar={aoMenu} /> : null}
      </View>
      <Toque
        accessibilityRole={completo ? 'text' : 'link'}
        accessibilityHint={completo ? undefined : 'Abre a conversa'}
        onPress={completo ? undefined : () => abrirPost(post.id)}
        style={{ gap: esp.sm }}
      >
        <Text
          style={[estilos.texto, ritual && estilos.textoDoRitual]}
          numberOfLines={completo ? undefined : 6}
          selectable={completo}
        >
          {post.texto}
        </Text>
        {conteudo ? (
          <View style={estilos.conteudo}>
            <Icone nome="aulas" tamanho={16} cor={cor.texto2} />
            <Text style={estilos.textoDoConteudo} numberOfLines={1}>
              {nomeEmPartes(conteudo.nome)[0]}
            </Text>
          </View>
        ) : null}
      </Toque>
      <View style={estilos.acoes}>
        <BotaoDeReacao
          rotulo={reacao.rotulo}
          icone={reacao.icone}
          total={reacao.total}
          ativo={post.reagiu}
          aoTocar={somenteLeitura ? undefined : aoReagir}
        />
        {completo ? null : (
          <Toque accessibilityRole="link" onPress={() => abrirPost(post.id)} style={estilos.acao}>
            <Icone nome="conversa" tamanho={20} cor={cor.texto2} />
            <Text style={estilos.rotuloDaAcao} numberOfLines={1}>
              {respostas}
            </Text>
          </Toque>
        )}
      </View>
    </View>
  );
}

/** O que fica no lugar do que você denunciou nesta sessão. */
export function RecadoDeDenuncia({
  alvo,
  id,
  style,
}: {
  alvo: AlvoDaDenuncia;
  id: string;
  style?: StyleProp<ViewStyle>;
}) {
  const motivo = useDenunciados((s) => denunciaDe(s.itens, alvo, id));
  if (!motivo) return null;
  return (
    <View style={[estilos.recado, style]} role="status" accessibilityLiveRegion="polite">
      <Icone nome="denunciar" tamanho={18} cor={cor.texto3} />
      <Text style={estilos.textoDoRecado}>{recadoDaDenuncia(alvo, motivo)}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { gap: esp.sm, paddingVertical: esp.md, paddingHorizontal: esp.md, backgroundColor: cor.camada },
  cartaoDoRitual: { backgroundColor: cor.abeto },
  marca: { flexDirection: 'row', alignItems: 'center', gap: esp.xxs },
  textoDaMarca: { fontFamily: fonte.textoNegrito, fontSize: 12, letterSpacing: 0.4, color: cor.texto3 },
  topo: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  autor: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: esp.sm, minHeight: 48 },
  selo: { alignItems: 'center', justifyContent: 'center', backgroundColor: cor.destaque },
  nomes: { flex: 1, gap: 1 },
  linhaComTempo: { flexDirection: 'row' },
  nomeComSelo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  detalhe: { fontFamily: fonte.texto, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  texto: { fontFamily: fonte.texto, fontSize: 16, lineHeight: 24, color: cor.texto },
  textoDoRitual: { fontFamily: fonte.titulo, fontSize: 19, lineHeight: 26 },
  conteudo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: 32,
    paddingHorizontal: esp.sm,
    borderRadius: raio.pilula,
    backgroundColor: cor.camada2,
  },
  textoDoConteudo: { flexShrink: 1, fontFamily: fonte.textoMedio, fontSize: 13, color: cor.texto2 },
  // Não coube numa linha (a letra grande do aparelho, muitas respostas)? As respostas descem, inteiras.
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: esp.xs, marginLeft: -esp.xs },
  acao: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    minHeight: 48,
    paddingHorizontal: esp.xs,
    flexShrink: 1,
  },
  rotuloDaAcao: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.texto2 },
  recado: {
    flexDirection: 'row',
    gap: esp.sm,
    padding: esp.md,
    backgroundColor: cor.camada,
  },
  textoDoRecado: { flex: 1, fontFamily: fonte.texto, fontSize: 14, lineHeight: 20, color: cor.texto2 },
});
