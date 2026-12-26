import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import type { Titulo } from '@/dominio/catalogo';
import { fracaoDe, useEstado } from '@/dominio/estado';
import type { Fileira } from '@/dominio/fileiras';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';
import { rotaDaPaginaDoMentor } from '@/dominio/mentores';

import { Texto, Toque } from './base';
import { Cartaz, CartazNumerado, CartazParaContinuar, FOLGA_DO_TOP } from './cartaz';
import { Icone } from './icones';
import { useMedidas, VAO } from './medidas';
import { MenuDoConteudo } from './menu-do-conteudo';
import { cor, esp, fonte, MARGEM } from './tema';

/** O nome de uma fileira: maior no tablet. */
export function NomeDaFileira({ nome, frase }: { nome: string; frase?: string }) {
  const { tablet } = useMedidas();
  return (
    <View style={{ flex: 1 }}>
      <Texto variante="fileira" style={tablet && estilos.nomeNoTablet} accessibilityRole="header" numberOfLines={2}>
        {nome}
      </Texto>
      {frase ? (
        <Texto variante="legenda" numberOfLines={2}>
          {frase}
        </Texto>
      ) : null}
    </View>
  );
}

/**
 * Uma fileira do Início: o nome (e a frase do painel, quando há) e os cartazes rolando soltos para o lado, com um
 * pedaço do próximo na ponta. No Top 10, o número grande ao lado de cada cartaz; no Continuar, tocar já toca.
 */
export function FileiraDeCartazes({
  fileira,
  top10,
  verTudo,
}: {
  fileira: Fileira;
  top10: Set<string>;
  /** A página com a fileira inteira ("Ver tudo", à direita do nome). */
  verTudo?: Href;
}) {
  const progresso = useEstado((e) => e.dados.progresso);
  const { cartaz } = useMedidas();
  const [menu, setMenu] = useState<Titulo | null>(null);
  if (fileira.colecao) return <FaixaDaColecao fileira={fileira} top10={top10} />;
  const folga = fileira.variante === 'top10' ? cartaz * FOLGA_DO_TOP : VAO;
  return (
    <View style={estilos.fileira} accessibilityRole="list" accessibilityLabel={fileira.nome}>
      <View style={estilos.cabeca}>
        {fileira.mentor ? (
          <Toque
            accessibilityRole="link"
            accessibilityLabel={fileira.nome}
            accessibilityHint="Abre a página do mentor"
            onPress={() => router.push(rotaDaPaginaDoMentor(fileira.mentor!.id))}
            style={estilos.doMentor}
          >
            <FotoDoMentor foto={fileira.mentor.foto} />
            <NomeDaFileira nome={fileira.nome} frase={fileira.frase} />
            <Icone nome="direita" tamanho={18} cor={cor.texto2} />
          </Toque>
        ) : (
          <NomeDaFileira nome={fileira.nome} frase={fileira.frase} />
        )}
        {verTudo ? (
          <Toque
            accessibilityRole="link"
            accessibilityLabel={`Ver tudo: ${fileira.nome}`}
            hitSlop={10}
            onPress={() => router.push(verTudo)}
            style={estilos.verTudo}
          >
            <Texto variante="corpoForte">Ver tudo</Texto>
            <Icone nome="direita" tamanho={18} />
          </Toque>
        ) : null}
      </View>
      <FlatList
        horizontal
        data={fileira.itens}
        keyExtractor={(t) => t.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={estilos.lista}
        ItemSeparatorComponent={() => <View style={{ width: folga }} />}
        initialNumToRender={7}
        extraData={cartaz}
        renderItem={({ item, index }) =>
          fileira.variante === 'top10' ? (
            <CartazNumerado titulo={item} posicao={index + 1} />
          ) : fileira.variante === 'continuar' ? (
            <CartazParaContinuar
              titulo={item}
              fracao={fracaoDe(progresso[item.id]) ?? 0}
              noTop10={top10.has(item.id)}
              aoMenu={() => setMenu(item)}
            />
          ) : (
            <Cartaz titulo={item} noTop10={top10.has(item.id)} />
          )
        }
      />
      {fileira.variante === 'continuar' ? (
        <MenuDoConteudo titulo={menu} noContinuar aoFechar={() => setMenu(null)} />
      ) : null}
    </View>
  );
}

function FotoDoMentor({ foto }: { foto: string | null }) {
  const fonteDaFoto = fonteDaImagem(foto, 40, 1);
  return (
    <View style={estilos.fotoDoMentor}>
      {fonteDaFoto ? (
        <Image source={fonteDaFoto} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={focoDa(foto)} />
      ) : null}
    </View>
  );
}

/**
 * A coleção em destaque: a faixa com o fundo do painel (sem ele, o abeto com a luz), o nome desenhado em duas linhas
 * e os cartazes por cima.
 */
function FaixaDaColecao({ fileira, top10 }: { fileira: Fileira; top10: Set<string> }) {
  const { largura } = useMedidas();
  const c = fileira.colecao!;
  const fundo = fonteDaImagem(c.fundo, largura);
  return (
    <View style={estilos.colecao} accessibilityRole="list" accessibilityLabel={`Coleção ${c.nome}`}>
      {fundo ? (
        <Image
          source={fundo}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={focoDa(c.fundo)}
          accessible={false}
        />
      ) : null}
      <LinearGradient colors={['rgba(15,43,38,0.35)', 'rgba(5,14,11,0.95)']} style={StyleSheet.absoluteFill} />
      <View style={estilos.colecaoTexto}>
        <Texto variante="mini" style={{ color: cor.destaque, textTransform: 'uppercase' }}>
          Coleção
        </Texto>
        <Texto style={estilos.nomeDeCima} accessibilityRole="header">
          {c.nomeDeCima}
        </Texto>
        <Texto style={estilos.nomeDeBaixo}>{c.nomeDeBaixo}</Texto>
        {c.descricao ? (
          <Texto variante="corpo" numberOfLines={3} style={{ color: cor.texto }}>
            {c.descricao}
          </Texto>
        ) : null}
      </View>
      <FlatList
        horizontal
        data={fileira.itens}
        keyExtractor={(t) => t.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={estilos.lista}
        ItemSeparatorComponent={() => <View style={{ width: VAO }} />}
        renderItem={({ item }) => <Cartaz titulo={item} noTop10={top10.has(item.id)} />}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  fileira: { gap: esp.xs },
  cabeca: { flexDirection: 'row', alignItems: 'center', gap: esp.sm, paddingHorizontal: MARGEM },
  doMentor: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: esp.sm, minHeight: 48 },
  nomeNoTablet: { fontSize: 24, lineHeight: 32 },
  verTudo: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32 },
  lista: { paddingHorizontal: MARGEM },
  fotoDoMentor: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: cor.camada2 },
  colecao: { paddingVertical: esp.lg, gap: esp.md, backgroundColor: cor.abeto, overflow: 'hidden', borderRadius: 0 },
  colecaoTexto: { paddingHorizontal: MARGEM, gap: 2, maxWidth: 640 },
  nomeDeCima: { fontFamily: fonte.titulo, fontSize: 20, lineHeight: 24, color: cor.texto, opacity: 0.85 },
  nomeDeBaixo: {
    fontFamily: fonte.display,
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -1,
    color: cor.texto,
    marginBottom: esp.xs,
  },
});
