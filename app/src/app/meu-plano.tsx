import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { falhaDe } from '@/api/perguntas';
import { useAcoesDoPlano, useMeuPlano } from '@/api/planos';
import type { MinhaAssinatura, PaginaDosPlanos } from '@/api/tipos';
import { contagem } from '@/dominio/formatos';
import { diaDoPlano, type EstadoDaAssinatura, type EstadoDaCobranca } from '@/dominio/planos';
import { SOBRE_O_PLANO } from '@/dominio/suporte';
import { Botao, Falha, Texto, Toque } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Icone } from '@/ui/icones';
import { useColuna, useOQueFlutua } from '@/ui/medidas';
import { LinksDaCompra, RecadoDaCompra } from '@/ui/planos/compra';
import { ConviteDoPlano, useTemConvite } from '@/ui/planos/convite-do-plano';
import { abrirNaLoja, pedirDeVolta } from '@/ui/planos/na-loja';
import { EncerrarAssinatura, type ComoEncerrar } from '@/ui/planos/encerrar-assinatura';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

const ESTADOS: Record<EstadoDaAssinatura, string> = {
  PENDENTE: 'Esperando o pagamento',
  ATIVA: 'Ativa',
  ATRASADA: 'Pagamento não aprovado',
  SUSPENSA: 'Pausada',
  CANCELADA: 'Cancelada',
  ENCERRADA: 'Encerrada',
};
const COBRANCAS: Record<EstadoDaCobranca, string> = {
  ABERTA: 'A pagar',
  EM_ANALISE: 'Em análise',
  PAGA: 'Paga',
  FALHOU: 'Não aprovada',
  DEVOLVIDA: 'Devolvida',
  CONTESTADA: 'Em contestação',
  CANCELADA: 'Cancelada',
};

/** A situação, numa ou duas frases. O dia vai em negrito, onde ele é a notícia. */
function situacao(p: PaginaDosPlanos, a: MinhaAssinatura | null): ReactNode {
  const { meu } = p;
  const loja = a?.loja;
  if (meu.emAnalise && (a?.estado === 'ATRASADA' || a?.estado === 'SUSPENSA'))
    return `Seu pagamento está em análise. Não precisa pagar de novo: se ele não for aprovado, avisamos você.${a.estado === 'SUSPENSA' ? ` Assim que for aprovado, os conteúdos do ${p.pago.nome} voltam a abrir.` : ''}`;
  switch (a?.estado) {
    case 'ATIVA':
      return (
        <>
          Próxima cobrança em <Dia>{a.valeAte}</Dia>
          {loja ? `, ${loja.onde.replace(/^n/, 'pel')}` : ''}.
        </>
      );
    case 'ATRASADA':
      return loja ? (
        <>
          O último pagamento não foi aprovado. Atualize a forma de pagamento {loja.onde} até <Dia>{a.abreAte}</Dia> para
          continuar assistindo a tudo.
        </>
      ) : (
        <>
          O último pagamento não foi aprovado. Seu acesso continua até <Dia>{a.abreAte}</Dia>. As instruções estão no
          seu e-mail.
        </>
      );
    case 'SUSPENSA':
      return `O pagamento não foi aprovado, e os conteúdos do ${p.pago.nome} estão fechados. O seu progresso está guardado${loja ? `: atualize a forma de pagamento ${loja.onde} e tudo volta a abrir.` : ', e tudo volta a abrir assim que ele for feito. As instruções estão no seu e-mail.'}`;
    case 'CANCELADA':
      return (
        <>
          Você assiste a tudo até <Dia>{a.abreAte ?? a.valeAte}</Dia>. Depois, sua conta continua no plano{' '}
          {p.gratuito.nome.toLowerCase()}, com a sua lista, o seu progresso e os seus certificados.
        </>
      );
  }
  switch (meu.motivo) {
    case 'EQUIPE':
      return 'Você é da equipe: todos os conteúdos estão abertos.';
    case 'MENTOR':
      return 'Você é mentor aqui: todos os conteúdos estão abertos.';
    case 'CORTESIA':
      return `A equipe abriu todos os conteúdos para você${meu.ate ? `, até ${diaDoPlano(meu.ate)}` : ''}. Sem cobrança nenhuma.`;
  }
  if (p.situacao === 'DESLIGADO')
    return 'Por enquanto, todos os conteúdos estão abertos para todos. Não há nada a pagar.';
  return `Você assiste a ${contagem(p.conteudos.abertos, 'conteúdo inteiro', 'conteúdos inteiros')} e usa tudo do app. O ${p.pago.nome} abre os outros ${p.conteudos.exclusivos}.`;
}

const Dia = ({ children }: { children: string | null }) => <Text style={estilos.dia}>{diaDoPlano(children)}</Text>;

/**
 * Meu plano: qual é, até quando vale, a próxima cobrança, como se paga e o que já foi cobrado. Cancelar e desistir ficam à vista,
 * sem falar com ninguém. O mesmo do site (portal/planos/meu-plano-pagina.ts). O que só a loja do celular faz abre nela; o pagamento de
 * quem assinou no site se acerta por lá, e o caminho está no e-mail da pessoa: o app não leva a pagar fora dele.
 */
export default function MeuPlano() {
  const { fontScale } = useWindowDimensions();
  const consulta = useMeuPlano({ aoAbrir: true });
  const { voltar } = useAcoesDoPlano();
  const margens = useSafeAreaInsets();
  const flutua = useOQueFlutua();
  const coluna = useColuna();
  const [encerrando, setEncerrando] = useState<{ como: ComoEncerrar; assinatura: MinhaAssinatura } | null>(null);
  const [folha, setFolha] = useState(false);
  /** O que acabou de ser pedido, com o número que comprova. */
  const [feito, setFeito] = useState<{ como: ComoEncerrar; protocolo: string } | null>(null);
  const [reativando, setReativando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);

  const p = consulta.data;
  const daVez = p?.meu.assinatura;
  // A que acabou e a que ainda não foi paga não aparecem aqui.
  const a = daVez && daVez.estado !== 'PENDENTE' && daVez.estado !== 'ENCERRADA' ? daVez : null;
  const atencao = a?.estado === 'ATRASADA' || a?.estado === 'SUSPENSA';
  const loja = a?.loja ?? null;
  // A App Store não deixa ninguém cancelar pela pessoa. O Google deixa: o cancelar é aqui, e o resto, lá.
  const naLoja = !!loja && (atencao || a?.estado === 'CANCELADA' || !a?.podeCancelar);
  const convite = useTemConvite();
  const semAssinar = !a && !!p && p.situacao !== 'DESLIGADO' && (p.meu.motivo === 'GRATUITO' || p.meu.podeAssinar);

  function encerrar(como: ComoEncerrar) {
    setEncerrando({ como, assinatura: a! });
    setFolha(true);
  }

  async function reativar() {
    if (reativando) return;
    setReativando(true);
    setFalha(null);
    try {
      await voltar();
      setFeito(null);
    } catch (e) {
      setFalha(falhaDe(e, 'Não deu para reativar agora. Tente de novo.'));
    } finally {
      setReativando(false);
    }
  }

  return (
    <View style={estilos.tela}>
      <Cabecalho titulo="Meu plano" />
      {consulta.isError && !p ? (
        <Falha
          mensagem="Não deu para carregar o seu plano agora. Confira a conexão e tente de novo."
          aoTentar={() => void consulta.refetch()}
        />
      ) : !p ? (
        <ActivityIndicator
          color={cor.texto}
          style={{ marginTop: esp.xl }}
          accessibilityLabel="Carregando o seu plano"
        />
      ) : (
        <ScrollView
          contentContainerStyle={[estilos.conteudo, coluna, { paddingBottom: margens.bottom + esp.xl + flutua }]}
          refreshControl={
            <RefreshControl
              refreshing={consulta.isRefetching}
              onRefresh={() => void consulta.refetch()}
              tintColor={cor.texto}
              colors={[cor.destaque]}
              progressBackgroundColor={cor.camada2}
            />
          }
        >
          <View style={estilos.cartao}>
            <View style={estilos.topo}>
              <Texto variante="titulo" accessibilityRole="header">
                {a ? p.pago.nome : p.situacao === 'DESLIGADO' ? 'Tudo aberto' : p.meu.nome}
              </Texto>
              {a ? (
                <Etiqueta tom={atencao ? 'atencao' : a.estado === 'CANCELADA' ? 'neutra' : 'boa'}>
                  {atencao && p.meu.emAnalise ? 'Pagamento em análise' : ESTADOS[a.estado]}
                </Etiqueta>
              ) : p.meu.motivo === 'CORTESIA' ? (
                <Etiqueta tom="boa">Cortesia</Etiqueta>
              ) : null}
            </View>
            {a ? <Text style={estilos.preco}>{a.preco}</Text> : null}
            <Texto style={estilos.diz}>{situacao(p, a)}</Texto>
            {p.meu.emAnalise && !atencao ? (
              <Texto style={estilos.diz}>
                <Text style={estilos.dia}>Seu pagamento está em análise.</Text> Não precisa pagar de novo:{' '}
                {a ? 'se ele não for aprovado, avisamos você.' : 'a resposta chega por e-mail e no sino.'}
              </Texto>
            ) : null}

            {feito ? (
              <View style={estilos.feito} accessibilityLiveRegion="polite">
                <Icone nome="check" tamanho={20} cor={cor.sucesso} negrito />
                <Texto style={[estilos.diz, { flex: 1 }]}>
                  {feito.como === 'desistir'
                    ? 'Pedido registrado. O valor volta inteiro, pela mesma forma de pagamento.'
                    : 'Cancelamento registrado.'}{' '}
                  O protocolo é <Text style={estilos.dia}>{feito.protocolo}</Text> e também foi para o seu e-mail.
                </Texto>
              </View>
            ) : null}
            {falha ? (
              <Texto style={{ color: cor.erro }} accessibilityRole="alert">
                {falha}
              </Texto>
            ) : null}

            <RecadoDaCompra />
            {naLoja || a?.podeVoltar || a?.podeCancelar || semAssinar ? (
              <View style={{ gap: esp.xs, marginTop: esp.xxs }}>
                {naLoja ? (
                  <Botao
                    rotulo={`${atencao ? 'Atualizar' : a?.estado === 'CANCELADA' ? 'Reativar' : 'Cancelar'} ${loja!.onde}`}
                    tipo={atencao || a?.estado === 'CANCELADA' ? 'primario' : 'secundario'}
                    aoTocar={() => abrirNaLoja(loja!)}
                  />
                ) : null}
                {a?.podeVoltar ? (
                  <Botao rotulo="Reativar assinatura" carregando={reativando} aoTocar={() => void reativar()} />
                ) : null}
                {a?.podeCancelar ? (
                  <Botao rotulo="Cancelar assinatura" tipo="secundario" aoTocar={() => encerrar('cancelar')} />
                ) : null}
                {semAssinar && !convite ? (
                  <Botao
                    rotulo={`Conhecer o ${p.pago.nome}`}
                    tipo="plano"
                    brilha
                    aoTocar={() => router.push('/planos')}
                  />
                ) : null}
                {semAssinar && !p.meu.completo ? (
                  <Botao rotulo="Ver conteúdos gratuitos" tipo="secundario" aoTocar={() => router.push('/gratuitos')} />
                ) : null}
              </View>
            ) : null}
            {a?.desisteAte ? (
              <View>
                <Texto>Se arrependeu? Até {diaDoPlano(a.desisteAte)}, o valor volta inteiro.</Texto>
                <Toque accessibilityRole="button" onPress={() => encerrar('desistir')} style={estilos.link}>
                  <Text style={estilos.textoDoLink}>Desistir da assinatura</Text>
                </Toque>
              </View>
            ) : loja?.pedirDeVolta ? (
              <View>
                <Texto>Quem cobra é a Apple, e é ela que devolve o dinheiro desta assinatura.</Texto>
                <Toque accessibilityRole="button" onPress={() => void pedirDeVolta(loja)} style={estilos.link}>
                  <Text style={estilos.textoDoLink}>Pedir o dinheiro de volta à Apple</Text>
                </Toque>
              </View>
            ) : null}
          </View>

          {semAssinar ? <ConviteDoPlano /> : null}

          {a ? (
            <View style={estilos.cartao}>
              <Texto variante="subtitulo" accessibilityRole="header">
                Pagamento
              </Texto>
              <Texto style={estilos.diz}>
                {a.pagamento ??
                  (loja ? `A forma de pagamento da sua conta ${loja.onde}` : 'Escolhido na página do pagamento')}
              </Texto>
              {a.cobrancas.length ? (
                <View>
                  <Texto variante="corpoForte">Cobranças</Texto>
                  {a.cobrancas.map((c, i) => (
                    <View key={i} style={[estilos.cobranca, i > 0 && estilos.entre]} accessible>
                      <Text style={[estilos.quando, { minWidth: 110 * fontScale }]}>
                        {diaDoPlano(c.em)}
                        {c.venceria ? `\ncobrança de ${diaDoPlano(c.venceria)}` : ''}
                      </Text>
                      <Text style={estilos.valor}>{c.valor}</Text>
                      <Text style={[estilos.como, c.estado === 'FALHOU' && { color: cor.ouro }]}>
                        {COBRANCAS[c.estado]}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}

          {a || p.situacao !== 'DESLIGADO' ? (
            <>
              <View style={estilos.cartao}>
                <Texto variante="subtitulo" accessibilityRole="header">
                  O que você tem hoje
                </Texto>
                {(p.meu.completo ? p.pago : p.gratuito).beneficios.map((b) => (
                  <View key={b} style={estilos.beneficio}>
                    <Icone nome="check" tamanho={20} cor={cor.sucesso} negrito />
                    <Texto style={[estilos.diz, { flex: 1 }]}>{b}</Texto>
                  </View>
                ))}
              </View>
              <LinksDaCompra />
              <View style={estilos.ajuda}>
                <Texto>Uma dúvida sobre uma cobrança?</Texto>
                <Toque
                  accessibilityRole="link"
                  onPress={() => router.push(SOBRE_O_PLANO)}
                  style={[estilos.link, { alignSelf: 'center' }]}
                >
                  <Text style={estilos.textoDoLink}>Fale com o Suporte</Text>
                </Toque>
              </View>
            </>
          ) : null}
        </ScrollView>
      )}
      {encerrando ? (
        <EncerrarAssinatura
          aberta={folha}
          como={encerrando.como}
          assinatura={encerrando.assinatura}
          aoFechar={() => setFolha(false)}
          aoRegistrar={(protocolo) => {
            setFeito({ como: encerrando.como, protocolo });
            setFolha(false);
          }}
        />
      ) : null}
    </View>
  );
}

const TONS = {
  boa: { backgroundColor: 'rgba(91, 227, 160, 0.16)', color: cor.sucesso },
  atencao: { backgroundColor: 'rgba(242, 193, 78, 0.18)', color: cor.ouro },
  neutra: { backgroundColor: cor.camada3, color: cor.texto2 },
} as const;

function Etiqueta({ tom, children }: { tom: keyof typeof TONS; children: string }) {
  return (
    <View style={[estilos.etiqueta, { backgroundColor: TONS[tom].backgroundColor }]}>
      <Text style={[estilos.textoDaEtiqueta, { color: TONS[tom].color }]}>{children}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  conteudo: { paddingHorizontal: MARGEM, paddingTop: esp.xs, gap: esp.sm },
  cartao: { gap: esp.sm, padding: esp.md, borderRadius: raio.folha, backgroundColor: cor.camada },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: esp.sm, rowGap: esp.xxs },
  etiqueta: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: raio.pilula },
  textoDaEtiqueta: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18 },
  preco: { fontFamily: fonte.titulo, fontSize: 19, lineHeight: 24, color: cor.texto },
  diz: { fontSize: 16, lineHeight: 23 },
  dia: { fontFamily: fonte.textoForte, color: cor.texto },
  feito: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: esp.sm,
    padding: esp.sm,
    borderRadius: raio.campo,
    backgroundColor: cor.camada2,
  },
  link: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' },
  textoDoLink: {
    fontFamily: fonte.textoForte,
    fontSize: 15,
    lineHeight: 20,
    color: cor.texto,
    textDecorationLine: 'underline',
  },
  cobranca: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: esp.sm,
    rowGap: 2,
    paddingVertical: esp.sm,
  },
  entre: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: cor.linhaForte },
  // A data quebra na coluna dela, que cresce com a letra do aparelho. Quando não cabe, a situação desce e continua à direita.
  quando: { flex: 1, fontFamily: fonte.texto, fontSize: 15, lineHeight: 20, color: cor.texto2 },
  valor: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  como: {
    minWidth: 92,
    marginLeft: 'auto',
    fontFamily: fonte.texto,
    fontSize: 14,
    lineHeight: 20,
    color: cor.texto2,
    textAlign: 'right',
  },
  beneficio: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
  ajuda: { alignItems: 'center', paddingTop: esp.xs },
});
