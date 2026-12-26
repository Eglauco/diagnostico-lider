import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';

import { useCatalogo } from '@/api/consultas';
import { useSessao } from '@/api/sessao';
import { aulasDe, fotoDaAula } from '@/dominio/catalogo';
import { focoDa, fonteDaImagem } from '@/dominio/imagens';
import {
  aPartirDe,
  comoChamar,
  caminhoDoCombinado,
  daParaContar,
  deQuemE,
  desdeODia,
  esperaResposta,
  feitoQuando,
  horaDe,
  nomeDoDia,
  nomeDoTrecho,
  quemContou,
  trechoNoAr,
  type Combinado,
  type Mensagem,
  type Olhares,
  type PessoaDaConversa,
  type Trecho,
} from '@/dominio/mensagens';
import { Avatar } from '@/ui/avatar';
import { Texto, tocar, Toque, useLetraGrande } from '@/ui/base';
import { Icone, type NomeDoIcone } from '@/ui/icones';
import { cor, fonte, raio, tipo } from '@/ui/tema';

import { CurvaDoCombinado } from './curva-do-combinado';
import { useDeOndeE } from './de-onde';
import { AvatarDe } from './quem';
import { TextoDaMensagem } from './texto';
import { tom } from './tons';

/** O que a linha dá a cada cartão: segurar abre o menu, e o leitor de tela ouve a mensagem inteira. */
export type ToqueNaMensagem = Pick<
  PressableProps,
  'delayLongPress' | 'accessibilityLabel' | 'accessibilityActions' | 'onAccessibilityAction'
> & { onLongPress: () => void };

/** Abre a aula no ponto exato, ou a página do conteúdo inteiro. */
export function abrirTrecho(t: Trecho): void {
  if (!trechoNoAr(t)) return;
  if (!t.aula) router.push({ pathname: '/conteudo/[id]', params: { id: t.conteudo } });
  else
    router.push({
      pathname: '/assistir/[id]',
      params: { id: t.conteudo, aula: t.aula, ...(t.segundos === null ? {} : { em: String(t.segundos) }) },
    });
}

/** A foto da aula (a miniatura do vídeo) ou a capa do conteúdo, do catálogo que já está no app. */
export function FotoDoTrecho({ trecho, largura }: { trecho: Trecho; largura: number }) {
  const t = useCatalogo().titulo(trecho.conteudo);
  const aula = t && trecho.aula ? aulasDe(t).find((a) => a.id === trecho.aula) : undefined;
  const foto = t ? (aula ? fotoDaAula(t, aula) : `${t.foto}?ar=16:9`) : null;
  const fonteDaFoto = fonteDaImagem(foto, largura, 16 / 9);
  return fonteDaFoto ? (
    <Image
      source={fonteDaFoto}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      contentPosition={focoDa(foto)}
      transition={150}
      accessible={false}
    />
  ) : null;
}

/** A foto com o play e o minuto por cima. */
function Capa({
  trecho,
  largura,
  altura,
  botao = 44,
}: {
  trecho: Trecho;
  largura: number;
  altura: number;
  botao?: number;
}) {
  const ponto = aPartirDe(trecho.segundos);
  return (
    <View style={{ width: largura, height: altura, backgroundColor: cor.camada3 }}>
      <FotoDoTrecho trecho={trecho} largura={largura} />
      <LinearGradient
        colors={['rgba(5, 14, 11, 0)', 'rgba(5, 14, 11, 0.78)']}
        locations={[0.4, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={[estilos.play, { width: botao, height: botao, borderRadius: botao / 2 }]}>
        <Icone nome="play" tamanho={botao * 0.45} cor={cor.fundo} cheio />
      </View>
      {ponto ? <Text style={estilos.minuto}>{ponto}</Text> : null}
    </View>
  );
}

/** Uma aula mandada na conversa: um toque abre no minuto certo. deitado: a foto do lado, no tablet. */
export function CartaoDaAula({
  trecho,
  minha,
  texto,
  largura,
  deitado,
  toque,
}: {
  trecho: Trecho;
  minha: boolean;
  texto: string | null;
  largura: number;
  deitado?: boolean;
  toque?: ToqueNaMensagem;
}) {
  const noAr = trechoNoAr(trecho);
  const deOnde = useDeOndeE(trecho);
  const apagado = minha ? tom.sobreMinha : cor.texto2;
  const foto = deitado ? { largura: 200, altura: 113 } : { largura, altura: Math.round((largura * 14) / 27) };
  return (
    <Pressable
      {...toque}
      accessibilityRole={noAr ? 'button' : undefined}
      accessibilityHint={noAr ? 'Abre a aula' : undefined}
      onPress={noAr ? () => abrirTrecho(trecho) : undefined}
      style={({ pressed }) => [
        { width: largura, backgroundColor: minha ? tom.minha : cor.camada2 },
        pressed && noAr && { opacity: 0.85 },
      ]}
    >
      <View style={deitado ? { flexDirection: 'row' } : null}>
        {noAr ? <Capa trecho={trecho} largura={foto.largura} altura={foto.altura} /> : null}
        <View style={[estilos.nomeDaAula, deitado && { flex: 1, alignItems: 'center', paddingHorizontal: 16 }]}>
          {noAr ? null : <Icone nome="alerta" tamanho={18} cor={apagado} />}
          <View style={{ flexShrink: 1 }}>
            <Text style={estilos.aula} numberOfLines={2}>
              {nomeDoTrecho(trecho)}
            </Text>
            {deOnde ? (
              <Text style={[estilos.deOnde, { color: apagado }]} numberOfLines={2}>
                {deOnde}
              </Text>
            ) : null}
          </View>
        </View>
      </View>
      {texto ? (
        <View style={[estilos.recado, deitado && { paddingTop: 10 }]}>
          <TextoDaMensagem texto={texto} corDoLink={minha ? tom.claro : cor.destaque} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** O alto dos cartões: o ícone e, em letras pequenas, o que é e de quem. */
function Etiqueta({
  icone,
  texto,
  cheio,
  corDaLetra = tom.claro,
}: {
  icone: NomeDoIcone;
  texto: string;
  cheio?: boolean;
  corDaLetra?: string;
}) {
  return (
    <View style={estilos.etiqueta}>
      <Icone nome={icone} tamanho={16} cor={corDaLetra} cheio={cheio} />
      <Text style={[estilos.textoDaEtiqueta, { color: corDaLetra }]} numberOfLines={1}>
        {texto}
      </Text>
    </View>
  );
}

/** Um botão dentro de um cartão: 48 de altura, cinza ou claro (o que chama). */
function BotaoDoCartao({
  rotulo,
  nome,
  icone,
  claro,
  marcado,
  aoTocar,
}: {
  rotulo: string;
  nome?: string;
  icone?: NomeDoIcone;
  claro?: boolean;
  marcado?: boolean;
  aoTocar: () => void;
}) {
  const letraGrande = useLetraGrande();
  return (
    <Toque
      accessibilityRole={marcado === undefined ? 'button' : 'togglebutton'}
      accessibilityLabel={nome ?? rotulo}
      accessibilityState={marcado === undefined ? undefined : { checked: marcado }}
      onPress={() => {
        tocar();
        aoTocar();
      }}
      style={[estilos.botao, claro && { backgroundColor: cor.texto }]}
    >
      {icone ? <Icone nome={icone} tamanho={20} cor={claro ? cor.fundo : cor.destaque} negrito /> : null}
      <Text
        style={[estilos.textoDoBotao, claro && { color: cor.fundo }, letraGrande && estilos.textoGrande]}
        numberOfLines={letraGrande ? 2 : 1}
      >
        {rotulo}
      </Text>
    </Toque>
  );
}

/** O dia em que combinaram, ou a hora, se foi no mesmo dia do combinado ("hoje" nas duas pontas não diria nada). */
const desdeQuando = (c: Combinado, agora: number) =>
  desdeODia(c.criadoEm, agora) === nomeDoDia(c.dia, agora) ? horaDe(c.criadoEm) : desdeODia(c.criadoEm, agora);

/** O dia em que combinaram e o dia combinado, embaixo da curva. */
function Pontas({ de, ate, forte }: { de: string; ate: string; forte?: boolean }) {
  return (
    <View style={estilos.pontas}>
      <Text style={estilos.ponta}>{de}</Text>
      <Text style={[estilos.ponta, forte && { color: cor.texto, fontFamily: fonte.textoForte }]}>{ate}</Text>
    </View>
  );
}

/** "Da aula Fatos, não rótulos": de onde o combinado nasceu. */
export function DaAula({ trecho }: { trecho: Trecho }) {
  return (
    <Toque
      accessibilityRole="button"
      accessibilityHint="Abre a aula"
      disabled={!trechoNoAr(trecho)}
      onPress={() => abrirTrecho(trecho)}
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
      style={estilos.daAula}
    >
      <View style={estilos.sinalDaAula}>
        <Icone nome="play" tamanho={14} cor={tom.claro} cheio />
      </View>
      <Text style={estilos.textoDaAula} numberOfLines={2}>
        {trecho.aula ? 'Da aula ' : 'Do conteúdo '}
        {nomeDoTrecho(trecho)}
      </Text>
    </Toque>
  );
}

const FIM_DO_COMBINADO: Record<Exclude<Combinado['situacao'], 'aberto'>, { icone: NomeDoIcone; texto: string }> = {
  feito: { icone: 'feito', texto: 'Feito' },
  'ainda-nao': { icone: 'relogio', texto: 'Ainda não deu' },
  desfeito: { icone: 'fechar', texto: 'Combinado desfeito' },
};

/** O combinado da dupla: o que vai praticar, a curva até o dia e o "Estou junto" do colega. */
export function CartaoDoCombinado({
  combinado: c,
  nome,
  agora,
  largura,
  sobreCamada2,
  toque,
  aoFicarJunto,
  aoContar,
}: {
  combinado: Combinado;
  nome: string;
  agora: number;
  largura: number;
  /** O recebido fica sobre a cor das bolhas da outra pessoa. */
  sobreCamada2?: boolean;
  toque?: ToqueNaMensagem;
  /** Nulo: só para ver (a conversa está parada, ou é a cópia do menu). */
  aoFicarJunto?: (() => void) | null;
  aoContar?: (() => void) | null;
}) {
  const aberto = c.situacao === 'aberto';
  const chegou = esperaResposta(c, agora);
  const fim = aberto ? null : FIM_DO_COMBINADO[c.situacao as Exclude<Combinado['situacao'], 'aberto'>];
  return (
    <Pressable
      accessible={false}
      onLongPress={toque?.onLongPress}
      delayLongPress={toque?.delayLongPress}
      style={[estilos.combinado, { width: largura, backgroundColor: sobreCamada2 ? cor.camada2 : cor.camada }]}
    >
      <View
        accessible
        accessibilityLabel={toque?.accessibilityLabel}
        accessibilityActions={toque?.accessibilityActions}
        onAccessibilityAction={toque?.onAccessibilityAction}
      >
        <Etiqueta icone="combinado" texto={deQuemE(c, nome)} />
        <Text style={estilos.oQue}>{c.texto}</Text>
      </View>
      {c.trecho ? <DaAula trecho={c.trecho} /> : null}
      {c.situacao === 'desfeito' ? null : (
        <>
          <CurvaDoCombinado largura={largura - 32} altura={58} onde={caminhoDoCombinado(c, agora)} />
          <Pontas de={desdeQuando(c, agora)} ate={nomeDoDia(c.dia, agora)} forte={chegou || !aberto} />
        </>
      )}
      {fim ? (
        <View style={estilos.estadoDoCombinado}>
          <Icone
            nome={fim.icone}
            tamanho={18}
            cor={c.situacao === 'feito' ? cor.destaque : cor.texto3}
            cheio={c.situacao === 'feito'}
          />
          <Text style={estilos.textoDoEstado}>{c.situacao === 'feito' ? feitoQuando(c, agora) : fim.texto}</Text>
        </View>
      ) : null}
      {c.meu && c.junto ? (
        <View style={estilos.estadoDoCombinado}>
          <Icone nome="check" tamanho={18} cor={cor.destaque} negrito />
          <Text style={estilos.textoDoEstado}>{comoChamar(nome, true)} está nessa com você</Text>
        </View>
      ) : null}
      {!c.meu && !aberto && c.junto ? (
        <View style={estilos.estadoDoCombinado}>
          <Icone nome="check" tamanho={18} cor={cor.destaque} negrito />
          <Text style={estilos.textoDoEstado}>Você esteve junto</Text>
        </View>
      ) : null}
      {aberto && !c.meu && aoFicarJunto ? (
        <BotaoDoCartao
          rotulo={c.junto ? 'Você está junto' : 'Estou junto'}
          nome={
            c.junto ? 'Você está junto. Toque para tirar' : `Estou junto: apoiar o combinado de ${comoChamar(nome)}`
          }
          icone={c.junto ? 'check' : undefined}
          marcado={c.junto}
          aoTocar={aoFicarJunto}
        />
      ) : null}
      {daParaContar(c) && aoContar ? (
        <BotaoDoCartao rotulo="Contar como foi" claro={chegou} aoTocar={aoContar} />
      ) : null}
    </Pressable>
  );
}

/**
 * "Tatiane fez": a resposta de um combinado, com a curva completa (as datas estão no cartão do combinado). O que a pessoa
 * contou vem numa bolha embaixo.
 */
export function CartaoComoFoi({
  m,
  nome,
  agora,
  largura,
  toque,
}: {
  m: Mensagem;
  nome: string;
  agora: number;
  largura: number;
  toque?: ToqueNaMensagem;
}) {
  const c = m.combinado;
  const como = m.comoFoi?.como ?? 'feito';
  const feito = como === 'feito';
  const dia = como === 'remarcado' ? (m.comoFoi?.dia ?? c?.dia) : null;
  // O título grande já está no cartão do combinado, logo acima: aqui, a novidade é outra.
  const leve = como === 'remarcado' || como === 'desfeito';
  return (
    <Pressable
      {...toque}
      style={[estilos.combinado, { width: largura, backgroundColor: m.minha ? cor.camada : cor.camada2 }]}
    >
      <Etiqueta
        icone={feito ? 'feito' : como === 'remarcado' ? 'calendario' : como === 'desfeito' ? 'fechar' : 'relogio'}
        texto={quemContou(como, m.minha, nome)}
        cheio={feito}
        corDaLetra={feito || como === 'remarcado' ? tom.claro : cor.texto2}
      />
      {c ? <Text style={leve ? estilos.oQueLeve : estilos.oQue}>{c.texto}</Text> : null}
      {feito && c ? <CurvaDoCombinado largura={largura - 32} altura={58} onde={1} /> : null}
      {dia ? <Text style={estilos.novoDia}>Agora para {nomeDoDia(dia, agora)}</Text> : null}
    </Pressable>
  );
}

function Resposta({ avatar, nome, texto }: { avatar: ReactNode; nome: string; texto: string }) {
  return (
    <View style={estilos.resposta}>
      {avatar}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={estilos.quemRespondeu}>{nome}</Text>
        <TextoDaMensagem texto={texto} style={estilos.textoDaResposta} />
      </View>
    </View>
  );
}

/** Uma pergunta para os dois sobre a mesma aula: as respostas ficam cobertas até as duas chegarem. */
export function CartaoDosOlhares({
  olhares: o,
  pessoa,
  nome,
  largura,
  toque,
  aoResponder,
}: {
  olhares: Olhares;
  pessoa: PessoaDaConversa | null;
  nome: string;
  largura: number;
  toque?: ToqueNaMensagem;
  /** Nulo: só para ver. */
  aoResponder?: (() => void) | null;
}) {
  const eu = useSessao().pessoa;
  const primeiro = comoChamar(nome, true);
  const espera = o.outraResposta
    ? 'Abre quando você responder'
    : pessoa
      ? `Falta a resposta de ${comoChamar(nome)}. As duas abrem juntas.`
      : 'A conta foi excluída antes da resposta.';
  const meu = <Avatar foto={eu?.foto} inicial={eu?.inicial ?? '?'} tamanho={28} />;
  const dela = <AvatarDe pessoa={pessoa} tamanho={28} />;
  const juntas = o.minhaResposta && o.outraResposta?.texto;
  return (
    <Pressable
      accessible={false}
      onLongPress={toque?.onLongPress}
      delayLongPress={toque?.delayLongPress}
      style={[estilos.olhares, { width: largura }]}
    >
      {trechoNoAr(o.trecho) ? (
        <Toque
          accessibilityRole="button"
          accessibilityLabel={`Abrir a aula ${nomeDoTrecho(o.trecho)}${o.trecho.segundos ? `, ${aPartirDe(o.trecho.segundos)}` : ''}`}
          onPress={() => abrirTrecho(o.trecho)}
          onLongPress={toque?.onLongPress}
        >
          <Capa trecho={o.trecho} largura={largura - 3} altura={112} botao={40} />
        </Toque>
      ) : null}
      <View style={estilos.dentroDosOlhares}>
        <View
          accessible
          accessibilityLabel={toque?.accessibilityLabel}
          accessibilityActions={toque?.accessibilityActions}
          onAccessibilityAction={toque?.onAccessibilityAction}
          style={{ gap: 6 }}
        >
          <Etiqueta icone="olhares" texto="Mesma aula, dois olhares" />
          <Text style={estilos.pergunta}>{o.pergunta}</Text>
          <Text style={estilos.nomeDaAulaDosOlhares} numberOfLines={1}>
            {nomeDoTrecho(o.trecho)}
          </Text>
        </View>
        <View style={estilos.divisa} />
        {juntas ? (
          <>
            <Resposta
              avatar={o.meu ? meu : dela}
              nome={o.meu ? 'Você' : primeiro}
              texto={o.meu ? o.minhaResposta!.texto : o.outraResposta!.texto!}
            />
            <Resposta
              avatar={o.meu ? dela : meu}
              nome={o.meu ? primeiro : 'Você'}
              texto={o.meu ? o.outraResposta!.texto! : o.minhaResposta!.texto}
            />
          </>
        ) : (
          <>
            {o.minhaResposta ? <Resposta avatar={meu} nome="Você" texto={o.minhaResposta.texto} /> : null}
            <View
              style={estilos.resposta}
              accessible
              accessibilityLabel={o.outraResposta ? `${primeiro} já respondeu. ${espera}` : espera}
            >
              {dela}
              <View style={{ flex: 1, gap: 7, paddingTop: 4 }}>
                {o.outraResposta ? (
                  <>
                    <View style={estilos.coberta} />
                    <View style={[estilos.coberta, { width: '70%' }]} />
                  </>
                ) : null}
                <View style={estilos.quandoAbre}>
                  <Icone
                    nome={o.outraResposta ? 'trancado' : pessoa ? 'relogio' : 'fechar'}
                    tamanho={14}
                    cor={cor.texto3}
                  />
                  <Texto variante="legenda" style={{ flexShrink: 1 }}>
                    {espera}
                  </Texto>
                </View>
              </View>
            </View>
            {o.minhaResposta || !aoResponder ? null : (
              <BotaoDoCartao rotulo="Escrever a minha resposta" claro aoTocar={aoResponder} />
            )}
          </>
        )}
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  play: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: cor.texto,
  },
  minuto: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: raio.botao,
    overflow: 'hidden',
    backgroundColor: cor.veu,
    fontFamily: fonte.textoNegrito,
    fontSize: 13,
    lineHeight: 17,
    color: cor.texto,
  },
  nomeDaAula: { flexDirection: 'row', gap: 8, paddingTop: 11, paddingHorizontal: 13, paddingBottom: 12 },
  aula: { fontFamily: fonte.titulo, fontSize: 16, lineHeight: 20, color: cor.texto },
  deOnde: { marginTop: 2, fontFamily: fonte.texto, fontSize: 14, lineHeight: 19 },
  recado: { paddingHorizontal: 13, paddingBottom: 11 },
  combinado: { padding: 14, borderWidth: 1.5, borderColor: tom.borda },
  etiqueta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  textoDaEtiqueta: { ...tipo.mini, flexShrink: 1, textTransform: 'uppercase' },
  oQue: {
    marginTop: 6,
    marginBottom: 8,
    fontFamily: fonte.titulo,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: cor.texto,
  },
  oQueLeve: { marginTop: 6, fontFamily: fonte.textoMedio, fontSize: 15, lineHeight: 21, color: cor.texto2 },
  pontas: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 2 },
  ponta: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  /** Na primeira linha do nome da aula, mesmo que ele ocupe duas. */
  sinalDaAula: { height: 19, justifyContent: 'center' },
  daAula: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    gap: 6,
    marginBottom: 8,
  },
  textoDaAula: {
    flexShrink: 1,
    fontFamily: fonte.textoMedio,
    fontSize: 14,
    lineHeight: 19,
    color: cor.texto2,
  },
  estadoDoCombinado: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  textoDoEstado: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19, color: cor.texto },
  novoDia: {
    marginTop: 4,
    fontFamily: fonte.titulo,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: cor.texto,
  },
  botao: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: raio.botao,
    backgroundColor: cor.camada3,
  },
  textoDoBotao: { fontFamily: fonte.textoNegrito, fontSize: 15, lineHeight: 20, color: cor.texto },
  textoGrande: { flexShrink: 1, textAlign: 'center' },
  olhares: { overflow: 'hidden', borderWidth: 1.5, borderColor: tom.borda, backgroundColor: cor.camada },
  dentroDosOlhares: { padding: 14, gap: 12 },
  pergunta: { fontFamily: fonte.titulo, fontSize: 18, lineHeight: 23, letterSpacing: -0.2, color: cor.texto },
  nomeDaAulaDosOlhares: { fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto3 },
  divisa: { height: 1, backgroundColor: cor.linha },
  resposta: { flexDirection: 'row', gap: 10 },
  quemRespondeu: { fontFamily: fonte.textoForte, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  textoDaResposta: { fontSize: 15, lineHeight: 21 },
  coberta: { height: 9, borderRadius: 5, backgroundColor: cor.camada3 },
  quandoAbre: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
});
