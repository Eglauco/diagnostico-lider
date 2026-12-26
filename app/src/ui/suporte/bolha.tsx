import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { imagemDaqui } from '@/api/suporte';
import { fonteDaImagem } from '@/dominio/imagens';
import { horaDe } from '@/dominio/mensagens';
import { dizerFala, type Fala } from '@/dominio/suporte';
import { tocar, Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { abrirLink, linkDe, TextoDaMensagem } from '@/ui/mensagens/texto';
import { tom } from '@/ui/mensagens/tons';
import { cor, fonte } from '@/ui/tema';

import type { ImagemDaFala } from './imagem-grande';
import { Rosto } from './rosto';

/** O rosto de quem atende, ao lado do que a pessoa escreveu. */
export const ROSTO_DA_BOLHA = 32;
const ENTRE = 8;

/** O tamanho da imagem na conversa, com o lugar dela guardado antes de baixar: nada pula quando ela chega. */
function medidas(i: ImagemDaFala, maxima: number): { width: number; height: number } {
  const largura = Math.max(96, Math.min(280, maxima, i.largura, (320 * i.largura) / Math.max(1, i.altura)));
  return { width: largura, height: Math.min(320, Math.max(72, (largura * i.altura) / Math.max(1, i.largura))) };
}

/** Só o endereço manda na imagem: cada leitura do atendimento traz o objeto de novo, e ela não pode ser buscada outra vez. */
const Foto = memo(function Foto({ uri, url }: { uri: string | null; url: string | null }) {
  return (
    <Image
      source={uri ? { uri } : fonteDaImagem(url, 280)}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      transition={120}
      accessible={false}
    />
  );
});

/**
 * O que alguém disse: o nome na primeira de um grupo, o rosto e a hora na última. O que ainda não saiu fica à vista com o que
 * está acontecendo, e nunca some.
 */
export function Bolha({
  f,
  primeira,
  ultima,
  maxima,
  recibo,
  aoAbrirImagem,
  aoCopiar,
  aoTentar,
  aoApagar,
}: {
  f: Fala;
  primeira: boolean;
  ultima: boolean;
  /** A largura que uma bolha pode ter. */
  maxima: number;
  /** Só na última que eu mandei: "Lida" ou "Enviada". */
  recibo?: { lida: boolean };
  aoAbrirImagem: (imagem: ImagemDaFala) => void;
  /** Segurar a mensagem copia o texto dela (um passo a passo, um endereço). */
  aoCopiar: (texto: string) => void;
  aoTentar: () => void;
  aoApagar: () => void;
}) {
  const minha = f.de === 'eu';
  const s = f.saindo;
  const hora = horaDe(f.em);
  const falhou = s?.estado === 'falhou';
  const dito = [
    dizerFala(f, hora),
    s ? (falhou ? 'Não foi enviada' : s.estado === 'esperando' ? 'Sai quando a internet voltar' : 'Enviando') : null,
    recibo ? (recibo.lida ? 'Lida' : 'Enviada') : null,
  ]
    .filter(Boolean)
    .join('. ');
  // A que saiu deste aparelho continua sendo a daqui, sem baixar de novo.
  const imagem = f.imagem && { ...f.imagem, uri: f.imagem.uri ?? (f.imagem.url ? imagemDaqui(f.chave) : null) };
  const abre = imagem && (imagem.url || imagem.uri);
  const link = linkDe(f.texto);
  const copiar = () => {
    tocar();
    aoCopiar(f.texto ?? '');
  };
  return (
    <View style={{ marginTop: primeira ? 12 : 3 }}>
      <View style={[estilos.linha, minha && { justifyContent: 'flex-end' }]}>
        {minha ? null : (
          <View style={estilos.doRosto}>
            {ultima ? <Rosto quem={{ nome: f.nome ?? 'Suporte', foto: f.foto }} tamanho={ROSTO_DA_BOLHA} /> : null}
          </View>
        )}
        <View
          style={{ maxWidth: maxima, alignItems: minha ? 'flex-end' : 'flex-start' }}
          // Uma fala é uma parada só do leitor de tela; o que dá para fazer com ela fica nas ações.
          accessible={!abre}
          accessibilityLabel={dito}
          accessibilityActions={
            abre || !f.texto
              ? undefined
              : [
                  { name: 'copiar', label: 'Copiar o texto' },
                  ...(link ? [{ name: 'link', label: 'Abrir o endereço' }] : []),
                ]
          }
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'link' && link) abrirLink(link);
            else copiar();
          }}
        >
          {!minha && primeira && f.nome ? (
            <Text style={estilos.nome} numberOfLines={1}>
              {f.nome}
            </Text>
          ) : null}
          {imagem ? (
            abre ? (
              <Toque
                accessibilityRole="imagebutton"
                accessibilityLabel={`${dito}. Ver a imagem maior`}
                onPress={() => {
                  tocar();
                  aoAbrirImagem(imagem);
                }}
                style={[
                  estilos.imagem,
                  medidas(imagem, maxima),
                  minha ? estilos.cantoMeu : estilos.cantoDela,
                  !!s && { opacity: 0.7 },
                ]}
              >
                <Foto uri={imagem.uri} url={imagem.url} />
              </Toque>
            ) : (
              <View style={[estilos.bolha, minha ? estilos.minha : estilos.dela]}>
                <Text style={estilos.apagada}>Esta imagem já foi apagada: o prazo de guarda acabou.</Text>
              </View>
            )
          ) : null}
          {f.texto ? (
            <Pressable
              accessible={false}
              onLongPress={copiar}
              delayLongPress={350}
              style={[
                estilos.bolha,
                minha ? estilos.minha : estilos.dela,
                !!imagem && { marginTop: 3 },
                !!s && !falhou && { opacity: 0.8 },
              ]}
            >
              <TextoDaMensagem texto={f.texto} style={{ color: cor.texto }} corDoLink={tom.claro} aoSegurar={copiar} />
            </Pressable>
          ) : null}
        </View>
      </View>
      {ultima || s ? (
        <View style={[estilos.hora, minha ? estilos.horaMinha : estilos.horaDela]} aria-hidden>
          <Text style={estilos.textoDaHora}>
            {s ? (falhou ? hora : s.estado === 'esperando' ? 'Sai quando a internet voltar' : 'Enviando…') : hora}
            {recibo ? ` · ${recibo.lida ? 'Lida' : 'Enviada'}` : ''}
          </Text>
          {s ? (
            <Icone
              nome={falhou ? 'alerta' : s.estado === 'esperando' ? 'semRede' : 'relogio'}
              tamanho={falhou ? 16 : 14}
              cor={falhou ? cor.erro : cor.texto3}
            />
          ) : recibo ? (
            <Icone
              nome={recibo.lida ? 'lida' : 'check'}
              tamanho={recibo.lida ? 18 : 15}
              cor={recibo.lida ? cor.destaque : cor.texto3}
            />
          ) : null}
        </View>
      ) : null}
      {falhou && ultima ? (
        <View style={estilos.falha}>
          <Text style={estilos.motivo} role="alert">
            {s.falha ?? 'Não foi enviada. Confira a internet.'}
          </Text>
          <View style={{ flexDirection: 'row' }}>
            <Acao rotulo="Apagar" tinta={cor.texto2} aoTocar={aoApagar} />
            <Acao rotulo="Tentar de novo" tinta={cor.destaque} aoTocar={aoTentar} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Acao({ rotulo, tinta, aoTocar }: { rotulo: string; tinta: string; aoTocar: () => void }) {
  return (
    <Toque
      accessibilityRole="button"
      onPress={() => {
        tocar();
        aoTocar();
      }}
      style={estilos.acao}
    >
      <Text style={[estilos.nomeDaAcao, { color: tinta }]}>{rotulo}</Text>
    </Toque>
  );
}

/** O que aconteceu no atendimento (quem entrou, quem passou, o fim), no meio da conversa. */
export function Avisos({ textos }: { textos: { chave: string; texto: string; em: string }[] }) {
  return (
    <View style={estilos.avisos} accessible accessibilityRole="text">
      {textos.map((t, i) => (
        <Text key={t.chave} style={[estilos.aviso, i > 0 && { marginTop: 6 }]}>
          {t.texto} <Text style={estilos.horaDoAviso}>· {horaDe(t.em)}</Text>
        </Text>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'flex-end' },
  doRosto: { width: ROSTO_DA_BOLHA, marginRight: ENTRE },
  nome: {
    marginBottom: 4,
    marginLeft: 13,
    fontFamily: fonte.textoForte,
    fontSize: 13,
    lineHeight: 18,
    color: cor.texto2,
  },
  bolha: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 18 },
  minha: { backgroundColor: tom.minha, borderBottomRightRadius: 6 },
  dela: { backgroundColor: cor.camada2, borderBottomLeftRadius: 6 },
  imagem: { borderRadius: 18, overflow: 'hidden', backgroundColor: cor.camada2 },
  cantoMeu: { borderBottomRightRadius: 6 },
  cantoDela: { borderBottomLeftRadius: 6 },
  apagada: { fontFamily: fonte.texto, fontSize: 15, lineHeight: 21, color: cor.texto2 },
  hora: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  horaMinha: { alignSelf: 'flex-end', marginRight: 4 },
  horaDela: { marginLeft: ROSTO_DA_BOLHA + ENTRE + 4 },
  textoDaHora: { fontFamily: fonte.textoMedio, fontSize: 12, lineHeight: 16, color: cor.texto3 },
  falha: { alignItems: 'flex-end', alignSelf: 'flex-end', maxWidth: 420 },
  motivo: {
    marginTop: 2,
    marginRight: 4,
    textAlign: 'right',
    fontFamily: fonte.textoMedio,
    fontSize: 13,
    lineHeight: 18,
    color: cor.erro,
  },
  acao: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  nomeDaAcao: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 19 },
  avisos: { alignSelf: 'center', alignItems: 'center', maxWidth: 420, marginTop: 16, paddingHorizontal: 16 },
  aviso: { textAlign: 'center', fontFamily: fonte.textoMedio, fontSize: 13, lineHeight: 18, color: cor.texto2 },
  horaDoAviso: { color: cor.texto3 },
});
