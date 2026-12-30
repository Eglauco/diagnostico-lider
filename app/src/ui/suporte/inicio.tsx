import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useEffectEvent, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APARELHO, enderecoDaPagina, VERSAO } from '@/api/cliente';
import { useCatalogo } from '@/api/consultas';
import { useSessao } from '@/api/sessao';
import {
  atualDe,
  comecar,
  guardarNoSuporte,
  lerInicio,
  rascunhoDoSuporte,
  useSuporte,
  type Envio,
} from '@/api/suporte';
import { rotaDoLink } from '@/dominio/links';
import { daParaEscrever, nomeDaTela, type AulaDoPedido, type Dica } from '@/dominio/suporte';
import { BotaoDeIcone, Falha, tocar, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { LARGURA_DO_TABLET, useLarguraDaColuna } from '@/ui/medidas';
import { useDuasColunas, useLarguraDaConversa } from '@/ui/mensagens/larga';
import { tom } from '@/ui/mensagens/tons';
import { SobeComOTeclado } from '@/ui/rolagem';
import { cor, esp, fonte, noPeDaTela } from '@/ui/tema';

import { abrirAtendimento } from './abrir';
import { Compositor } from './compositor';
import { SobreOSuporte } from './folhas';
import { HorarioDeAgora } from './horario';
import { DesenhoDoAssunto } from './icones-dos-assuntos';
import { RecadoDaEquipe } from './recado-da-equipe';
import { Rosto } from './rosto';

const ENTRE = 10;

/**
 * O começo de um atendimento: quem está do outro lado, quanto costuma levar, os assuntos com o que costuma resolver e o campo. A
 * pessoa pode ir direto ao campo: escolher o assunto só ajuda.
 */
export function InicioDoSuporte({
  aula,
  sobre,
  aoVoltar,
  aoMandar,
}: {
  /** A aula de onde a pessoa veio: vai junto, para ela não ter que contar. */
  aula: AulaDoPedido | null;
  /** O assunto que já vem escolhido ("video", de quem veio do player). */
  sobre?: string;
  aoVoltar: () => void;
  aoMandar: () => void;
}) {
  const margens = useSafeAreaInsets();
  const duas = useDuasColunas();
  const largura = useLarguraDaConversa();
  const coluna = useLarguraDaColuna();
  const { fontScale } = useWindowDimensions();
  const { titulos } = useCatalogo();
  const { primeiroNome } = useSessao();
  const inicio = useSuporte((s) => s.inicio);
  const erro = useSuporte((s) => s.erroDoInicio);
  const vimDe = useSuporte((s) => s.vimDe);
  const atual = useSuporte(atualDe);
  const assunto = useSuporte((s) => s.inicio?.assuntos.find((x) => x.id === s.assunto) ?? null);
  const [comContexto, setComContexto] = useState(true);
  const [folha, setFolha] = useState(false);
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  /** O assunto a que a tela já desceu: abrir uma dica muda a altura dele, e a pessoa continua onde está. */
  const desceuAte = useRef<number | null>(null);

  const temInicio = !!inicio;
  const escolherSozinho = useEffectEvent(() => {
    const doPedido = inicio?.assuntos.find((x) => x.icone === sobre);
    if (doPedido) useSuporte.setState({ assunto: doPedido.id });
  });
  useEffect(() => {
    if (sobre && temInicio) escolherSozinho();
  }, [sobre, temInicio]);

  const pe = noPeDaTela(margens.bottom, duas ? 18 : esp.xs);
  const margem = duas ? 32 : largura >= LARGURA_DO_TABLET ? 24 : esp.md;
  const util = Math.min(largura, coluna) - margem * 2;
  // Um embaixo do outro quando a letra do aparelho não deixa caber "Certificados" em meia tela.
  const colunas = util >= 560 ? 3 : util / fontScale < 240 ? 1 : 2;
  const doAssunto = Math.floor((util - ENTRE * (colunas - 1)) / colunas);

  const onde = aula ? null : nomeDaTela(vimDe, titulos);
  const vaiJunto = [aula?.texto ?? onde, APARELHO, `app ${VERSAO}`].filter(Boolean).join(' · ');
  // O de antes que ainda pede algo (a avaliação, a conversa que encerrou sem resposta) fica à mão, sem tomar o lugar do novo.
  const porVer = atual && !daParaEscrever(atual) && atual.estado?.barra ? atual : null;

  function mandar(envio: Envio): boolean {
    const foi = comecar(
      envio,
      assunto?.id ?? null,
      comContexto
        ? {
            onde,
            conteudo: aula?.conteudo ?? null,
            aula: aula?.aula ?? null,
            segundos: aula?.segundos ?? null,
            aparelho: APARELHO,
            versao: VERSAO,
          }
        : null,
    );
    if (!foi) return false;
    Keyboard.dismiss();
    useSuporte.setState({ assunto: null });
    aoMandar();
    return true;
  }

  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]}>
      {duas ? null : (
        <View style={estilos.barra}>
          <BotaoDeIcone icone="voltar" rotulo="Voltar" aoTocar={aoVoltar} />
          <Text style={estilos.nomeDaTela} accessibilityRole="header" numberOfLines={1}>
            Suporte
          </Text>
          {inicio?.total ? (
            <Toque
              accessibilityRole="button"
              onPress={() => router.push('/suporte/atendimentos')}
              style={estilos.daBarra}
            >
              <Text style={estilos.nomeDoLink}>Meus atendimentos</Text>
            </Toque>
          ) : null}
        </View>
      )}
      {!inicio ? (
        <View style={estilos.nada}>
          {erro ? (
            <Falha mensagem={erro} aoTentar={() => void lerInicio()} />
          ) : (
            <ActivityIndicator color={cor.texto2} size="large" accessibilityLabel="Abrindo o Suporte" />
          )}
        </View>
      ) : (
        <SobeComOTeclado style={{ flex: 1 }} barra={pe - esp.xs}>
          <ScrollView
            ref={rolagem}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={[
              estilos.miolo,
              { width: util + margem * 2, paddingHorizontal: margem, paddingTop: duas ? 28 : esp.xs },
              !inicio.ligado && { paddingBottom: margens.bottom + esp.lg },
            ]}
          >
            {inicio.aviso ? (
              <View style={estilos.aviso}>
                <RecadoDaEquipe texto={inicio.aviso} />
              </View>
            ) : null}
            {porVer ? (
              <Toque
                accessibilityRole="button"
                accessibilityLabel={`${porVer.estado?.barra?.texto}. Atendimento ${porVer.estado?.protocolo}`}
                onPress={() => {
                  tocar();
                  abrirAtendimento(porVer.id);
                }}
                style={estilos.porVer}
              >
                <Rosto quem={porVer.estado?.atendente ?? null} tamanho={40} />
                <View style={{ flex: 1 }}>
                  <Text style={estilos.nomeDoPorVer}>{porVer.estado?.barra?.texto}</Text>
                  <Text style={estilos.legenda}>Atendimento {porVer.estado?.protocolo}</Text>
                </View>
                <Icone nome="direita" tamanho={20} cor={cor.texto2} />
              </Toque>
            ) : null}

            <View style={estilos.gente} aria-hidden>
              {inicio.equipe.length ? (
                inicio.equipe
                  .slice(0, 4)
                  .map((q, i) => (
                    <Rosto
                      key={`${q.nome}-${i}`}
                      quem={q}
                      tamanho={56}
                      style={[estilos.umaPessoa, i > 0 && { marginLeft: -14 }]}
                    />
                  ))
              ) : (
                <Rosto quem={null} tamanho={56} />
              )}
            </View>
            <Text
              style={[estilos.titulo, largura >= LARGURA_DO_TABLET && estilos.tituloLargo]}
              accessibilityRole="header"
            >
              {primeiroNome ? `Oi, ${primeiroNome}!` : 'Oi!'} Como podemos ajudar?
            </Text>
            {duas ? null : <HorarioDeAgora f={inicio.funcionamento} aoTocar={() => setFolha(true)} />}
            <Text style={estilos.conta}>
              {!inicio.ligado
                ? `${duas ? 'O Suporte volta em breve. ' : ''}Enquanto isso, veja se uma destas respostas resolve.`
                : inicio.funcionamento.aberto
                  ? (inicio.media ?? inicio.atendendo)
                  : 'Pode escrever agora: o seu recado entra na fila, e avisamos quando respondermos.'}
            </Text>

            {assunto ? (
              <View
                key={assunto.id}
                style={{ width: '100%' }}
                onLayout={(e) => {
                  if (desceuAte.current === assunto.id) return;
                  desceuAte.current = assunto.id;
                  rolagem.current?.scrollTo({ y: e.nativeEvent.layout.y - 8, animated: true });
                }}
              >
                <View style={estilos.escolhido}>
                  <Text style={estilos.nomeDoEscolhido}>{assunto.nome}</Text>
                </View>
                <Toque
                  accessibilityRole="button"
                  onPress={() => {
                    tocar();
                    desceuAte.current = null;
                    useSuporte.setState({ assunto: null });
                  }}
                  style={estilos.trocar}
                >
                  <Text style={estilos.nomeDoLink}>Trocar o assunto</Text>
                </Toque>
                {assunto.dicas.length ? <Dicas dicas={assunto.dicas} /> : null}
                {inicio.ligado ? (
                  <Text style={estilos.siga}>
                    {assunto.dicas.length ? 'Não resolveu? Escreva' : 'Conte o que aconteceu'} aqui embaixo. A equipe já
                    recebe o assunto.
                  </Text>
                ) : null}
              </View>
            ) : (
              <View style={estilos.assuntos} accessibilityLabel="Escolha o assunto">
                {inicio.assuntos.map((s) => (
                  <Toque
                    key={s.id}
                    accessibilityRole="button"
                    onPress={() => {
                      tocar();
                      useSuporte.setState({ assunto: s.id });
                    }}
                    style={[estilos.assunto, { width: doAssunto }]}
                  >
                    <DesenhoDoAssunto icone={s.icone} tamanho={24} cor={cor.destaque} />
                    <Text style={estilos.nomeDoAssunto}>{s.nome}</Text>
                  </Toque>
                ))}
              </View>
            )}

            {inicio.ligado ? (
              <Toque accessibilityRole="button" onPress={() => setFolha(true)} style={estilos.registro}>
                <Text style={estilos.textoDoRegistro}>
                  A conversa fica registrada. Não envie senhas nem dados de cartão.{' '}
                  <Text style={{ textDecorationLine: 'underline' }}>Saiba mais</Text>
                </Text>
              </Toque>
            ) : null}
          </ScrollView>

          {inicio.ligado ? (
            <Compositor
              rotulo={
                assunto
                  ? 'Conte o que aconteceu'
                  : inicio.funcionamento.aberto
                    ? 'Escreva para o Suporte'
                    : 'Deixe o seu recado'
              }
              inicial={() => rascunhoDoSuporte(null)}
              pe={pe}
              largo={duas}
              aoEscrever={(texto) => guardarNoSuporte(null, texto)}
              aoMandar={mandar}
            >
              <View style={estilos.junto}>
                <Text style={[estilos.legenda, { flex: 1 }]}>
                  {comContexto ? (
                    <>
                      Vai junto, para a equipe entender: <Text style={estilos.oQueVai}>{vaiJunto}</Text>.
                    </>
                  ) : (
                    'Vai só o que você escrever.'
                  )}
                </Text>
                <Toque
                  accessibilityRole="button"
                  accessibilityLabel={comContexto ? 'Tirar o que vai junto' : 'Pôr de volta o que vai junto'}
                  onPress={() => {
                    tocar();
                    setComContexto(!comContexto);
                  }}
                  style={estilos.doJunto}
                >
                  <Text style={estilos.nomeDoLink}>{comContexto ? 'Tirar' : 'Pôr de volta'}</Text>
                </Toque>
              </View>
            </Compositor>
          ) : null}
        </SobeComOTeclado>
      )}
      <SobreOSuporte aberta={folha} aoFechar={() => setFolha(false)} />
    </View>
  );
}

/** O que costuma resolver, uma resposta aberta por vez. */
function Dicas({ dicas }: { dicas: Dica[] }) {
  const [aberta, setAberta] = useState<number | null>(null);
  return (
    <View style={estilos.dicas}>
      <Text style={estilos.tituloDasDicas} accessibilityRole="header">
        Isto costuma resolver
      </Text>
      {dicas.map((d, i) => (
        <View key={d.pergunta} style={i > 0 && estilos.entreDicas}>
          <Toque
            accessibilityRole="button"
            accessibilityState={{ expanded: aberta === i }}
            onPress={() => {
              tocar();
              setAberta(aberta === i ? null : i);
            }}
            style={estilos.pergunta}
          >
            <Text style={estilos.nomeDaPergunta}>{d.pergunta}</Text>
            <View style={aberta === i && { transform: [{ rotate: '180deg' }] }}>
              <Icone nome="baixo" tamanho={20} cor={cor.texto2} />
            </View>
          </Toque>
          {aberta === i ? (
            <View style={estilos.resposta}>
              <Text style={estilos.textoDaResposta}>{d.resposta}</Text>
              {d.link ? (
                <Toque accessibilityRole="link" onPress={() => seguir(d.link!)} style={estilos.link}>
                  <Text style={estilos.nomeDoLink}>{d.linkTexto}</Text>
                  <Icone nome="direita" tamanho={17} cor={cor.destaque} />
                </Toque>
              ) : null}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function seguir(link: string) {
  tocar();
  const rota = rotaDoLink(link);
  if (rota) router.push(rota);
  else void WebBrowser.openBrowserAsync(enderecoDaPagina(link)).catch(() => undefined);
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  barra: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingLeft: 2, paddingRight: 6 },
  nomeDaTela: { flex: 1, fontFamily: fonte.titulo, fontSize: 21, lineHeight: 27, color: cor.texto },
  daBarra: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 10 },
  nada: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  miolo: { alignSelf: 'center', alignItems: 'center', maxWidth: '100%', paddingBottom: esp.sm },
  aviso: { alignSelf: 'stretch', marginBottom: esp.md },
  porVer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: 12,
    minHeight: 64,
    marginBottom: esp.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: cor.camada2,
  },
  nomeDoPorVer: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  legenda: { fontFamily: fonte.texto, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  gente: { flexDirection: 'row', justifyContent: 'center' },
  umaPessoa: { borderRadius: 32, borderWidth: 3, borderColor: cor.fundo, width: 62, height: 62, padding: 0 },
  titulo: {
    maxWidth: 420,
    marginTop: esp.sm,
    marginBottom: esp.sm,
    textAlign: 'center',
    fontFamily: fonte.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.4,
    color: cor.texto,
  },
  tituloLargo: { maxWidth: 560, fontSize: 32, lineHeight: 37 },
  conta: {
    maxWidth: 460,
    marginTop: esp.sm,
    textAlign: 'center',
    fontFamily: fonte.texto,
    fontSize: 15,
    lineHeight: 22,
    color: cor.texto2,
  },
  assuntos: { flexDirection: 'row', flexWrap: 'wrap', gap: ENTRE, alignSelf: 'stretch', marginTop: esp.lg },
  assunto: {
    minHeight: 88,
    justifyContent: 'space-between',
    gap: 10,
    padding: 14,
    borderRadius: 16,
    backgroundColor: cor.camada,
  },
  nomeDoAssunto: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  escolhido: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    marginTop: esp.lg,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomRightRadius: 6,
    backgroundColor: tom.minha,
  },
  nomeDoEscolhido: { fontFamily: fonte.textoMedio, fontSize: 16, lineHeight: 22, color: cor.texto },
  trocar: { alignSelf: 'flex-end', minHeight: 48, justifyContent: 'center', paddingHorizontal: 6 },
  nomeDoLink: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: cor.destaque },
  dicas: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4, borderRadius: 18, backgroundColor: cor.camada },
  tituloDasDicas: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  entreDicas: { borderTopWidth: 1, borderTopColor: cor.linha },
  pergunta: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  nomeDaPergunta: { flex: 1, fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.texto },
  resposta: { paddingBottom: 12 },
  textoDaResposta: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 48, paddingRight: 8 },
  siga: { marginTop: esp.md, fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  registro: { minHeight: 48, justifyContent: 'center', marginTop: esp.sm, paddingHorizontal: 8 },
  textoDoRegistro: {
    textAlign: 'center',
    fontFamily: fonte.texto,
    fontSize: 13,
    lineHeight: 18,
    color: cor.texto3,
  },
  junto: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingBottom: 4 },
  oQueVai: { fontFamily: fonte.textoForte, color: cor.texto },
  doJunto: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 10 },
});
