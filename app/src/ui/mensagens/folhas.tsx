import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { primeiroNomeDe } from '@/dominio/comunidade';
import {
  aPartirDe,
  ateODia,
  combinadoEmAberto,
  comoChamar,
  daParaContar,
  deQuemE,
  esperaResposta,
  nomeDoTrecho,
  semPontoFinal,
  trechoNoAr,
  type Combinado,
  type Conversa,
  type Trecho,
} from '@/dominio/mensagens';
import { Texto, tocar, Toque } from '@/ui/base';
import { depoisDeFechar, Folha, OpcaoDaFolha } from '@/ui/folha';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { cor, esp, fonte } from '@/ui/tema';

import { abrirTrecho, FotoDoTrecho } from './cartoes';
import { useDeOndeE } from './de-onde';
import { tom } from './tons';

export type OQueMandar = 'aula' | 'combinado' | 'olhares';

const O_QUE_MANDAR: { id: OQueMandar; icone: NomeDoIcone; nome: string; explica: string }[] = [
  { id: 'aula', icone: 'play', nome: 'Uma aula ou um conteúdo', explica: 'No minuto certo: abre direto no trecho' },
  { id: 'combinado', icone: 'combinado', nome: 'Um combinado', explica: 'O que você vai praticar, e até quando' },
  {
    id: 'olhares',
    icone: 'olhares',
    nome: 'Mesma aula, dois olhares',
    explica: 'Uma pergunta para os dois: as respostas abrem juntas',
  },
];

/** O "+" da conversa: o que dá para mandar além do texto. */
export function FolhaDoMais({
  aberta,
  nome,
  aoEscolher,
  aoFechar,
}: {
  aberta: boolean;
  nome: string;
  aoEscolher: (o: OQueMandar) => void;
  aoFechar: () => void;
}) {
  return (
    <Folha aberta={aberta} titulo={`Mandar para ${primeiroNomeDe(nome)}`} aoFechar={aoFechar}>
      {O_QUE_MANDAR.map((o) => (
        <OpcaoDaFolha
          key={o.id}
          icone={o.icone}
          nome={o.nome}
          explica={o.explica}
          aoTocar={() => {
            tocar();
            aoFechar();
            depoisDeFechar(() => aoEscolher(o.id));
          }}
        />
      ))}
    </Folha>
  );
}

/** O combinado aberto, embaixo do nome: à vista enquanto a conversa anda. */
export function FaixaDoCombinado({
  combinados,
  nome,
  agora,
  aoTocar,
}: {
  combinados: Combinado[];
  nome: string;
  agora: number;
  aoTocar: (c: Combinado) => void;
}) {
  const c = combinadoEmAberto(combinados);
  if (!c) return null;
  const chegou = esperaResposta(c, agora);
  const outros = combinados.filter((x) => x.situacao === 'aberto').length - 1;
  const quando = chegou && c.meu ? 'Chegou o dia: conte como foi' : `${deQuemE(c, nome)}, ${ateODia(c.dia, agora)}`;
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={`${semPontoFinal(c.texto)}. ${quando}`}
      accessibilityHint={chegou && c.meu ? 'Abre o Como foi?' : 'Abre os combinados desta conversa'}
      onPress={() => aoTocar(c)}
      style={estilos.faixa}
    >
      <Icone nome="combinado" tamanho={20} cor={cor.brasa} />
      <View style={{ flex: 1 }}>
        <Text style={estilos.textoDaFaixa} numberOfLines={1}>
          {c.texto}
        </Text>
        <Text style={[estilos.quandoDaFaixa, chegou && { color: tom.claro }]} numberOfLines={1}>
          {quando}
          {outros > 0 ? ` · e mais ${outros}` : ''}
        </Text>
      </View>
      <Icone nome="direita" tamanho={17} cor={cor.texto3} />
    </Toque>
  );
}

const ESTADO: Record<Combinado['situacao'], (c: Combinado, agora: number) => string> = {
  aberto: (c, agora) => ateODia(c.dia, agora),
  feito: () => 'feito',
  'ainda-nao': () => 'ainda não deu',
  desfeito: () => 'desfeito',
};

/** O que a dupla juntou até aqui: os combinados e as aulas que trocou. */
export function FolhaDosDois({
  aberta,
  conversa: c,
  agora,
  aoFechar,
  aoContar,
  aoIrPara,
}: {
  aberta: boolean;
  conversa: Conversa;
  agora: number;
  aoFechar: () => void;
  aoContar: (c: Combinado) => void;
  /** Leva até o cartão do combinado, na conversa. */
  aoIrPara: (c: Combinado) => void;
}) {
  const depois = (acao: () => void) => () => {
    tocar();
    aoFechar();
    depoisDeFechar(acao);
  };
  return (
    <Folha aberta={aberta} titulo={`Você e ${comoChamar(c.nome)}`} aoFechar={aoFechar}>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={estilos.dentro}>
        {c.combinados.length ? (
          <View>
            <Texto variante="corpoForte" accessibilityRole="header" style={estilos.secao}>
              Combinados
            </Texto>
            {c.combinados.map((x) => (
              <View key={x.id} style={estilos.linha}>
                <Toque
                  accessibilityRole="button"
                  accessibilityHint="Mostra na conversa"
                  onPress={depois(() => aoIrPara(x))}
                  style={estilos.linhaDoCombinado}
                >
                  <Icone
                    nome={x.situacao === 'feito' ? 'feito' : 'combinado'}
                    tamanho={22}
                    cor={x.situacao === 'feito' ? cor.destaque : x.situacao === 'aberto' ? tom.claro : cor.texto3}
                    cheio={x.situacao === 'feito'}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={estilos.nome} numberOfLines={2}>
                      {x.texto}
                    </Text>
                    <Text style={estilos.explica}>
                      {deQuemE(x, c.nome)}, {ESTADO[x.situacao](x, agora)}
                    </Text>
                  </View>
                </Toque>
                {daParaContar(x) ? (
                  <Toque
                    accessibilityRole="button"
                    accessibilityLabel={`Contar como foi: ${x.texto}`}
                    onPress={depois(() => aoContar(x))}
                    style={estilos.contar}
                  >
                    <Text style={estilos.textoDoContar}>Contar</Text>
                  </Toque>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
        {c.aulas.length ? (
          <View>
            <Texto variante="corpoForte" accessibilityRole="header" style={estilos.secao}>
              Aulas que vocês trocaram
            </Texto>
            {c.aulas.map((t) => (
              <LinhaDaAula key={`${t.conteudo}|${t.aula}`} trecho={t} aoTocar={depois(() => abrirTrecho(t))} />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Folha>
  );
}

function LinhaDaAula({ trecho: t, aoTocar }: { trecho: Trecho; aoTocar: () => void }) {
  const ponto = aPartirDe(t.segundos);
  const deOnde = useDeOndeE(t);
  return (
    <Toque
      accessibilityRole="button"
      accessibilityHint="Abre a aula"
      disabled={!trechoNoAr(t)}
      onPress={aoTocar}
      style={estilos.linhaDaAula}
    >
      <View style={estilos.miniatura}>
        <FotoDoTrecho trecho={t} largura={84} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={estilos.nome} numberOfLines={2}>
          {nomeDoTrecho(t)}
        </Text>
        <Text style={estilos.explica} numberOfLines={2}>
          {[deOnde, ponto].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </Toque>
  );
}

const estilos = StyleSheet.create({
  nome: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 21, color: cor.texto },
  explica: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  faixa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: cor.linha,
    backgroundColor: cor.camada,
  },
  textoDaFaixa: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 18, color: cor.texto },
  quandoDaFaixa: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  dentro: { gap: esp.md, paddingHorizontal: esp.md, paddingBottom: esp.xs },
  secao: { marginBottom: 4 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: esp.xs },
  linhaDoCombinado: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 },
  contar: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 6,
    backgroundColor: cor.camada3,
  },
  textoDoContar: { fontFamily: fonte.textoNegrito, fontSize: 14, lineHeight: 19, color: cor.texto },
  linhaDaAula: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 },
  miniatura: { width: 84, height: 48, borderRadius: 6, overflow: 'hidden', backgroundColor: cor.camada3 },
});
