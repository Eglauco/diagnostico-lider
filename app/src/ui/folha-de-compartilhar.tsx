import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { useInicioDasMensagens } from '@/api/mensagens';
import { umVideoSo, type Aula, type Titulo } from '@/dominio/catalogo';
import { formatarTempo } from '@/dominio/formatos';
import { comPonto, comQuemDividir, LIMITE_DA_MENSAGEM, trechoDe, type InicioDasMensagens } from '@/dominio/mensagens';

import { Botao, Chip, Texto, tocar } from './base';
import { compartilharFora, useCompartilhando } from './compartilhar';
import { depoisDeFechar, Folha, OpcaoDaFolha } from './folha';
import { abrirConversa } from './mensagens/abrir';
import { AulaEscolhida } from './mensagens/linha-da-aula';
import { EsqueletoDosRostos, ParaQuem, useMandarPara, useNaOrdemDeAgora } from './mensagens/para-quem';
import { avisarNoApp } from './recado-do-app';
import { cor, esp, fonte, raio } from './tema';

/** Antes disto, o ponto em que a pessoa está é o começo da aula. */
const NO_COMECO = 5;

/** No meio de um envio ela espera: fechada, um "não deu" ficaria sem ninguém ver. saiu: a pessoa seguiu para outro lugar. */
function fechar(saiu = false) {
  if (!useCompartilhando.getState().mandando) useCompartilhando.setState({ aberta: false, saiu });
}

/** Por que ainda não dá para mandar numa conversa, e a tela que resolve. Nulo: é só escolher com quem. */
function oQueFalta(d: InicioDasMensagens): { explica: string; rota: Href } | null {
  const { ligadas, suspensaAte } = d.ajustes;
  if (suspensaAte) return { explica: 'As suas mensagens estão pausadas', rota: '/mensagens' };
  if (ligadas === null) return { explica: 'Ative as mensagens primeiro', rota: '/mensagens' };
  if (!ligadas) return { explica: 'As suas mensagens estão desligadas', rota: '/mensagens' };
  if (!comQuemDividir(d.conversas).length) return { explica: 'Comece uma conversa primeiro', rota: '/mensagens/nova' };
  return null;
}

/**
 * Compartilhar um conteúdo ou a aula que está na tela: os rostos de quem já conversa com a pessoa e, como sempre, os outros
 * apps do aparelho. Fica na raiz, por cima de qualquer tela (a página do conteúdo, os Clipes e o player).
 */
export function FolhaDeCompartilhar() {
  const { aberta, titulo, aula, ponto } = useCompartilhando();
  const caminho = usePathname();
  // Quem troca de tela pelo toque numa notificação não leva a folha junto; quem sai da conta, também não.
  useEffect(() => () => fechar(true), [caminho]);
  useEffect(() => () => useCompartilhando.setState({ aberta: false, mandando: false }), []);
  return (
    <Folha aberta={aberta} titulo="Compartilhar" aoFechar={() => fechar()}>
      {titulo ? <Destinos titulo={titulo} aula={aula} ponto={ponto} /> : null}
    </Folha>
  );
}

function Destinos({ titulo: t, aula, ponto = 0 }: { titulo: Titulo; aula?: Aula; ponto?: number }) {
  const inicio = useInicioDasMensagens();
  const falta = inicio.data ? oQueFalta(inicio.data) : null;
  const pessoas = useNaOrdemDeAgora(inicio.data && !falta ? comQuemDividir(inicio.data.conversas) : []);
  const { escolhidas, escolher, quem, texto, setTexto, dica, enviando, erro, mandar } = useMandarPara(pessoas);
  const [doPonto, setDoPonto] = useState(false);
  const segundos = doPonto ? ponto : undefined;
  const trecho = trechoDe(t, aula, segundos ?? null);
  // Num conteúdo de um vídeo só, a aula é o próprio conteúdo.
  const ehAula = !!aula && !umVideoSo(t);
  const poucaAltura = useWindowDimensions().height < POUCA_ALTURA;

  function comecarEm(noPonto: boolean) {
    tocar();
    setDoPonto(noPonto);
  }

  /** A folha sai antes de a outra tela (ou a janela do aparelho) entrar. */
  const irPara = (acao: () => void) => () => {
    tocar();
    fechar(true);
    depoisDeFechar(acao);
  };

  async function enviar() {
    useCompartilhando.setState({ mandando: true });
    const foram = await mandar(trecho);
    useCompartilhando.setState({ mandando: false });
    if (!foram) return;
    fechar();
    avisarNoApp({
      texto: comPonto(`${ehAula ? 'Aula enviada' : 'Conteúdo enviado'} para ${quem}`),
      acao: {
        rotulo: 'Ver',
        aoTocar: () => (foram.length === 1 ? abrirConversa(foram[0].codigo) : router.push('/mensagens')),
      },
    });
  }

  return (
    <>
      <ScrollView
        style={estilos.rolagem}
        contentContainerStyle={[estilos.conteudo, poucaAltura && { flexDirection: 'column-reverse' }]}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <AulaEscolhida trecho={trecho} />
        {aula && ponto >= NO_COMECO ? (
          <View style={estilos.comecos} accessibilityLabel="De onde o vídeo começa">
            <Chip rotulo="Do começo" ativo={!doPonto} aoTocar={() => comecarEm(false)} />
            <Chip rotulo={`A partir de ${formatarTempo(ponto)}`} ativo={doPonto} aoTocar={() => comecarEm(true)} />
          </View>
        ) : null}
        {pessoas.length || inicio.isPending ? (
          <View style={estilos.conversas}>
            <Texto variante="corpoForte" accessibilityRole="header">
              Nas suas conversas
            </Texto>
            {pessoas.length ? (
              <ParaQuem
                pessoas={pessoas}
                escolhidas={escolhidas}
                rotulo="Nas suas conversas"
                recuo={RECUO}
                desligado={enviando}
                aoEscolher={escolher}
              />
            ) : (
              <EsqueletoDosRostos />
            )}
          </View>
        ) : null}
      </ScrollView>
      <View style={poucaAltura ? null : estilos.pe}>
        {escolhidas.length ? (
          <View style={estilos.envio}>
            <TextInput
              value={texto}
              onChangeText={setTexto}
              placeholder={dica}
              placeholderTextColor={cor.texto3}
              accessibilityLabel="Escreva algo, se quiser"
              selectionColor={cor.destaque}
              multiline
              editable={!enviando}
              autoCapitalize="sentences"
              maxLength={LIMITE_DA_MENSAGEM}
              textAlignVertical="top"
              style={[estilos.recado, poucaAltura && { minHeight: 48 }]}
            />
            {erro ? (
              <Text style={estilos.erro} role="alert" accessibilityLiveRegion="polite">
                {erro}
              </Text>
            ) : null}
            <Botao
              rotulo={`Mandar para ${quem}`}
              tipo="destaque"
              icone="enviar"
              carregando={enviando}
              aoTocar={() => void enviar()}
              cheio
            />
          </View>
        ) : (
          <>
            {pessoas.length ? (
              poucaAltura ? null : (
                <View style={estilos.convite}>
                  <Text style={estilos.textoDoConvite}>
                    Toque em quem vai gostar {ehAula ? 'desta aula' : 'deste conteúdo'}.
                  </Text>
                </View>
              )
            ) : falta ? (
              <OpcaoDaFolha
                icone="conversa"
                nome="Mandar para um líder"
                explica={falta.explica}
                aoTocar={irPara(() => router.push(falta.rota))}
              />
            ) : inicio.isError && !inicio.data ? (
              <OpcaoDaFolha
                icone="conversa"
                nome="Mandar para um líder"
                explica="Não deu para abrir as conversas. Toque para tentar de novo"
                aoTocar={() => void inicio.refetch()}
              />
            ) : null}
            <OpcaoDaFolha
              icone="compartilhar"
              nome="Outros apps"
              explica="WhatsApp, e-mail e outros"
              aoTocar={irPara(() => void compartilharFora(t, aula, segundos))}
            />
          </>
        )}
      </View>
    </>
  );
}

/** Do lado da folha até o texto: a mesma linha do título dela. */
const RECUO = esp.lg;
/** Num celular deitado, os rostos vêm antes do cartão e o pé encolhe: são eles que precisam aparecer sem rolar. */
const POUCA_ALTURA = 480;

const estilos = StyleSheet.create({
  // De ponta a ponta da folha, que tem a própria margem: os rostos passam por baixo dela.
  rolagem: { flexGrow: 0, flexShrink: 1, marginHorizontal: -esp.xs },
  conteudo: { paddingHorizontal: RECUO, paddingTop: esp.xxs, paddingBottom: esp.xs },
  comecos: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.xs, marginTop: esp.sm },
  conversas: { marginTop: 20 },
  // A mesma altura antes e depois de escolher alguém: os rostos não saem do lugar entre um toque e outro.
  pe: { minHeight: 144, justifyContent: 'flex-end' },
  convite: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: esp.md },
  textoDoConvite: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 22, color: cor.texto2 },
  envio: { gap: esp.sm, paddingTop: esp.sm, paddingHorizontal: esp.md },
  recado: {
    minHeight: 72,
    maxHeight: 116,
    paddingHorizontal: 14,
    paddingVertical: esp.sm,
    borderRadius: raio.campo,
    borderWidth: 1,
    borderColor: cor.linhaForte,
    backgroundColor: cor.camada,
    color: cor.texto,
    fontFamily: fonte.texto,
    fontSize: 16,
    lineHeight: 22,
  },
  erro: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 20, color: cor.erro },
});
