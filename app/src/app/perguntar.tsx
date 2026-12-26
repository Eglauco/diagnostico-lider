import { useQueryClient } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCatalogo } from '@/api/consultas';
import { deixarRecado, falhaDe, perguntar, perguntarDeNovo, usePerguntasDaAula } from '@/api/perguntas';
import { convidarParaOPush } from '@/api/push';
import { apagarRascunho, gravarRascunhos, guardarRascunho, lerRascunho } from '@/api/rascunhos';
import { useSessao } from '@/api/sessao';
import { levarTexto } from '@/api/suporte';
import type { QuemVeONome } from '@/api/tipos';
import { aulasDe, conteudosDoMentor, disponivel, primeiroNome, rotuloDaAula, umVideoSo } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';
import { numero } from '@/dominio/formatos';
import { aulaParaPerguntar } from '@/dominio/mentores';
import { LIMITE_DA_PERGUNTA, pontoDoVideo, QUEM_VE_O_NOME } from '@/dominio/perguntas';
import { sobreAAula } from '@/dominio/suporte';
import { Botao, BotaoDeIcone, Texto, tocar, Toque } from '@/ui/base';
import { voltar } from '@/ui/cabecalho';
import { Escolha } from '@/ui/escolha';
import { Folha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { useColuna } from '@/ui/medidas';
import { Opcoes } from '@/ui/opcoes';
import { RolagemDeCampos } from '@/ui/rolagem';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/**
 * Escrever uma pergunta ao mentor da aula, numa tela só para isso: ela fica na aula, para todos. O que é sobre a plataforma
 * (acesso, vídeo, certificado) vai para o Suporte, com a aula e com o que a pessoa já escreveu. Com continua, é o "Perguntar
 * de novo" de uma conversa. O texto fica guardado no aparelho até ser enviado: fechar não apaga. Com mentor (da página dele),
 * a pessoa escolhe aqui mesmo de qual conteúdo e de qual aula é a dúvida, e o texto acompanha a mudança.
 */
export default function Perguntar() {
  const { em, continua, mentor, ...daRota } = useLocalSearchParams<{
    conteudo?: string;
    aula?: string;
    em?: string;
    continua?: string;
    mentor?: string;
  }>();
  const [onde, setOnde] = useState({ conteudo: daRota.conteudo, aula: daRota.aula });
  const { conteudo, aula: aulaId } = onde;
  const margens = useSafeAreaInsets();
  const coluna = useColuna();
  const consultas = useQueryClient();
  const { catalogo, titulos, titulo } = useCatalogo();
  const progresso = useEstado((e) => e.dados.progresso);
  const { pessoa } = useSessao();
  const dono = pessoa?.email ?? '';
  const naAula = !!conteudo && !!aulaId && !continua;
  const chave = continua
    ? `de-novo|${continua}`
    : mentor
      ? `pergunta|mentor|${mentor}`
      : `pergunta|${conteudo}|${aulaId}`;

  const [texto, setTexto] = useState(() => lerRascunho(dono, chave));
  const [quemVe, setQuemVe] = useState<QuemVeONome>('NINGUEM');
  const [marcarPonto, setMarcarPonto] = useState(true);
  const [escolhendoNome, setEscolhendoNome] = useState(false);
  const [escolhendo, setEscolhendo] = useState<'conteudo' | 'aula' | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => gravarRascunhos, []);

  const mentorResponde = usePerguntasDaAula(naAula ? conteudo : undefined, aulaId).data?.mentorResponde ?? true;
  const t = titulo(conteudo);
  const aula = t ? aulasDe(t).find((a) => a.id === aulaId) : undefined;
  const nomeDaAula = !t || !aula ? '' : umVideoSo(t) ? t.nome : `${rotuloDaAula(t, aula)} · ${aula.nome}`;
  const m = mentor ? catalogo?.mentores.find((x) => x.id === mentor) : undefined;
  const doMentor = m ? conteudosDoMentor(m, titulos).filter((c) => disponivel(c) && aulasDe(c).length > 0) : [];
  const segundos = Math.floor(Number(em) || 0);
  const temPonto = naAula && segundos >= 1;
  const nomeDaEscolha = QUEM_VE_O_NOME.find((q) => q.id === quemVe)!;

  function escreveu(novo: string) {
    setTexto(novo);
    setErro(null);
    guardarRascunho(dono, chave, novo);
  }

  /** O Suporte abre sabendo qual é a aula, e o que a pessoa já escreveu vai com ela. */
  function falarComOSuporte() {
    tocar();
    if (levarTexto(texto)) apagarRascunho(dono, chave);
    router.replace(sobreAAula(conteudo!, aulaId!, temPonto && marcarPonto ? segundos : 0));
  }

  async function enviar() {
    if (enviando) return;
    const limpo = texto.trim();
    if (!limpo) {
      setErro('Escreva a sua dúvida antes de enviar.');
      campo.current?.focus();
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      if (continua) {
        await perguntarDeNovo(consultas, continua, limpo);
      } else {
        await perguntar(consultas, {
          conteudo: conteudo!,
          aula: aulaId!,
          texto: limpo,
          noVideo: temPonto && marcarPonto ? segundos : null,
          quemVeONome: quemVe,
        });
      }
      apagarRascunho(dono, chave);
      tocar(true);
      deixarRecado(
        continua
          ? 'Pergunta enviada. Quando a resposta chegar, você recebe um aviso.'
          : `Pergunta enviada. Quando a resposta chegar, você recebe um aviso e ela aparece ${mentor ? 'na aula' : 'aqui'}.`,
      );
      voltar();
      // Depois que a lista com a pergunta aparecer.
      convidarParaOPush('pergunta', 1500);
    } catch (e) {
      setErro(falhaDe(e, 'Não deu para enviar a sua pergunta. O texto continua no campo: tente de novo.'));
      setEnviando(false);
    }
  }

  const rotulo = continua ? 'O que ainda ficou em dúvida?' : 'Sua dúvida sobre esta aula';

  // Sem uma aula, não há a quem perguntar aqui: quem quer falar com a equipe fala com o Suporte.
  if (!naAula && !continua) return <Redirect href="/suporte" />;

  return (
    <View style={[estilos.tela, { paddingTop: Platform.OS === 'ios' ? esp.xs : margens.top }]}>
      <View style={estilos.barra}>
        <BotaoDeIcone icone="fechar" rotulo="Fechar" aoTocar={voltar} />
        <Text style={estilos.titulo} accessibilityRole="header" numberOfLines={1}>
          {continua ? 'Perguntar de novo' : m ? `Perguntar a ${primeiroNome(m.nome)}` : 'Tirar uma dúvida'}
        </Text>
        <Botao
          rotulo="Enviar"
          tipo="destaque"
          carregando={enviando}
          aoTocar={() => void enviar()}
          style={{ paddingHorizontal: esp.md }}
        />
      </View>
      <RolagemDeCampos contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: margens.bottom + esp.xl }]}>
        {m && t ? (
          <View style={{ gap: esp.xs }}>
            <Text style={estilos.rotulo}>Sobre qual aula é a sua dúvida?</Text>
            <LinhaDeEscolha
              rotulo="Conteúdo"
              valor={t.nome}
              aoMudar={doMentor.length > 1 ? () => setEscolhendo('conteudo') : undefined}
            />
            {umVideoSo(t) || !aula ? null : (
              <LinhaDeEscolha
                rotulo={`Aula · ${rotuloDaAula(t, aula)}`}
                valor={aula.nome}
                aoMudar={aulasDe(t).length > 1 ? () => setEscolhendo('aula') : undefined}
              />
            )}
          </View>
        ) : nomeDaAula ? (
          <Texto variante="legenda">{nomeDaAula}</Texto>
        ) : null}
        {naAula ? (
          <Toque
            accessibilityRole="link"
            accessibilityLabel="É sobre a plataforma? Acesso, vídeo, certificado: fale com o Suporte"
            onPress={falarComOSuporte}
            style={estilos.linha}
          >
            <Icone nome="suporte" tamanho={22} cor={cor.destaque} />
            <Text style={[estilos.explica, { flex: 1 }]}>
              <Text style={{ fontFamily: fonte.textoForte, color: cor.texto }}>É sobre a plataforma?</Text> Acesso,
              vídeo, certificado: <Text style={estilos.mudar}>fale com o Suporte</Text>
            </Text>
            <Icone nome="direita" tamanho={18} cor={cor.texto3} />
          </Toque>
        ) : null}

        <View style={{ gap: esp.xs }}>
          <Text style={estilos.rotulo}>{rotulo}</Text>
          <TextInput
            ref={campo}
            value={texto}
            onChangeText={escreveu}
            accessibilityLabel={rotulo}
            selectionColor={cor.destaque}
            multiline
            autoFocus={!naAula}
            autoCapitalize="sentences"
            maxLength={LIMITE_DA_PERGUNTA}
            textAlignVertical="top"
            style={[estilos.campo, !!erro && { borderColor: cor.erro }]}
          />
          <View style={estilos.sobOCampo}>
            {erro ? (
              <Text style={estilos.erro} role="alert">
                {erro}
              </Text>
            ) : (
              <View style={{ flex: 1 }} />
            )}
            <Text style={estilos.contador}>
              {numero(texto.length)} de {numero(LIMITE_DA_PERGUNTA)}
            </Text>
          </View>
        </View>

        {temPonto ? (
          <View style={estilos.linha}>
            <Text style={estilos.nomeDaLinha} nativeID="marcar-ponto">
              Marcar o ponto do vídeo ({pontoDoVideo(segundos)})
            </Text>
            <Switch
              value={marcarPonto}
              onValueChange={(v) => {
                tocar();
                setMarcarPonto(v);
              }}
              accessibilityLabelledBy="marcar-ponto"
              accessibilityLabel={`Marcar o ponto do vídeo, ${pontoDoVideo(segundos)}`}
              trackColor={{ true: cor.destaque, false: cor.camada3 }}
              thumbColor={cor.texto}
            />
          </View>
        ) : null}

        {naAula ? (
          <Toque
            accessibilityRole="button"
            accessibilityLabel={`Quem vê o seu nome? ${nomeDaEscolha.nome}. ${nomeDaEscolha.explica} Toque para mudar`}
            onPress={() => setEscolhendoNome(true)}
            style={estilos.linha}
          >
            <Icone nome={quemVe === 'TODOS' ? 'pessoa' : 'trancado'} tamanho={20} cor={cor.texto2} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={estilos.nomeDaLinha}>
                Quem vê o seu nome: {nomeDaEscolha.nome.toLocaleLowerCase('pt-BR')}
              </Text>
              <Text style={estilos.explica}>{nomeDaEscolha.explica}</Text>
            </View>
            <Text style={estilos.mudar}>Mudar</Text>
          </Toque>
        ) : null}

        <Texto variante="legenda">
          {continua
            ? 'A sua pergunta entra na mesma conversa, embaixo da resposta.'
            : `A pergunta e a resposta ficam na aula, para todos.${mentorResponde ? '' : ' Por enquanto, quem responde aqui é a equipe da plataforma.'}`}
        </Texto>
      </RolagemDeCampos>

      <Escolha
        aberta={escolhendo === 'conteudo'}
        rotulo="Conteúdo da sua dúvida"
        opcoes={doMentor.map((c) => ({
          chave: c.id,
          rotulo: c.nome,
          ativa: c.id === conteudo,
          aoEscolher: () => {
            if (c.id !== conteudo) setOnde({ conteudo: c.id, aula: aulaParaPerguntar(c, progresso)?.id });
          },
        }))}
        aoFechar={() => setEscolhendo(null)}
      />
      <Escolha
        aberta={escolhendo === 'aula'}
        rotulo="Aula da sua dúvida"
        opcoes={(t ? aulasDe(t) : []).map((a) => ({
          chave: a.id,
          rotulo: a.nome,
          ativa: a.id === aulaId,
          aoEscolher: () => setOnde({ conteudo, aula: a.id }),
        }))}
        aoFechar={() => setEscolhendo(null)}
      />
      <Folha aberta={escolhendoNome} titulo="Quem vê o seu nome?" aoFechar={() => setEscolhendoNome(false)}>
        <View style={{ paddingHorizontal: esp.md, paddingTop: esp.xs }}>
          <Opcoes
            rotulo="Quem vê o seu nome?"
            opcoes={QUEM_VE_O_NOME}
            escolha={quemVe}
            aoEscolher={(q) => {
              setQuemVe(q);
              setEscolhendoNome(false);
            }}
          />
        </View>
      </Folha>
    </View>
  );
}

/** O conteúdo ou a aula da dúvida, com o Mudar quando há outro para escolher. */
function LinhaDeEscolha({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar?: () => void }) {
  const dentro = (
    <>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={estilos.explica}>{rotulo}</Text>
        <Text style={estilos.valor}>{valor}</Text>
      </View>
      {aoMudar ? <Text style={estilos.mudar}>Mudar</Text> : null}
    </>
  );
  return aoMudar ? (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={`${rotulo}: ${valor}. Toque para mudar`}
      onPress={() => {
        tocar();
        aoMudar();
      }}
      style={estilos.linha}
    >
      {dentro}
    </Toque>
  ) : (
    <View style={estilos.linha}>{dentro}</View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, paddingHorizontal: esp.xs, minHeight: 56 },
  titulo: { flex: 1, fontFamily: fonte.titulo, fontSize: 18, color: cor.texto },
  conteudo: { gap: esp.md, padding: MARGEM },
  rotulo: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  explica: { fontFamily: fonte.texto, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  campo: {
    minHeight: 150,
    padding: esp.sm,
    borderRadius: raio.campo,
    borderWidth: 1.5,
    borderColor: cor.linhaForte,
    backgroundColor: cor.camada2,
    color: cor.texto,
    fontFamily: fonte.texto,
    fontSize: 17,
    lineHeight: 25,
  },
  sobOCampo: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
  erro: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
  contador: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 20, color: cor.texto3 },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 60,
    paddingHorizontal: esp.sm,
    paddingVertical: esp.xs,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
  nomeDaLinha: { flex: 1, fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  valor: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  mudar: { fontFamily: fonte.textoForte, fontSize: 14, color: cor.destaque },
});
