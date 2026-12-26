import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useParaQuem } from '@/api/mensagens';
import { falhaDe } from '@/api/perguntas';
import { noMeioDaFrase } from '@/dominio/catalogo';
import { contar } from '@/dominio/comunidade';
import { ninguemAgora, type Alguem } from '@/dominio/mensagens';
import { Botao, Chip, Falha, tocar, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { SeloDoMentor } from '@/ui/selo-do-mentor';
import { cor, esp, fonte } from '@/ui/tema';

import { abrirConversa } from './abrir';
import { EsqueletoDaLinha } from './linha';
import { AvatarDe } from './quem';
import { tom } from './tons';

/**
 * Com quem falar: os assuntos em que os líderes topam ajudar, quem escolheu cada um e quem já conversou comigo no mural.
 * Só aparece quem está com as mensagens ligadas. Com uma busca, só quem ela acha. Quando não dá para começar com ninguém
 * (a equipe pausou, ou o limite do dia acabou), só a frase que explica.
 */
export function ComQuemFalar({
  busca = '',
  limite,
  temaInicial = null,
  naPagina,
}: {
  busca?: string;
  limite?: number;
  /** O assunto já escolhido, quando um link pediu. */
  temaInicial?: string | null;
  /** Na tela Nova mensagem. Nos convites, quem chama já escreveu o título e a explicação. */
  naPagina?: boolean;
}) {
  const [tema, setTema] = useState(temaInicial);
  const procura = busca.trim();
  const buscando = procura.length >= 2;
  const {
    data: d,
    isError,
    error,
    refetch,
    isPlaceholderData,
  } = useParaQuem(buscando ? null : tema, buscando ? procura : '');

  if (isError && !d)
    return (
      <Falha
        mensagem={falhaDe(error, 'Não deu para buscar os líderes agora. Confira a internet e tente de novo.')}
        aoTentar={() => void refetch()}
      />
    );
  if (!d)
    return (
      <View accessibilityLabel="Abrindo os assuntos">
        <EsqueletoDaLinha />
        <EsqueletoDaLinha curta />
        <EsqueletoDaLinha />
      </View>
    );

  if (ninguemAgora(d))
    return (
      <View style={estilos.parada} accessibilityLiveRegion="polite">
        <Icone nome="conversa" tamanho={40} cor={cor.texto3} />
        <Text style={estilos.textoDaParada}>{d.frase}</Text>
        {naPagina ? (
          <Botao
            rotulo="Ver as suas mensagens"
            tipo="secundario"
            aoTocar={() => router.dismissTo('/mensagens')}
            style={{ marginTop: 4 }}
          />
        ) : null}
      </View>
    );
  /** Por enquanto, só com quem já falou comigo no mural: sem assuntos para escolher. */
  const soConhecidos = d.impedimento === 'so-conhecidos';

  if (buscando)
    return (
      <View style={isPlaceholderData ? { opacity: 0.6 } : null}>
        {d.achadas.length ? (
          <>
            <Text style={estilos.quantas} accessibilityLiveRegion="polite">
              {contar(d.achadas.length, 'pessoa', 'pessoas')}
            </Text>
            {d.achadas.map((a) => (
              <LinhaDeAlguem key={a.pessoa.codigo} alguem={a} />
            ))}
          </>
        ) : isPlaceholderData ? (
          <ActivityIndicator color={cor.texto3} style={{ marginTop: esp.lg }} accessibilityLabel="Buscando" />
        ) : (
          <Text style={estilos.vazio} accessibilityLiveRegion="polite">
            {soConhecidos
              ? `Ninguém com “${procura}” entre quem já falou com você no mural.`
              : `Ninguém com “${procura}”. Tente outro nome ou escolha um assunto. Só aparece aqui quem está com as mensagens ligadas.`}
          </Text>
        )}
      </View>
    );

  // O escolhido acende na hora; a lista dele chega em seguida.
  const escolhido = tema ?? d.tema;
  const doTema = limite ? d.doTema.slice(0, limite) : d.doTema;
  if (soConhecidos)
    return (
      <View>
        {naPagina && d.frase ? <Text style={estilos.vazio}>{d.frase}</Text> : null}
        {d.jaConversaram.length ? (
          <JaConversaram pessoas={d.jaConversaram} limite={limite} />
        ) : (
          <Text style={estilos.vazio}>
            Responda a alguém no{' '}
            <Text style={estilos.link} accessibilityRole="link" onPress={() => router.navigate('/comunidade')}>
              mural da comunidade
            </Text>
            : quem conversa com você lá aparece aqui.
          </Text>
        )}
      </View>
    );
  if (!d.temas.length && !d.jaConversaram.length)
    return (
      <Text style={estilos.vazio}>
        Quando um líder escolher os assuntos em que topa ajudar, ele aparece aqui. Escolha os seus no seu perfil da
        comunidade.
      </Text>
    );
  return (
    <View>
      {d.temas.length ? (
        <>
          <Text style={estilos.titulo} accessibilityRole="header">
            Com o que você quer ajuda?
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={estilos.temas}
          >
            {d.temas.map((t) => (
              <Chip
                key={t.nome}
                rotulo={t.nome}
                ativo={t.nome === escolhido}
                aoTocar={() => {
                  tocar();
                  setTema(t.nome);
                }}
              />
            ))}
          </ScrollView>
          <View style={isPlaceholderData ? { opacity: 0.6 } : null}>
            {doTema.map((a) => (
              <LinhaDeAlguem key={a.pessoa.codigo} alguem={a} tema={d.tema} />
            ))}
            {doTema.length || isPlaceholderData ? null : (
              <Text style={estilos.vazio}>
                Por enquanto, ninguém está recebendo mensagens sobre este assunto. Escolha outro.
              </Text>
            )}
          </View>
        </>
      ) : null}
      {d.jaConversaram.length ? (
        <JaConversaram pessoas={d.jaConversaram} limite={limite} depois={d.temas.length > 0} />
      ) : null}
    </View>
  );
}

/** Quem já trocou respostas comigo no mural: com a pessoa, a conversa não começa do zero. */
function JaConversaram({ pessoas, limite, depois }: { pessoas: Alguem[]; limite?: number; depois?: boolean }) {
  return (
    <>
      <Text style={[estilos.titulo, depois && { marginTop: 18 }]} accessibilityRole="header">
        Já conversaram com você no mural
      </Text>
      {(limite ? pessoas.slice(0, limite) : pessoas).map((a) => (
        <LinhaDeAlguem key={a.pessoa.codigo} alguem={a} />
      ))}
    </>
  );
}

/** Alguém para quem escrever: abre a conversa (ou o pedido, já com o assunto escolhido). */
function LinhaDeAlguem({ alguem: { pessoa: p, motivo, situacao }, tema }: { alguem: Alguem; tema?: string | null }) {
  const porque = motivo || (tema ? `Topa ajudar com ${noMeioDaFrase(tema)}` : null);
  const jaFalam =
    situacao === 'aceita' ? 'Vocês já conversam por aqui' : situacao === 'pedido-enviado' ? 'Pedido enviado' : null;
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={[p.nome, p.mentor && 'mentor', p.linha, porque, jaFalam].filter(Boolean).join('. ')}
      accessibilityHint="Abre a conversa"
      onPress={() => abrirConversa(p.codigo, tema && situacao === 'nova' ? { tema } : {})}
      style={estilos.linha}
    >
      <AvatarDe pessoa={p} tamanho={52} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={estilos.quem}>
          <Text style={estilos.nome} numberOfLines={1}>
            {p.nome}
          </Text>
          {p.mentor ? <SeloDoMentor /> : null}
        </View>
        {p.linha ? (
          <Text style={estilos.detalhe} numberOfLines={1}>
            {p.linha}
          </Text>
        ) : null}
        {porque ? (
          <Text style={estilos.porque} numberOfLines={2}>
            {porque}
          </Text>
        ) : null}
        {jaFalam ? <Text style={[estilos.detalhe, { color: cor.texto3 }]}>{jaFalam}</Text> : null}
      </View>
      <Icone nome="direita" tamanho={18} cor={cor.texto3} />
    </Toque>
  );
}

const estilos = StyleSheet.create({
  titulo: {
    paddingHorizontal: 12,
    paddingBottom: 10,
    fontFamily: fonte.titulo,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.2,
    color: cor.texto,
  },
  temas: { gap: 8, paddingHorizontal: 12, paddingBottom: 8 },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 84,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  quem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nome: { flexShrink: 1, fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.texto },
  detalhe: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  porque: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: tom.claro },
  quantas: {
    paddingHorizontal: 12,
    paddingBottom: 4,
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    color: cor.texto3,
  },
  vazio: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontFamily: fonte.texto,
    fontSize: 15,
    lineHeight: 22,
    color: cor.texto2,
  },
  link: { fontFamily: fonte.textoForte, color: cor.texto, textDecorationLine: 'underline' },
  parada: { alignItems: 'center', gap: 14, paddingHorizontal: esp.lg, paddingVertical: 48 },
  textoDaParada: {
    maxWidth: 360,
    textAlign: 'center',
    fontFamily: fonte.texto,
    fontSize: 16,
    lineHeight: 23,
    color: cor.texto2,
  },
});
