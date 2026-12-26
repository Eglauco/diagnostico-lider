import { StyleSheet, Text, View } from 'react-native';

import { contar } from '@/dominio/comunidade';
import { numero } from '@/dominio/formatos';
import { naoLida, previaDe, quandoNaLista, type ItemDaLista, type Previa } from '@/dominio/mensagens';
import { tocar, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { SeloDoMentor } from '@/ui/selo-do-mentor';
import { cor, fonte } from '@/ui/tema';

import { AvatarDe } from './quem';
import { tom } from './tons';

const COR_DA_PREVIA: Record<Previa['tom'], string> = {
  comum: cor.texto2,
  nova: cor.texto,
  rascunho: cor.texto2,
  digitando: cor.destaque,
  erro: cor.erro,
};

/** Uma conversa na lista: quem, a última coisa dita, quando e o que ainda não foi lido. Segurar abre as opções. */
export function LinhaDaLista({
  item: i,
  agora,
  selecionada,
  digitando,
  naoEnviada,
  rascunho,
  aoTocar,
  aoAbrirOpcoes,
}: {
  item: ItemDaLista;
  agora: number;
  /** Ao lado da lista (tablet deitado): a que está aberta. */
  selecionada?: boolean;
  digitando?: boolean;
  naoEnviada?: boolean;
  /** O que ficou no campo deste aparelho. */
  rascunho?: string;
  aoTocar: () => void;
  aoAbrirOpcoes?: () => void;
}) {
  const nova = naoLida(i);
  const p = previaDe(i, { digitando, naoEnviada, rascunhoDaqui: rascunho });
  const quando = quandoNaLista(i.em, agora);
  const dito = [
    i.nome,
    i.pessoa?.mentor && 'mentor',
    i.naoLidas ? contar(i.naoLidas, 'mensagem nova', 'mensagens novas') : i.marcadaNaoLida && 'não lida',
    [p.prefixo, p.texto].filter(Boolean).join(' '),
    quando,
    i.silenciada && 'silenciada',
    i.fixada && 'fixada',
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={dito}
      accessibilityState={selecionada === undefined ? undefined : { selected: selecionada }}
      accessibilityActions={aoAbrirOpcoes ? [{ name: 'opcoes', label: 'Opções da conversa' }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'opcoes') aoAbrirOpcoes?.();
      }}
      onPress={aoTocar}
      onLongPress={
        aoAbrirOpcoes &&
        (() => {
          tocar(true);
          aoAbrirOpcoes();
        })
      }
      delayLongPress={350}
      style={[estilos.linha, selecionada && estilos.selecionada]}
    >
      <AvatarDe pessoa={i.pessoa} tamanho={52} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={estilos.alto}>
          <View style={estilos.quem}>
            <Text style={estilos.nome} numberOfLines={1}>
              {i.nome}
            </Text>
            {i.pessoa?.mentor ? <SeloDoMentor /> : null}
            {i.silenciada ? <Icone nome="semAviso" tamanho={15} cor={cor.texto3} /> : null}
          </View>
          {i.fixada ? <Icone nome="fixado" tamanho={14} cor={cor.texto3} /> : null}
          <Text style={[estilos.quando, nova && { color: cor.destaque }]}>{quando}</Text>
        </View>
        <View style={estilos.baixo}>
          {p.icone ? (
            <Icone
              nome={p.icone}
              tamanho={15}
              cor={COR_DA_PREVIA[p.tom]}
              cheio={p.icone === 'play'}
              negrito={p.icone !== 'play' && nova}
            />
          ) : null}
          <Text
            style={[
              estilos.previa,
              { color: COR_DA_PREVIA[p.tom] },
              (p.tom === 'nova' || p.tom === 'digitando') && { fontFamily: fonte.textoForte },
            ]}
            numberOfLines={1}
          >
            {p.prefixo ? <Text style={p.tom === 'rascunho' ? estilos.rascunho : null}>{p.prefixo} </Text> : null}
            {p.texto}
          </Text>
          {i.naoLidas ? <NumeroNovo quantas={i.naoLidas} /> : i.marcadaNaoLida ? <View style={estilos.ponto} /> : null}
        </View>
      </View>
    </Toque>
  );
}

/** O número do que é novo, numa pílula da cor do destaque. */
export function NumeroNovo({ quantas }: { quantas: number }) {
  return (
    <View style={estilos.novas}>
      <Text style={estilos.numero}>{quantas > 99 ? '99+' : numero(quantas)}</Text>
    </View>
  );
}

/** O lugar de uma conversa enquanto a lista chega: a mesma forma, sem pulo depois. */
export function EsqueletoDaLinha({ curta }: { curta?: boolean }) {
  return (
    <View style={estilos.linha} aria-hidden>
      <View style={estilos.bolaCinza} />
      <View style={{ flex: 1, gap: 9 }}>
        <View style={[estilos.traco, { width: curta ? '38%' : '52%' }]} />
        <View style={[estilos.traco, { height: 11, width: curta ? '62%' : '84%' }]} />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 76,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  // O que está dentro não anda ao ser escolhido: a margem sai da folga.
  selecionada: { marginHorizontal: 4, paddingHorizontal: 8, borderRadius: 12, backgroundColor: cor.camada2 },
  alto: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  quem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  nome: { flexShrink: 1, fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 22, color: cor.texto },
  quando: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 22, color: cor.texto3 },
  baixo: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 22 },
  previa: { flex: 1, fontFamily: fonte.texto, fontSize: 15, lineHeight: 20 },
  rascunho: { fontFamily: fonte.textoForte, color: tom.claro },
  novas: {
    minWidth: 22,
    minHeight: 22,
    paddingHorizontal: 7,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.destaque,
  },
  numero: { fontFamily: fonte.textoNegrito, fontSize: 13, lineHeight: 18, color: cor.sobreDestaque },
  ponto: { width: 12, height: 12, marginRight: 5, borderRadius: 6, backgroundColor: cor.destaque },
  bolaCinza: { width: 52, height: 52, borderRadius: 26, backgroundColor: cor.camada2 },
  traco: { height: 14, borderRadius: 7, backgroundColor: cor.camada2 },
});
