import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { assinar, esquecerODesfecho, restaurar, useAntesDaCompra, useCompras, type Passo } from '@/api/compras';
import { lojaDoAparelho, type Oferta } from '@/api/loja-do-aparelho';
import { falhaDe } from '@/api/perguntas';
import { useConferirNoSite, usePlano, useQuerSaber, useVenda } from '@/api/planos';
import { useSessao } from '@/api/sessao';
import { comALojaInteira, estaEmPausa, porPeriodo } from '@/dominio/planos';

import { Botao, tocar, Toque } from '../base';
import { Icone } from '../icones';
import { abrirPrivacidade, abrirTermos, ENDERECO_DO_SITE } from '../paginas-da-marca';
import { ALVO, cor, esp, fonte } from '../tema';

const APPLE = lojaDoAparelho?.codigo === 'apple';
const aLoja = APPLE ? 'a App Store' : 'o Google Play';

const ENQUANTO: Record<Passo, string> = {
  parado: 'Tudo certo. Abrindo os conteúdos…',
  abrindo: `Abrindo ${aLoja}…`,
  'na-loja': `Abrindo ${aLoja}…`,
  confirmando: `Pagamento feito. Falta ${aLoja} confirmar…`,
  restaurando: 'Procurando a sua assinatura…',
};

/** "Assinar por R$ 49,90 por mês". */
export const rotuloDeAssinar = (o: Oferta) => `Assinar por ${o.valor} ${porPeriodo(o.preco.periodo)}`;

/**
 * O botão que abre a janela da loja, com o preço dela, o que a pessoa aceita ao tocar e em qual conta o plano se abre; e, no lugar dele, o que houver a dizer: onde se
 * assina (no app que não vende), a loja que não trouxe o preço, a venda que ainda não começou, uma compra à espera de aprovação. Fica no pé da
 * tela do plano, sempre à mão.
 */
export function BlocoDaCompra({
  conteudo,
  oferta: escolhida,
  brilha,
  emLinha,
  aoVerMeuPlano,
}: {
  /** O que a pessoa queria assistir: depois de assinar, ela volta para ele. */
  conteudo: string | null;
  /** O jeito de pagar escolhido (sem isto, o mensal). */
  oferta?: Oferta | null;
  brilha?: boolean;
  /** Onde há largura (o tablet), o texto fica ao lado do botão. */
  emLinha?: boolean;
  aoVerMeuPlano: () => void;
}) {
  const plano = usePlano();
  const email = useSessao().pessoa?.email;
  const { valor: venda, andando } = useAntesDaCompra(useVenda());
  const { passo, desfecho } = useCompras();
  const oferta = escolhida ?? venda.ofertas[0];

  if (estaEmPausa(plano)) return <Botao rotulo="Ver o meu plano" cheio aoTocar={aoVerMeuPlano} />;
  if (desfecho?.tipo === 'recado') return <RecadoDaCompra emLinha={emLinha} />;
  if (venda.estado === 'tem') return null;
  if (venda.estado === 'no-site') return <NoSite emLinha={emLinha} />;
  if (venda.estado === 'sem-venda') return <Avisar conteudo={conteudo} ligado={venda.querSaber} emLinha={emLinha} />;
  const bloco = [estilos.bloco, emLinha && estilos.emLinha];
  if (venda.estado === 'sem-loja')
    return (
      <View style={bloco}>
        <Text style={[estilos.linha, emLinha && [estilos.aoLado, { flex: 1 }]]}>
          Não deu para ver o preço {APPLE ? 'na App Store' : 'no Google Play'} agora.
        </Text>
        <Botao
          rotulo="Tentar de novo"
          tipo="secundario"
          icone="tentarDeNovo"
          cheio={!emLinha}
          aoTocar={venda.deNovo}
          style={emLinha && estilos.botaoAoLado}
        />
      </View>
    );
  const falha =
    desfecho?.tipo === 'falha' ? (
      <Text style={[estilos.falha, emLinha && estilos.aoLado]} accessibilityRole="alert">
        {desfecho.texto}
      </Text>
    ) : null;
  const linha = (
    <Text style={[estilos.linha, emLinha && estilos.aoLado]} accessibilityLiveRegion="polite">
      {andando ? ENQUANTO[passo] : comALojaInteira(oferta?.preco.autorizacao ?? ' ')}
    </Text>
  );
  // Quem tem mais de um e-mail (ou outra pessoa no mesmo aparelho) vê onde o plano vai se abrir antes de pagar.
  const naConta =
    email && !andando ? (
      <Text style={[estilos.linha, emLinha && estilos.aoLado]}>
        Abre em todos os seus aparelhos, na conta <Text style={{ color: cor.texto }}>{email}</Text>.
      </Text>
    ) : null;
  return (
    <View style={bloco}>
      {emLinha ? (
        <View style={{ flex: 1, gap: esp.xxs }}>
          {falha}
          {linha}
          {naConta}
        </View>
      ) : (
        falha
      )}
      <Botao
        rotulo={oferta ? rotuloDeAssinar(oferta) : 'Assinar'}
        nome={andando ? ENQUANTO[passo] : undefined}
        tipo="plano"
        cheio={!emLinha}
        brilha={brilha && !!oferta && !andando}
        carregando={andando || !oferta}
        aoTocar={() => {
          if (!oferta) return;
          tocar();
          void assinar(oferta, conteudo);
        }}
        style={[estilos.assinar, emLinha && estilos.botaoAoLado]}
      />
      {emLinha ? null : linha}
      {emLinha ? null : naConta}
    </View>
  );
}

/** O que a loja respondeu e pede uma leitura: falta aprovar, a assinatura é de outra conta, não há nada para restaurar. */
export function RecadoDaCompra({ emLinha }: { emLinha?: boolean }) {
  const desfecho = useCompras((e) => e.desfecho);
  if (desfecho?.tipo !== 'recado') return null;
  return (
    <View style={[estilos.bloco, emLinha && estilos.emLinha]}>
      <View style={[estilos.recado, emLinha && { flex: 1 }]} accessibilityLiveRegion="polite" role="status">
        <Icone nome="info" tamanho={20} cor={cor.plano} />
        <Text style={estilos.textoDoRecado}>{desfecho.texto}</Text>
      </View>
      <Botao rotulo="Entendi" tipo="secundario" cheio={!emLinha} aoTocar={esquecerODesfecho} />
    </View>
  );
}

/**
 * Este app não vende: ele diz onde se assina, só em texto (é o que o Google aceita: sem link, sem botão para lá e sem preço), e confere de
 * novo para quem já assinou. Quando o plano se abre, AssinouNoSite leva a pessoa à tela que comemora.
 */
function NoSite({ emLinha }: { emLinha?: boolean }) {
  const { pessoa } = useSessao();
  const conferir = useConferirNoSite();
  const [indo, setIndo] = useState(false);
  const [recado, setRecado] = useState<string | null>(null);
  async function conferirAgora() {
    setIndo(true);
    setRecado(null);
    try {
      if (!(await conferir()))
        setRecado(
          `Ainda não achamos a sua assinatura. Se foi agora há pouco, espere uns instantes e toque de novo.\nVocê entrou com ${pessoa?.email}`,
        );
    } catch (e) {
      setRecado(falhaDe(e, 'Não deu para conferir agora. Confira a internet e tente de novo.'));
    } finally {
      setIndo(false);
    }
  }
  const linha = [estilos.linha, emLinha && estilos.aoLado];
  return (
    <View style={[estilos.bloco, emLinha && estilos.emLinha]}>
      <View style={[{ gap: esp.xxs }, emLinha && { flex: 1 }]}>
        {recado ? (
          <Text style={[estilos.falha, emLinha && estilos.aoLado]} accessibilityRole="alert">
            {recado}
          </Text>
        ) : (
          <>
            <Text style={[estilos.ondeSeAssina, emLinha && { textAlign: 'left' }]}>
              A assinatura é feita no nosso site: {ENDERECO_DO_SITE}
            </Text>
            <Text style={linha}>Entre lá com esta mesma conta. Assim que o pagamento passar, tudo se abre aqui.</Text>
          </>
        )}
      </View>
      <Botao
        rotulo="Já assinei"
        nome={indo ? 'Procurando a sua assinatura…' : undefined}
        tipo="secundario"
        cheio={!emLinha}
        carregando={indo}
        aoTocar={() => void conferirAgora()}
        style={emLinha && estilos.botaoAoLado}
      />
    </View>
  );
}

/** Ainda não dá para assinar por esta loja: a pessoa pode pedir para ser avisada. */
function Avisar({ conteudo, ligado, emLinha }: { conteudo: string | null; ligado: boolean; emLinha?: boolean }) {
  const querSaber = useQuerSaber();
  const [indo, setIndo] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  async function alternar() {
    setIndo(true);
    setFalha(null);
    try {
      await querSaber(!ligado, conteudo);
      tocar();
    } catch (e) {
      setFalha(falhaDe(e, 'Não deu para guardar o seu pedido. Tente de novo.'));
    } finally {
      setIndo(false);
    }
  }
  return (
    <View style={[estilos.bloco, emLinha && estilos.emLinha]}>
      <View style={emLinha && { flex: 1 }}>
        <Text style={[estilos.linha, emLinha && estilos.aoLado]} accessibilityLiveRegion="polite">
          {ligado
            ? 'Combinado. Quando as assinaturas começarem, você recebe um aviso no sino e por e-mail.'
            : 'As assinaturas ainda não começaram. Quer saber quando der?'}
        </Text>
        {falha ? (
          <Text style={[estilos.falha, emLinha && estilos.aoLado]} accessibilityRole="alert">
            {falha}
          </Text>
        ) : null}
      </View>
      <Botao
        rotulo={ligado ? 'Não quero mais o aviso' : 'Avise-me'}
        tipo={ligado ? 'secundario' : 'plano'}
        icone="sino"
        cheio={!emLinha}
        carregando={indo}
        aoTocar={() => void alternar()}
        style={emLinha && estilos.botaoAoLado}
      />
    </View>
  );
}

/** O que as lojas pedem em toda tela que vende: restaurar as compras, os Termos e a política. */
export function LinksDaCompra() {
  const passo = useCompras((e) => e.passo);
  return (
    <View style={estilos.links}>
      {lojaDoAparelho ? (
        <Link
          rotulo={passo === 'restaurando' ? 'Procurando…' : 'Restaurar compras'}
          aoTocar={() => void restaurar()}
          desligado={passo !== 'parado'}
        />
      ) : null}
      <Link rotulo="Termos de uso" aoTocar={abrirTermos} pagina />
      <Link rotulo="Política de privacidade" aoTocar={abrirPrivacidade} pagina />
    </View>
  );
}

function Link({
  rotulo,
  aoTocar,
  pagina,
  desligado,
}: {
  rotulo: string;
  aoTocar: () => void;
  pagina?: boolean;
  desligado?: boolean;
}) {
  return (
    <Toque accessibilityRole={pagina ? 'link' : 'button'} onPress={aoTocar} disabled={desligado} style={estilos.link}>
      <Text style={estilos.textoDoLink}>{rotulo}</Text>
    </Toque>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: esp.xs },
  emLinha: { flexDirection: 'row', alignItems: 'center', gap: esp.lg },
  aoLado: { flexShrink: 1, fontSize: 15.5, lineHeight: 21, textAlign: 'left' },
  botaoAoLado: { minWidth: 340 },
  assinar: { minHeight: 54 },
  linha: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 19, color: cor.texto2, textAlign: 'center' },
  ondeSeAssina: { fontFamily: fonte.textoNegrito, fontSize: 16, lineHeight: 22, color: cor.texto, textAlign: 'center' },
  // Sem vermelho: ao lado do botão que vende, uma compra que não foi é um recado, não um erro.
  falha: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 19, color: cor.texto, textAlign: 'center' },
  recado: {
    flexDirection: 'row',
    gap: esp.sm,
    padding: esp.sm,
    borderRadius: 10,
    backgroundColor: cor.camada3,
  },
  textoDoRecado: { flex: 1, fontFamily: fonte.textoMedio, fontSize: 15, lineHeight: 21, color: cor.texto },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: esp.md },
  link: { minHeight: ALVO, justifyContent: 'center', paddingHorizontal: esp.xxs },
  textoDoLink: {
    fontFamily: fonte.textoMedio,
    fontSize: 14,
    lineHeight: 19,
    color: cor.texto2,
    textDecorationLine: 'underline',
  },
});
