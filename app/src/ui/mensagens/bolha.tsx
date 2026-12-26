import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import {
  coberta,
  comoChamar,
  horaDe,
  nomeDaReacao,
  NOME_DO_ESTADO,
  TEXTO_DO_ALERTA,
  textoDaApagada,
  type Combinado,
  type EstadoDoEnvio,
  type Mensagem,
  type MensagemNaTela,
  type Olhares,
  type PessoaDaConversa,
} from '@/dominio/mensagens';
import { Icone } from '@/ui/icones';
import { cor, fonte } from '@/ui/tema';

import { CartaoComoFoi, CartaoDaAula, CartaoDoCombinado, CartaoDosOlhares, type ToqueNaMensagem } from './cartoes';
import { soEmojis, TextoDaMensagem } from './texto';
import { tom } from './tons';

const REDONDO = 18;
const CANTO = 6;

/** Os cantos do lado de quem escreveu: o grupo parece uma peça só. */
const cantos = (minha: boolean, primeira: boolean, ultima: boolean): ViewStyle =>
  minha
    ? { borderTopRightRadius: primeira ? REDONDO : CANTO, borderBottomRightRadius: ultima ? CANTO : REDONDO }
    : { borderTopLeftRadius: primeira ? REDONDO : CANTO, borderBottomLeftRadius: ultima ? CANTO : REDONDO };

export interface PropsDoCorpo {
  m: MensagemNaTela;
  nome: string;
  pessoa: PessoaDaConversa | null;
  agora: number;
  /** A largura máxima de uma bolha nesta tela. */
  maxima: number;
  /** O tablet deitado: os cartões são maiores, e a foto da aula fica do lado. */
  larga: boolean;
  primeira: boolean;
  ultima: boolean;
  toque?: ToqueNaMensagem;
  /** O menu dela está aberto: esta é a cópia, sem nada para tocar. */
  aberta?: boolean;
  /** "Ver" na mensagem que pode ofender. */
  aoMostrar?: () => void;
  aoIrPara?: (seq: number) => void;
  aoFicarJunto?: ((c: Combinado) => void) | null;
  aoContar?: ((c: Combinado) => void) | null;
  aoResponderOlhares?: ((o: Olhares) => void) | null;
}

/** O desenho de uma mensagem, sem o que fica em volta (a hora, a reação): o mesmo na conversa e na cópia do menu. */
export function CorpoDaMensagem(p: PropsDoCorpo) {
  const { m, nome, agora, toque } = p;
  const forma = [estilos.peca, cantos(m.minha, p.primeira, p.ultima)];
  if (m.apagada || m.tipo === 'texto') return <Bolha {...p} />;
  if (m.tipo === 'trecho' && m.trecho)
    return (
      <View style={forma}>
        <CartaoDaAula
          trecho={m.trecho}
          minha={m.minha}
          texto={m.texto}
          largura={p.larga ? 460 : Math.min(270, p.maxima)}
          deitado={p.larga}
          toque={toque}
        />
      </View>
    );
  if (m.tipo === 'combinado' && m.combinado) {
    const c = m.combinado;
    return (
      <View style={forma}>
        <CartaoDoCombinado
          combinado={c}
          nome={nome}
          agora={agora}
          largura={p.larga ? 320 : Math.min(286, p.maxima)}
          sobreCamada2={!m.minha}
          toque={toque}
          aoFicarJunto={p.aoFicarJunto ? () => p.aoFicarJunto?.(c) : null}
          aoContar={p.aoContar ? () => p.aoContar?.(c) : null}
        />
      </View>
    );
  }
  if (m.tipo === 'como-foi') {
    const contou = [m.comoFoi?.aconteceu, m.comoFoi?.diferente && `Faria diferente: ${m.comoFoi.diferente}`].filter(
      Boolean,
    );
    return (
      <View style={{ gap: 3, alignItems: m.minha ? 'flex-end' : 'flex-start' }}>
        <View style={[estilos.peca, cantos(m.minha, p.primeira, p.ultima && !contou.length)]}>
          <CartaoComoFoi
            m={m}
            nome={nome}
            agora={agora}
            largura={p.larga ? 320 : Math.min(286, p.maxima)}
            toque={toque}
          />
        </View>
        {contou.length ? (
          <Pressable
            onLongPress={toque?.onLongPress}
            delayLongPress={toque?.delayLongPress}
            accessible={false}
            aria-hidden
            style={[estilos.bolha, cantos(m.minha, false, p.ultima), corDaBolha(m.minha), { maxWidth: p.maxima }]}
          >
            <TextoDaMensagem
              texto={contou.join('\n\n')}
              corDoLink={m.minha ? tom.claro : cor.destaque}
              aoSegurar={toque?.onLongPress}
            />
          </Pressable>
        ) : null}
      </View>
    );
  }
  if (m.tipo === 'olhares' && m.olhares) {
    const o = m.olhares;
    return (
      <View style={forma}>
        <CartaoDosOlhares
          olhares={o}
          pessoa={p.pessoa}
          nome={nome}
          largura={p.larga ? 340 : Math.min(300, p.maxima + 14)}
          toque={toque}
          aoResponder={p.aoResponderOlhares ? () => p.aoResponderOlhares?.(o) : null}
        />
      </View>
    );
  }
  return <Bolha {...p} />;
}

const corDaBolha = (minha: boolean) => ({ backgroundColor: minha ? tom.minha : cor.camada2 });

function Bolha({ m, nome, maxima, primeira, ultima, toque, aberta, aoMostrar, aoIrPara }: PropsDoCorpo) {
  const forma = [estilos.bolha, cantos(m.minha, primeira, ultima), { maxWidth: maxima }];
  if (m.apagada)
    return (
      <Pressable {...toque} style={[forma, estilos.apagada]}>
        <Text style={estilos.textoDaApagada}>{textoDaApagada(m)}</Text>
      </Pressable>
    );
  if (coberta(m))
    return (
      <Pressable {...toque} accessibilityRole="button" onPress={aoMostrar} style={[forma, estilos.coberta]}>
        <Icone nome="esconder" tamanho={18} cor={cor.texto2} />
        <Text style={estilos.textoDaCoberta}>
          Esta mensagem pode ofender.
          {aberta ? null : <Text style={{ fontFamily: fonte.textoForte, color: cor.destaque }}> Ver</Text>}
        </Text>
      </Pressable>
    );
  const grande = !m.responde && soEmojis(m.texto);
  return (
    <Pressable {...toque} style={grande ? null : [forma, corDaBolha(m.minha)]}>
      {m.responde ? (
        <Citacao responde={m.responde} nome={nome} minha={m.minha} toque={toque} aoTocar={aoIrPara} />
      ) : null}
      {grande ? (
        <Text style={estilos.emojis}>{m.texto}</Text>
      ) : (
        <TextoDaMensagem
          texto={m.texto ?? ''}
          corDoLink={m.minha ? tom.claro : cor.destaque}
          aoSegurar={toque?.onLongPress}
          fim={
            m.editada ? (
              <Text style={[estilos.editada, { color: m.minha ? tom.sobreMinha : cor.texto3 }]}>{'  '}editada</Text>
            ) : null
          }
        />
      )}
    </Pressable>
  );
}

/** A mensagem a que esta responde: um toque leva até ela, e segurar abre o menu da mensagem inteira. */
function Citacao({
  responde: r,
  nome,
  minha,
  toque,
  aoTocar,
}: {
  responde: NonNullable<Mensagem['responde']>;
  nome: string;
  minha: boolean;
  toque?: ToqueNaMensagem;
  aoTocar?: (seq: number) => void;
}) {
  return (
    <Pressable
      accessible={false}
      disabled={!aoTocar || r.apagada}
      onPress={() => aoTocar?.(r.seq)}
      onLongPress={toque?.onLongPress}
      delayLongPress={toque?.delayLongPress}
      style={({ pressed }) => [estilos.citacao, pressed && { opacity: 0.7 }]}
    >
      <Text style={estilos.quemDaCitacao} numberOfLines={1}>
        {r.minha ? 'Você' : comoChamar(nome, true)}
      </Text>
      <Text
        style={[
          estilos.textoDaCitacao,
          { color: minha ? tom.sobreMinha : cor.texto2 },
          r.apagada && { fontStyle: 'italic' },
        ]}
        numberOfLines={2}
      >
        {r.apagada ? 'Mensagem apagada' : r.resumo}
      </Text>
    </Pressable>
  );
}

/** As reações, no canto de baixo da mensagem: a mesma dos dois vira "👏 2". */
export function Reacoes({ reacoes, aoTocar }: { reacoes: Mensagem['reacoes']; aoTocar: () => void }) {
  const cada = [...new Set(reacoes.map((r) => r.reacao))];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Reações: ${cada.map(nomeDaReacao).join(' e ')}`}
      onPress={aoTocar}
      hitSlop={14}
      style={estilos.reacoes}
    >
      <Text style={estilos.textoDasReacoes}>
        {cada.join(' ')}
        {reacoes.length > cada.length ? ` ${reacoes.length}` : ''}
      </Text>
    </Pressable>
  );
}

/** A hora do grupo e, na minha última, a situação ("Enviada ✓"). Já está no que o leitor de tela diz da mensagem. */
export function Hora({ m, estado }: { m: MensagemNaTela; estado: EstadoDoEnvio | null }) {
  const falhou = estado === 'falhou';
  // Abaixo da reação, que passa um pouco da mensagem.
  const espaco = { marginTop: m.reacoes.length ? 17 : 4 };
  if (!estado)
    return (
      <Text style={[estilos.textoDaHora, espaco]} aria-hidden>
        {horaDe(m.em)}
      </Text>
    );
  return (
    <View style={[estilos.hora, espaco]} aria-hidden>
      <Text style={[estilos.textoDaHora, falhou && { color: cor.erro }]}>
        {falhou ? '' : horaDe(m.em)}
        {estado ? `${falhou ? '' : ' · '}${NOME_DO_ESTADO[estado]}` : ''}
      </Text>
      {estado === 'enviada' ? <Icone nome="check" tamanho={15} cor={cor.texto3} negrito /> : null}
      {estado === 'lida' ? <Icone nome="lida" tamanho={18} cor={cor.destaque} negrito /> : null}
      {estado === 'enviando' ? <Icone nome="relogio" tamanho={14} cor={cor.texto3} /> : null}
      {estado === 'esperando' ? <Icone nome="semRede" tamanho={15} cor={cor.texto3} /> : null}
      {falhou ? <Icone nome="alerta" tamanho={16} cor={cor.erro} /> : null}
    </View>
  );
}

/** O cuidado com um contato novo, embaixo da mensagem dele: fala da mensagem, nunca da pessoa. */
export function AvisoDaMensagem({ alerta, maxima }: { alerta: keyof typeof TEXTO_DO_ALERTA; maxima: number }) {
  return (
    <View style={[estilos.aviso, { maxWidth: maxima }]} role="note">
      <Icone nome="info" tamanho={16} cor={tom.claro} />
      <Text style={estilos.textoDoAviso}>{TEXTO_DO_ALERTA[alerta]}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  /** Os cartões têm fotos, que a borda redonda corta; a bolha de texto não precisa do corte, que pesa na rolagem. */
  peca: { borderRadius: REDONDO, overflow: 'hidden' },
  bolha: { borderRadius: REDONDO, paddingHorizontal: 13, paddingVertical: 9 },
  apagada: { backgroundColor: 'transparent', borderWidth: 1, borderColor: cor.linhaForte },
  textoDaApagada: { fontFamily: fonte.texto, fontStyle: 'italic', fontSize: 15, lineHeight: 21, color: cor.texto3 },
  coberta: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, backgroundColor: cor.camada2 },
  textoDaCoberta: { flexShrink: 1, fontFamily: fonte.texto, fontSize: 15, lineHeight: 21, color: cor.texto2 },
  emojis: { fontSize: 40, lineHeight: 50 },
  editada: { fontFamily: fonte.textoMedio, fontSize: 12 },
  citacao: {
    marginBottom: 6,
    marginHorizontal: -4,
    paddingLeft: 10,
    paddingRight: 8,
    paddingVertical: 5,
    borderLeftWidth: 3,
    borderLeftColor: tom.claro,
    borderRadius: 8,
    backgroundColor: 'rgba(237, 242, 239, 0.08)',
  },
  quemDaCitacao: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: tom.claro },
  textoDaCitacao: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 19 },
  reacoes: {
    position: 'absolute',
    right: 8,
    bottom: -13,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 99,
    borderWidth: 2,
    borderColor: cor.fundo,
    backgroundColor: cor.camada3,
  },
  textoDasReacoes: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: cor.texto },
  hora: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  textoDaHora: { fontFamily: fonte.textoMedio, fontSize: 12, lineHeight: 16, color: cor.texto3 },
  aviso: { flexDirection: 'row', gap: 6, marginTop: 6 },
  textoDoAviso: { flexShrink: 1, fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto2 },
});
