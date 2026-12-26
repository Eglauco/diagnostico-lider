import { useDeferredValue, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBuscaNaComunidade, useInicioDaComunidade } from '@/api/consultas';
import { inicialDe, MOMENTOS, quando } from '@/dominio/comunidade';
import { Avatar } from '@/ui/avatar';
import { BotaoDeIcone, Texto, Toque, Vazio } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { useAbrirPerfil } from '@/ui/abrir-perfil';
import { useColuna, useOQueFlutua } from '@/ui/medidas';
import { abrirPost } from '@/ui/post';
import { SeloDoMentor } from '@/ui/selo-do-mentor';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';
import { voltar } from '@/ui/cabecalho';

/** A busca da comunidade: líderes (pelo nome, pela linha e pelos temas) e conversas (pelo texto e pelas respostas). */
export default function BuscaNaComunidade() {
  const margens = useSafeAreaInsets();
  const fim = margens.bottom + esp.md + useOQueFlutua();
  const [termo, setTermo] = useState('');
  const adiado = useDeferredValue(termo.trim());
  const busca = useBuscaNaComunidade(adiado);
  const voce = useInicioDaComunidade().data?.voce?.codigo;
  const abrirPerfil = useAbrirPerfil();
  const coluna = useColuna();
  const [agora] = useState(Date.now);
  const r = adiado.length >= 2 ? busca.data : undefined;
  const nada = r && !r.lideres.length && !r.conversas.length;

  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]}>
      <View style={estilos.barra}>
        <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={voltar} />
        <View style={estilos.caixa}>
          <Icone nome="buscar" tamanho={20} cor={cor.texto3} />
          <TextInput
            value={termo}
            onChangeText={setTermo}
            placeholder="Líderes, temas ou conversas"
            accessibilityLabel="Buscar na comunidade"
            placeholderTextColor={cor.texto3}
            selectionColor={cor.destaque}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            style={estilos.entrada}
          />
          {termo ? (
            <BotaoDeIcone icone="fechar" rotulo="Limpar a busca" tamanho={18} aoTocar={() => setTermo('')} />
          ) : null}
        </View>
      </View>
      <ScrollView
        contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: fim }]}
        keyboardShouldPersistTaps="handled"
      >
        {adiado.length < 2 ? (
          <Texto style={{ paddingHorizontal: MARGEM }}>
            Busque um colega pelo nome ou por um tema (&quot;escala de turnos&quot;), ou uma conversa pelo que foi
            escrito.
          </Texto>
        ) : !r ? (
          busca.isError ? (
            <Texto style={{ paddingHorizontal: MARGEM, color: cor.erro }}>
              {(busca.error as Error)?.message || 'Não deu para buscar agora. Confira a conexão.'}
            </Texto>
          ) : (
            <ActivityIndicator color={cor.texto} style={{ marginTop: esp.xl }} />
          )
        ) : nada ? (
          <Vazio
            icone="buscar"
            titulo="Nada encontrado"
            texto={`Nenhum líder nem conversa com "${adiado}". Tente outra palavra.`}
          />
        ) : (
          <>
            {r.lideres.length ? (
              <View style={estilos.secao}>
                <Texto variante="fileira" accessibilityRole="header" style={{ paddingHorizontal: MARGEM }}>
                  Líderes{r.totais.lideres > r.lideres.length ? ` · ${r.totais.lideres}` : ''}
                </Texto>
                {r.lideres.map((m) => (
                  <Toque key={m.codigo} accessibilityRole="link" onPress={() => abrirPerfil(m)} style={estilos.linha}>
                    <Avatar foto={m.foto} foco={m.foco} inicial={inicialDe(m.nome)} tamanho={44} fundo={m.cor} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={[estilos.nome, { flexShrink: 1 }]} numberOfLines={1}>
                          {m.nome}
                          {m.codigo === voce ? ' (você)' : ''}
                        </Text>
                        {m.mentor ? <SeloDoMentor /> : null}
                      </View>
                      {m.linha || m.momento ? (
                        <Texto variante="legenda" numberOfLines={1}>
                          {m.linha || MOMENTOS[m.momento!]}
                        </Texto>
                      ) : null}
                    </View>
                    <Icone nome="direita" tamanho={18} cor={cor.texto3} />
                  </Toque>
                ))}
              </View>
            ) : null}
            {r.conversas.length ? (
              <View style={estilos.secao}>
                <Texto variante="fileira" accessibilityRole="header" style={{ paddingHorizontal: MARGEM }}>
                  Conversas{r.totais.conversas > r.conversas.length ? ` · ${r.totais.conversas}` : ''}
                </Texto>
                {r.conversas.map((c) => (
                  <Toque
                    key={`${c.post.id}-${c.respostaId ?? ''}`}
                    accessibilityRole="link"
                    onPress={() => abrirPost(c.post.id, c.respostaId ?? undefined)}
                    style={estilos.conversa}
                  >
                    <Texto variante="legenda" numberOfLines={1}>
                      {c.post.autor?.nome ?? 'Pergunta de segunda'} · {quando(c.post.criadoEm, agora)}
                      {c.respostaId ? ' · numa resposta' : ''}
                    </Texto>
                    <Texto numberOfLines={3} style={{ color: cor.texto }}>
                      {c.trecho}
                    </Texto>
                  </Toque>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: esp.xxs, paddingRight: MARGEM, minHeight: 56 },
  caixa: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.xs,
    minHeight: 48,
    paddingLeft: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
  entrada: { flex: 1, minHeight: 46, fontFamily: fonte.texto, fontSize: 16, color: cor.texto },
  conteudo: { gap: esp.lg, paddingVertical: esp.md },
  secao: { gap: esp.xs },
  linha: { flexDirection: 'row', alignItems: 'center', gap: esp.sm, minHeight: 64, paddingHorizontal: MARGEM },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
  conversa: { gap: esp.xxs, paddingVertical: esp.sm, paddingHorizontal: MARGEM, backgroundColor: cor.camada },
});
