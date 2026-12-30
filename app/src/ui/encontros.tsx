import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Linking, Platform, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { EncontroDaLoja, ItemDaLoja, Loja, OpcaoDaLoja, PedidoDaLoja } from '@/api/tipos';
import {
  dataDoCartao,
  diaPorExtenso,
  dizerCartao,
  dizerData,
  faixa,
  faltaDoPedido,
  folhaDe,
  noSeuRelogio,
  seloDoEncontro,
  vagasQueRestam,
  type SeloDoEncontro,
} from '@/dominio/encontros';
import { numero } from '@/dominio/formatos';
import { maiuscula, podePedirAviso } from '@/dominio/loja';

import { Botao, Texto, tocar, Toque } from './base';
import { Icone } from './icones';
import { abrirItem, COR_DO_CREDITO, MiniaturaDoItem, useAviseMe } from './loja';
import { useMedidas } from './medidas';
import { useAgora } from './mensagens/agora';
import { avisarNoApp } from './recado-do-app';
import { cor, esp, fonte, MARGEM, raio } from './tema';

/*
 * Os encontros ao vivo da Loja: a folha do calendário, o cartão da vitrine, o seu próximo encontro, a escolha da data, a agenda e a sala.
 * No site: folha-da-data.ts, cartao-do-encontro.ts, proximo-encontro.ts, escolher-data.ts e por-na-agenda.ts.
 */

/** O verde do mês na folha: o da marca, no tom que se lê sobre o papel claro. */
const VERDE_DO_MES = '#1C6B4C';
/** Quando o encontro já é assunto do dia: o "quanto falta" ganha cor. */
const DE_VESPERA = 86_400_000;

/** Abre um endereço fora do app. Sem quem abra (nenhum navegador, por exemplo), a tela diz. */
export function abrirFora(endereco: string, falha: string): void {
  Linking.openURL(endereco).catch(() => avisarNoApp({ texto: falha, erro: true }));
}

export const entrarNaSala = (sala: string) =>
  abrirFora(sala, 'Não deu para abrir a sala. O link também está no seu e-mail.');

/**
 * A folha do calendário: o mês, o dia e o dia da semana. É desenho: o texto ao lado diz a data por extenso, e o leitor de tela lê só
 * ele. A letra do aparelho a aumenta só um pouco, para o papel não rasgar.
 */
export function FolhaDaData({ data, style }: { data: string; style?: StyleProp<ViewStyle> }) {
  const f = folhaDe(data);
  return (
    <View
      style={[estilos.folha, style]}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={estilos.mes} maxFontSizeMultiplier={1.2}>
        {f.mes}
      </Text>
      <Text style={estilos.dia} maxFontSizeMultiplier={1.2}>
        {f.dia}
      </Text>
      <Text style={estilos.semana} maxFontSizeMultiplier={1.2}>
        {f.semana}
      </Text>
    </View>
  );
}

/** O estado em ícone e texto: a cor nunca diz sozinha. */
function Selo({ selo }: { selo: SeloDoEncontro }) {
  const tinta = selo.tom === 'bom' ? cor.sucesso : selo.tom === 'pouco' ? COR_DO_CREDITO : cor.texto2;
  return (
    <View style={estilos.selo}>
      <Icone nome={selo.icone} tamanho={16} cor={tinta} />
      <Text style={[estilos.textoDoSelo, { color: tinta }]}>{selo.texto}</Text>
    </View>
  );
}

/**
 * Um encontro na vitrine: a foto com a folha do calendário no canto (é a próxima data), o nome, a hora, o que é e o preço. Sem data
 * aberta, ou com a turma cheia, o "Avise-me" fica no próprio cartão.
 */
export function CartaoDoEncontro({ item: it, loja: l, largura }: { item: ItemDaLoja; loja: Loja; largura: number }) {
  const data = dataDoCartao(it);
  const selo = seloDoEncontro(it, l.saldo);
  const alcanca = l.saldo >= it.preco;
  return (
    <View style={[estilos.cartao, { width: largura }]}>
      <Toque
        accessibilityRole="link"
        accessibilityLabel={dizerCartao(it, l.saldo)}
        onPress={() => abrirItem(it.id)}
        style={estilos.corpoDoCartao}
      >
        <View>
          <MiniaturaDoItem item={it} raioDaBorda={0} largura={largura} />
          {data ? <FolhaDaData data={data.inicio} style={estilos.folhaNaFoto} /> : null}
        </View>
        <View style={estilos.textoDoCartao}>
          <Text style={estilos.nomeDoCartao}>{it.nome}</Text>
          {data ? (
            <View style={estilos.hora}>
              <Icone nome="relogio" tamanho={16} cor={cor.texto3} />
              <Text style={estilos.textoDaHora}>
                {data.faixa}
                {data.outras ? ` · mais ${data.outras} ${data.outras === 1 ? 'data' : 'datas'}` : ''}
              </Text>
            </View>
          ) : null}
          <Texto style={estilos.resumo}>{it.resumo}</Texto>
          <View style={estilos.pe}>
            <View style={estilos.preco}>
              <Icone nome="creditos" tamanho={18} cor={alcanca ? COR_DO_CREDITO : cor.texto3} cheio={alcanca} />
              <Text style={[estilos.textoDoPreco, alcanca && { color: COR_DO_CREDITO }]}>{numero(it.preco)}</Text>
            </View>
            {selo ? <Selo selo={selo} /> : null}
          </View>
        </View>
      </Toque>
      {!it.opcoes.length && podePedirAviso(it, l) ? <AviseMe item={it} loja={l} /> : null}
    </View>
  );
}

function AviseMe({ item: it, loja: l }: { item: ItemDaLoja; loja: Loja }) {
  const { ligado, alternar } = useAviseMe(it.id, l);
  const tinta = ligado ? cor.sucesso : cor.texto;
  return (
    <Toque
      accessibilityRole="button"
      accessibilityLabel={`${ligado ? 'Vamos avisar você' : 'Avise-me'}: ${it.nome}`}
      accessibilityState={{ selected: ligado }}
      onPress={alternar}
      style={[estilos.avisar, ligado && estilos.avisarLigado]}
    >
      <Icone nome={ligado ? 'check' : 'sino'} tamanho={18} cor={tinta} />
      <Text style={[estilos.textoDoAvisar, { color: tinta }]}>{ligado ? 'Vamos avisar você' : 'Avise-me'}</Text>
    </Toque>
  );
}

/** Quanto do próximo cartão aparece na ponta da fileira, para chamar o dedo. */
const PEDACO = 0.18;
/** A menor largura de um cartão: abaixo dela, o preço e o estado não cabem na mesma linha. */
const MENOR_CARTAO = 264;

/** A largura de cada cartão: os que cabem inteiros, com um pedaço do próximo. Um cartão só ocupa a tela, até o limite. */
function larguraDoCartao(tela: number, quantos: number, menor: number): number {
  const util = tela - MARGEM;
  const cabem = Math.max(1, Math.floor((util + esp.sm) / (menor + esp.sm)));
  if (quantos <= cabem) return Math.min((tela - MARGEM * 2 - esp.sm * (cabem - 1)) / cabem, 400);
  const inteiros = Math.max(1, Math.floor(util / (menor + esp.sm) - PEDACO));
  return (util - esp.sm * inteiros) / (inteiros + PEDACO);
}

/** Os encontros numa fileira de deslizar, de borda a borda. Os sem data entram menores: a folha do calendário não vem com eles. */
export function FileiraDeEncontros({ itens, loja, menores }: { itens: ItemDaLoja[]; loja: Loja; menores?: boolean }) {
  const { largura: tela } = useMedidas();
  const largura = Math.floor(larguraDoCartao(tela, itens.length, menores ? 216 : MENOR_CARTAO));
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={estilos.fileira}
      contentContainerStyle={estilos.dentroDaFileira}
    >
      {itens.map((i) => (
        <CartaoDoEncontro key={i.id} item={i} loja={loja} largura={largura} />
      ))}
    </ScrollView>
  );
}

/**
 * Seu próximo encontro, no alto da Loja: a data, quanto falta e, a partir da véspera, o botão da sala. Ao voltar para o app, a Loja é
 * lida de novo: é assim que o link da sala aparece.
 */
export function ProximoEncontro({ pedido: p, loja: l }: { pedido: PedidoDaLoja; loja: Loja }) {
  const agora = useAgora();
  const { largura, tablet } = useMedidas();
  const e = p.encontro;
  if (!e) return null;
  const item = l.itens.find((i) => i.id === p.item);
  const daqui = noSeuRelogio(e.inicio);
  const perto = !p.reservado && Date.parse(e.inicio) - agora < DE_VESPERA;
  const deitado = tablet && largura >= 960;
  return (
    <View style={[estilos.proximo, deitado && estilos.proximoDeitado]}>
      <LinearGradient
        colors={['rgba(63, 208, 201, 0.2)', 'rgba(63, 208, 201, 0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.75, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {deitado && item?.fotos.length ? (
        <View style={{ width: 176 }}>
          <MiniaturaDoItem item={item} largura={176} />
        </View>
      ) : null}
      <View style={[estilos.dadosDoProximo, deitado && { flex: 1 }]}>
        <FolhaDaData data={e.inicio} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={estilos.rotuloDoProximo} accessibilityRole="header">
            Seu próximo encontro
          </Text>
          <Text style={estilos.nomeDoProximo}>{p.nome}</Text>
          <Texto>
            {maiuscula(e.quando)}
            {daqui ? ` (${daqui})` : ''}
          </Texto>
        </View>
      </View>
      <View style={deitado ? estilos.acoesAoLado : { gap: esp.sm }}>
        <Text style={[estilos.falta, perto && { color: cor.sucesso }]}>{faltaDoPedido(p, e, agora)}</Text>
        <View style={estilos.botoesDoProximo}>
          {e.sala ? (
            <Botao
              rotulo="Entrar na sala"
              icone="videochamada"
              tipo="destaque"
              aoTocar={() => entrarNaSala(e.sala!)}
              style={!deitado && estilos.botaoLargo}
            />
          ) : null}
          <Botao
            rotulo="Ver o pedido"
            tipo="secundario"
            aoTocar={() => router.push({ pathname: '/loja/pedidos', params: { pedido: p.numero } })}
            style={!deitado && estilos.botaoLargo}
          />
        </View>
      </View>
    </View>
  );
}

/**
 * As datas de um encontro: a folha do calendário, o dia, a hora e as vagas. Para escolher, a linha inteira é o toque; só para ver, uma
 * lista. As datas que encheram aparecem no fim, sem escolha.
 */
export function EscolherData({
  opcoes,
  esgotadas = [],
  legenda,
  escolhida,
  erro,
  aoEscolher,
}: {
  opcoes: OpcaoDaLoja[];
  esgotadas?: OpcaoDaLoja[];
  legenda: string;
  escolhida?: string;
  erro?: string | null;
  /** Sem ela, as datas ficam só para ver. */
  aoEscolher?: (id: string) => void;
}) {
  return (
    <View style={{ gap: esp.xs }}>
      {opcoes.length ? (
        <View
          style={{ gap: esp.xs }}
          accessibilityRole={aoEscolher ? 'radiogroup' : undefined}
          accessibilityLabel={aoEscolher ? legenda : undefined}
        >
          <Text style={estilos.legenda}>{legenda}</Text>
          {opcoes.map((o) => (
            <LinhaDaData
              key={o.id}
              opcao={o}
              ligada={escolhida === o.id}
              comErro={!!erro}
              aoEscolher={aoEscolher && (() => aoEscolher(o.id))}
            />
          ))}
        </View>
      ) : null}
      {erro ? (
        <Text style={estilos.erro} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {erro}
        </Text>
      ) : null}
      {esgotadas.map((o) => (
        <LinhaDaData key={o.id} opcao={o} cheia />
      ))}
    </View>
  );
}

function LinhaDaData({
  opcao: o,
  cheia,
  ligada,
  comErro,
  aoEscolher,
}: {
  opcao: OpcaoDaLoja;
  cheia?: boolean;
  ligada?: boolean;
  comErro?: boolean;
  aoEscolher?: () => void;
}) {
  const miolo = (
    <>
      <FolhaDaData data={o.inicio} style={cheia && { opacity: 0.5 }} />
      <TextoDaData opcao={o} cheia={cheia} />
      {aoEscolher ? (
        <View style={[estilos.marca, ligada && estilos.marcaLigada]} aria-hidden>
          {ligada ? <Icone nome="check" tamanho={14} cor={cor.sobreDestaque} negrito /> : null}
        </View>
      ) : null}
    </>
  );
  if (!aoEscolher)
    return (
      <View style={estilos.data} accessible accessibilityLabel={dizerData(o, cheia)}>
        {miolo}
      </View>
    );
  return (
    <Toque
      accessibilityRole="radio"
      accessibilityLabel={dizerData(o)}
      accessibilityState={{ checked: !!ligada }}
      onPress={() => {
        tocar();
        aoEscolher();
      }}
      style={[estilos.data, ligada && estilos.dataLigada, comErro && !ligada && { borderColor: cor.erro }]}
    >
      {miolo}
    </Toque>
  );
}

/** O dia, a hora e as vagas de uma data, ao lado da folha. */
export function TextoDaData({ opcao: o, cheia }: { opcao: OpcaoDaLoja; cheia?: boolean }) {
  const daqui = noSeuRelogio(o.inicio);
  const vagas = cheia ? 'Vagas esgotadas' : vagasQueRestam(o);
  return (
    <View style={{ flex: 1, gap: 1 }}>
      <Text style={[estilos.diaDaData, cheia && { color: cor.texto2 }]}>{maiuscula(diaPorExtenso(o.inicio))}</Text>
      <Text style={estilos.horaDaData}>{faixa(o.inicio, o.fim)}</Text>
      {daqui ? <Text style={estilos.horaDaData}>{daqui}</Text> : null}
      {vagas ? <Text style={[estilos.horaDaData, !cheia && estilos.escasso]}>{vagas}</Text> : null}
    </View>
  );
}

/**
 * Pôr o encontro na agenda: no iPhone, o arquivo que a agenda dele abre; no Android, o Google Agenda com tudo preenchido. O convite não
 * leva o link da sala, que chega um dia antes.
 */
export function PorNaAgenda({ encontro }: { encontro: EncontroDaLoja }) {
  return (
    <Botao
      rotulo="Pôr na agenda"
      icone="calendario"
      tipo="secundario"
      aoTocar={() =>
        abrirFora(
          Platform.OS === 'ios' ? encontro.agenda : encontro.google,
          'Não deu para abrir a agenda. O convite também foi para o seu e-mail.',
        )
      }
      cheio
    />
  );
}

const estilos = StyleSheet.create({
  folha: {
    width: 54,
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 7,
    borderRadius: 12,
    backgroundColor: cor.texto,
  },
  mes: {
    fontFamily: fonte.textoNegrito,
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: VERDE_DO_MES,
  },
  dia: {
    fontFamily: fonte.titulo,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.5,
    color: cor.abeto,
    fontVariant: ['tabular-nums'],
  },
  semana: { fontFamily: fonte.textoForte, fontSize: 11, lineHeight: 13, color: cor.abeto },

  fileira: { marginHorizontal: -MARGEM },
  dentroDaFileira: { gap: esp.sm, paddingHorizontal: MARGEM },
  cartao: { overflow: 'hidden', borderRadius: raio.folha, backgroundColor: cor.camada },
  corpoDoCartao: { flexGrow: 1 },
  folhaNaFoto: { position: 'absolute', top: esp.sm, left: esp.sm },
  textoDoCartao: { flexGrow: 1, gap: esp.xs, padding: esp.md },
  nomeDoCartao: { fontFamily: fonte.titulo, fontSize: 19, lineHeight: 23, letterSpacing: -0.2, color: cor.texto },
  hora: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  textoDaHora: { flex: 1, fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: cor.texto },
  resumo: { fontSize: 14, lineHeight: 20 },
  // O preço de todos os cartões da fileira fica na mesma altura.
  pe: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: esp.sm,
    rowGap: esp.xxs,
    marginTop: 'auto',
    paddingTop: esp.xs,
  },
  preco: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  textoDoPreco: { fontFamily: fonte.textoNegrito, fontSize: 17, color: cor.texto2, fontVariant: ['tabular-nums'] },
  selo: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  textoDoSelo: { fontFamily: fonte.textoForte, fontSize: 13.5, lineHeight: 18 },
  avisar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: esp.xs,
    minHeight: 48,
    marginHorizontal: esp.md,
    marginBottom: esp.md,
    borderRadius: raio.campo,
    backgroundColor: 'rgba(237, 242, 239, 0.12)',
  },
  avisarLigado: { backgroundColor: 'rgba(91, 227, 160, 0.12)' },
  textoDoAvisar: { fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 20 },

  proximo: {
    overflow: 'hidden',
    gap: esp.md,
    padding: esp.md,
    borderRadius: raio.folha,
    backgroundColor: cor.camada2,
  },
  proximoDeitado: { flexDirection: 'row', alignItems: 'center', gap: esp.lg },
  dadosDoProximo: { flexDirection: 'row', alignItems: 'flex-start', gap: esp.sm },
  rotuloDoProximo: { fontFamily: fonte.textoForte, fontSize: 13.5, lineHeight: 18, color: cor.texto2 },
  nomeDoProximo: { fontFamily: fonte.titulo, fontSize: 21, lineHeight: 25, letterSpacing: -0.2, color: cor.texto },
  falta: { fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 20, color: cor.texto },
  acoesAoLado: { alignItems: 'flex-end', gap: esp.sm },
  botoesDoProximo: { flexDirection: 'row', flexWrap: 'wrap', gap: esp.xs },
  botaoLargo: { flexGrow: 1 },

  legenda: { fontFamily: fonte.textoForte, fontSize: 16, lineHeight: 21, color: cor.texto },
  data: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    padding: 10,
    paddingRight: esp.sm,
    borderRadius: raio.folha,
    borderWidth: 1.5,
    borderColor: cor.linha,
  },
  dataLigada: { borderColor: cor.destaque, backgroundColor: 'rgba(63, 208, 201, 0.1)' },
  diaDaData: { fontFamily: fonte.textoForte, fontSize: 15.5, lineHeight: 21, color: cor.texto },
  horaDaData: { fontFamily: fonte.textoMedio, fontSize: 14, lineHeight: 19, color: cor.texto2 },
  escasso: { fontFamily: fonte.textoNegrito, color: COR_DO_CREDITO },
  marca: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: cor.linhaForte,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marcaLigada: { borderColor: cor.destaque, backgroundColor: cor.destaque },
  erro: { fontFamily: fonte.textoMedio, fontSize: 13.5, lineHeight: 18, color: cor.erro },
});
