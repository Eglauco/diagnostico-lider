import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, ErroDaApi } from '@/api/cliente';
import { publicar } from '@/api/comunidade';
import { useCatalogo, useInicioDaComunidade } from '@/api/consultas';
import { convidarParaOPush } from '@/api/push';
import type { RodaDoConteudo } from '@/api/tipos';
import { nomeEmPartes } from '@/dominio/catalogo';
import { citaveis, LIMITE_DO_POST, MINIMO_DO_POST, PERGUNTA_PARA_COMECAR } from '@/dominio/comunidade';
import { numero } from '@/dominio/formatos';
import { BotaoDeIcone, Botao, Texto, tocar, Toque } from '@/ui/base';
import { voltar } from '@/ui/cabecalho';
import { Dialogo } from '@/ui/dialogo';
import { Escolha } from '@/ui/escolha';
import { Icone } from '@/ui/icones';
import { useColuna } from '@/ui/medidas';
import { textoParaOMural } from '@/ui/mensagens/passar';
import { RolagemDeCampos } from '@/ui/rolagem';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';
import { useVoltarDoAndroid } from '@/ui/voltar-do-android';

/**
 * Escrever uma conversa no mural: o texto (até 3.000 caracteres) e, se quiser, o conteúdo de que ela fala (a conversa
 * aparece também na página dele). Abre por cima de tudo, como o "novo post" dos apps.
 */
export default function Escrever() {
  const params = useLocalSearchParams<{ conteudo?: string }>();
  const consultas = useQueryClient();
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const inicio = useInicioDaComunidade().data;
  const { titulos, titulo } = useCatalogo();
  // O que a pessoa contou em "Como foi?", nas mensagens, e quis dividir com o mural: ela revê antes de publicar.
  const [texto, setTexto] = useState(() => (textoParaOMural.ver() ?? '').slice(0, LIMITE_DO_POST));
  useEffect(() => textoParaOMural.limpar(), []);
  const [conteudo, setConteudo] = useState<string | null>(params.conteudo ?? null);
  const [escolhendo, setEscolhendo] = useState(false);
  const [descartar, setDescartar] = useState(false);
  const [publicando, setPublicando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroDoConteudo, setErroDoConteudo] = useState<string | null>(null);

  const escolhido = titulo(conteudo);
  const roda = useQuery({
    queryKey: ['comunidade', 'roda', conteudo],
    queryFn: () => api<RodaDoConteudo>(`/api/portal/comunidade/conteudos/${encodeURIComponent(conteudo!)}`),
    enabled: !!conteudo,
  });
  const limpo = texto.trim();
  const pronto = limpo.length >= MINIMO_DO_POST && !publicando;
  // Com algo escrito, sair pergunta antes: no X, no "voltar" do Android e no iPhone, onde a tela deixa de descer com o dedo.
  useVoltarDoAndroid(!!limpo, () => setDescartar(true));

  function fechar() {
    if (limpo) setDescartar(true);
    else voltar();
  }

  async function enviar() {
    if (!pronto) return;
    setPublicando(true);
    setErro(null);
    setErroDoConteudo(null);
    try {
      const post = await publicar(consultas, limpo, conteudo);
      tocar(true);
      router.replace({ pathname: '/post/[id]', params: { id: post.id, publicado: '1' } });
      // Depois que a conversa publicada aparecer.
      convidarParaOPush('comunidade', 1500);
    } catch (e) {
      if (e instanceof ErroDaApi && e.campo === 'conteudo') setErroDoConteudo(e.message);
      else setErro((e as Error).message || 'Não deu para publicar agora. Confira a internet e tente de novo.');
      setPublicando(false);
    }
  }

  if (inicio && (!inicio.aceitouRegras || inicio.somenteLeitura)) {
    return (
      <View style={[estilos.tela, { paddingTop: margens.top }]}>
        <View style={estilos.barra}>
          <BotaoDeIcone icone="fechar" rotulo="Fechar" aoTocar={voltar} />
          <Text style={estilos.titulo}>Nova conversa</Text>
        </View>
        <View style={{ padding: MARGEM, gap: esp.md }}>
          <Texto>
            {inicio.somenteLeitura
              ? 'Contas da equipe só leem a comunidade.'
              : 'Aceite as regras da comunidade antes de escrever.'}
          </Texto>
          {inicio.somenteLeitura ? null : (
            <Botao rotulo="Ver as regras" aoTocar={() => router.navigate('/comunidade')} cheio />
          )}
        </View>
      </View>
    );
  }

  const opcoes = [
    { chave: 'nenhum', rotulo: 'Sem conteúdo', ativa: !conteudo, aoEscolher: () => setConteudo(null) },
    ...citaveis(titulos).map((t) => ({
      chave: t.id,
      rotulo: t.nome,
      ativa: t.id === conteudo,
      aoEscolher: () => {
        setConteudo(t.id);
        setErroDoConteudo(null);
      },
    })),
  ];
  const restam = LIMITE_DO_POST - texto.length;
  return (
    <View style={[estilos.tela, { paddingTop: Platform.OS === 'ios' ? esp.xs : margens.top }]}>
      <Stack.Screen options={{ gestureEnabled: !limpo }} />
      <View style={estilos.barra}>
        <BotaoDeIcone icone="fechar" rotulo="Fechar" aoTocar={fechar} />
        <Text style={estilos.titulo} accessibilityRole="header">
          Nova conversa
        </Text>
        <Botao
          rotulo={publicando ? 'Publicando…' : 'Publicar'}
          tipo="destaque"
          carregando={publicando}
          desligado={!pronto}
          aoTocar={() => void enviar()}
          style={{ paddingHorizontal: esp.md }}
        />
      </View>
      <RolagemDeCampos contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: margens.bottom + esp.lg }]}>
        <TextInput
          value={texto}
          onChangeText={(t) => setTexto(t.slice(0, LIMITE_DO_POST))}
          placeholder="O que você quer contar aos líderes?"
          accessibilityLabel="O que você quer contar aos líderes?"
          accessibilityHint="Uma dúvida, algo que deu certo, uma situação difícil com a equipe"
          placeholderTextColor={cor.texto3}
          selectionColor={cor.destaque}
          multiline
          autoFocus
          maxLength={LIMITE_DO_POST}
          style={estilos.campo}
          textAlignVertical="top"
        />
        <Texto variante="legenda">Uma dúvida, algo que deu certo, uma situação difícil com a equipe…</Texto>
        {restam <= 300 ? (
          <Text style={[estilos.contador, restam <= 0 && { color: cor.erro }]} role="status">
            {restam <= 0
              ? `Você chegou ao limite de ${numero(LIMITE_DO_POST)} caracteres`
              : `Ainda cabem ${numero(restam)} caracteres`}
          </Text>
        ) : null}

        <View style={estilos.secao}>
          <Text style={estilos.rotulo}>Sobre qual conteúdo</Text>
          <Toque
            accessibilityRole="button"
            accessibilityLabel={`Sobre qual conteúdo: ${escolhido?.nome ?? 'nenhum'}`}
            onPress={() => setEscolhendo(true)}
            style={[estilos.escolha, !!erroDoConteudo && { borderColor: cor.erro }]}
          >
            <Icone nome="aulas" tamanho={20} cor={cor.texto2} />
            <Text style={estilos.textoDaEscolha} numberOfLines={1}>
              {escolhido ? nomeEmPartes(escolhido.nome)[0] : 'Escolher um conteúdo'}
            </Text>
            <Icone nome="baixo" tamanho={18} cor={cor.texto3} />
          </Toque>
          {erroDoConteudo ? (
            <Text style={estilos.erro} role="alert">
              {erroDoConteudo}
            </Text>
          ) : (
            <Texto variante="legenda">Opcional. A conversa aparece também na página do conteúdo.</Texto>
          )}
          {escolhido ? (
            <View style={estilos.paraComecar}>
              <Icone nome="ideia" tamanho={20} cor={cor.ouro} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={estilos.rotulo}>Para começar:</Text>
                <Texto>{roda.data?.perguntaParaComecar || PERGUNTA_PARA_COMECAR}</Texto>
              </View>
            </View>
          ) : null}
        </View>

        <View style={estilos.aviso}>
          <Icone nome="trancado" tamanho={18} cor={cor.texto3} />
          <Texto variante="legenda" style={{ flex: 1 }}>
            Só os líderes e mentores da comunidade e a equipe que cuida dela leem. Fale da situação, não da pessoa.
          </Texto>
        </View>
        {erro ? (
          <Text style={estilos.erro} role="alert">
            {erro}
          </Text>
        ) : null}
      </RolagemDeCampos>

      <Escolha aberta={escolhendo} rotulo="Sobre qual conteúdo" opcoes={opcoes} aoFechar={() => setEscolhendo(false)} />
      <Dialogo
        aberto={descartar}
        titulo="Descartar a conversa?"
        texto="O que você escreveu não fica guardado."
        sim="Descartar"
        nao="Continuar escrevendo"
        perigo
        aoConfirmar={() => {
          setDescartar(false);
          voltar();
        }}
        aoFechar={() => setDescartar(false)}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, paddingHorizontal: esp.xs, minHeight: 56 },
  titulo: { flex: 1, fontFamily: fonte.titulo, fontSize: 18, color: cor.texto },
  conteudo: { gap: esp.sm, padding: MARGEM },
  campo: {
    minHeight: 180,
    padding: 0,
    color: cor.texto,
    fontFamily: fonte.texto,
    fontSize: 18,
    lineHeight: 26,
  },
  contador: { fontFamily: fonte.textoMedio, fontSize: 13, color: cor.texto3 },
  secao: { gap: esp.xs, marginTop: esp.md },
  rotulo: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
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
  paraComecar: {
    flexDirection: 'row',
    gap: esp.sm,
    padding: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
    marginTop: esp.xs,
  },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, marginTop: esp.md },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, color: cor.erro },
});
