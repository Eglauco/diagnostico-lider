import { useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useCatalogo } from '@/api/consultas';
import { disponivel, temasDe, type Titulo } from '@/dominio/catalogo';
import type { Fileira } from '@/dominio/fileiras';
import { Falha, Texto, Toque } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Destaque } from '@/ui/destaque';
import { EscolherCategoria, medirAncora, type Ancora } from '@/ui/escolher-categoria';
import { FileiraDeCartazes, NomeDaFileira } from '@/ui/fileira';
import { Grade } from '@/ui/grade';
import { Icone } from '@/ui/icones';
import { useEspacoDaBarra } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM } from '@/ui/tema';

/** A partir de quantos conteúdos a categoria ganha destaque e fileiras por tema (com menos, tudo cabe na grade). */
const PARA_TER_FILEIRAS = 8;
/** Quantos conteúdos um tema precisa ter na categoria para virar fileira. */
const NO_TEMA = 3;

/** As fileiras da categoria: os mais vistos e um tema por vez, do que tem mais conteúdos para o que tem menos. */
function fileirasDe(prontos: Titulo[]): Fileira[] {
  if (prontos.length < PARA_TER_FILEIRAS) return [];
  const temas = temasDe(prontos)
    .map((tema) => ({ tema, itens: prontos.filter((t) => t.temas.includes(tema)) }))
    .filter(({ itens }) => itens.length >= NO_TEMA)
    .sort((a, b) => b.itens.length - a.itens.length);
  if (!temas.length) return [];
  return [
    { chave: 'vistos', nome: 'Mais vistos', itens: prontos, variante: 'padrao' },
    ...temas.map(({ tema, itens }): Fileira => ({ chave: tema, nome: tema, itens, variante: 'padrao' })),
  ];
}

/**
 * Uma categoria (Trilhas, Palestras…), como a página de Séries dos apps de vídeo: a troca de categoria no topo, o
 * destaque e as fileiras por tema; com poucos conteúdos, a grade. No fim, os que vão estrear.
 */
export default function PaginaDaCategoria() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const espacoDaBarra = useEspacoDaBarra();
  const { catalogo, titulos, top10, isPending } = useCatalogo();
  const [ancora, setAncora] = useState<Ancora | null>(null);
  const refTela = useRef<ComponentRef<typeof View>>(null);
  const refCategorias = useRef<ComponentRef<typeof View>>(null);
  const categoria = catalogo?.categorias?.find((c) => c.id === id);
  const { prontos, emBreve, fileiras } = useMemo(() => {
    const daCategoria = titulos.filter((t) => t.categoria === id);
    const publicados = daCategoria.filter(disponivel).sort((a, b) => b.popularidade - a.popularidade);
    return {
      prontos: publicados,
      emBreve: daCategoria.filter((t) => !disponivel(t)),
      fileiras: fileirasDe(publicados),
    };
  }, [titulos, id]);

  return (
    <View ref={refTela} style={estilos.tela}>
      <Cabecalho titulo={categoria?.plural ?? 'Categoria'} />
      {!categoria && !isPending ? (
        <Falha mensagem="Esta categoria não está mais no app." />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: espacoDaBarra, gap: 20 }}
          showsVerticalScrollIndicator={false}
        >
          <View style={estilos.topo}>
            <View ref={refCategorias} collapsable={false} style={{ alignSelf: 'flex-start' }}>
              <Toque
                accessibilityRole="button"
                accessibilityLabel="Todas as categorias"
                hitSlop={6}
                onPress={() => medirAncora(refCategorias, refTela, setAncora)}
                style={estilos.trocar}
              >
                <Text style={estilos.textoDeTrocar}>Todas as categorias</Text>
                <Icone nome="baixo" tamanho={15} negrito />
              </Toque>
            </View>
            {categoria?.descricao && !fileiras.length ? <Texto>{categoria.descricao}</Texto> : null}
          </View>
          {fileiras.length ? (
            <>
              <Destaque titulo={prontos[0]} frase="" />
              {fileiras.map((f) => (
                <FileiraDeCartazes key={f.chave} fileira={f} top10={top10} />
              ))}
            </>
          ) : (
            <Grade titulos={prontos} top10={top10} />
          )}
          {emBreve.length && fileiras.length ? (
            <FileiraDeCartazes
              fileira={{ chave: 'em-breve', nome: 'Em breve', itens: emBreve, variante: 'padrao' }}
              top10={top10}
            />
          ) : emBreve.length ? (
            <View style={{ gap: esp.xs }}>
              <View style={{ flexDirection: 'row', paddingHorizontal: MARGEM }}>
                <NomeDaFileira nome="Em breve" />
              </View>
              <Grade titulos={emBreve} />
            </View>
          ) : null}
        </ScrollView>
      )}
      <EscolherCategoria
        ancora={ancora}
        categorias={catalogo?.categorias ?? []}
        atual={id}
        aoFechar={() => setAncora(null)}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  topo: { paddingHorizontal: MARGEM, gap: esp.sm },
  trocar: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(237, 242, 239, 0.2)',
    backgroundColor: 'rgba(237, 242, 239, 0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  textoDeTrocar: { fontFamily: fonte.textoForte, fontSize: 15, color: cor.texto },
});
