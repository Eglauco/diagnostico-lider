import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { duracao, type Titulo } from '@/dominio/catalogo';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';

import { Toque } from './base';
import { Icone } from './icones';
import { useMedidas } from './medidas';
import { cor, esp, fonte } from './tema';

/**
 * Um conteúdo em linha (a capa larga, o nome e o play), como as sugestões da busca e a Minha lista dos apps de vídeo.
 * Tocar na linha abre a página do conteúdo; o play começa a assistir. Com `acao`, ela fica no lugar do play.
 */
export function LinhaDeTitulo({ titulo: t, detalhe, acao }: { titulo: Titulo; detalhe?: string; acao?: ReactNode }) {
  const { tablet } = useMedidas();
  const largura = tablet ? 200 : 144;
  const capa = fonteDaImagem(t.foto, largura, 16 / 9);
  return (
    <View style={estilos.linha}>
      <Toque
        accessibilityRole="button"
        accessibilityLabel={`${t.nome}, ${detalhe ?? duracao(t)}`}
        accessibilityHint="Abre a página do conteúdo"
        onPress={() => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } })}
        style={estilos.toque}
      >
        <View style={[estilos.capa, { width: largura }]}>
          {capa ? (
            <Image
              source={capa}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              contentPosition={focoDa(t.foto)}
              recyclingKey={t.id}
              accessible={false}
            />
          ) : null}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[estilos.nome, tablet && { fontSize: 17, lineHeight: 22 }]} numberOfLines={2}>
            {t.nome}
          </Text>
          <Text style={estilos.detalhe} numberOfLines={1}>
            {detalhe ?? duracao(t)}
          </Text>
        </View>
      </Toque>
      {acao ??
        (t.selo !== 'Em breve' ? (
          <Toque
            accessibilityRole="button"
            accessibilityLabel={`Assistir ${t.nome}`}
            onPress={() => router.push({ pathname: '/assistir/[id]', params: { id: t.id } })}
            style={estilos.play}
          >
            <View style={estilos.circulo}>
              <Icone nome="play" tamanho={16} cheio />
            </View>
          </Toque>
        ) : null)}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center' },
  toque: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  capa: { aspectRatio: 16 / 9, borderRadius: 4, overflow: 'hidden', backgroundColor: cor.camada2 },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 19, color: cor.texto },
  detalhe: { fontFamily: fonte.texto, fontSize: 13, color: cor.texto3 },
  play: { width: 48, height: 56, alignItems: 'center', justifyContent: 'center' },
  circulo: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: cor.texto,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 2,
  },
});
