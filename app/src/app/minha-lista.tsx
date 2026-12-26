import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCatalogo } from '@/api/consultas';
import { maisNovos, type Titulo } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';
import { Botao, BotaoDeIcone, Chip, Texto, tocar, Toque, Vazio } from '@/ui/base';
import { Cabecalho } from '@/ui/cabecalho';
import { Folha } from '@/ui/folha';
import { Icone } from '@/ui/icones';
import { LinhaDeTitulo } from '@/ui/linha-de-titulo';
import { useOQueFlutua } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM } from '@/ui/tema';

type Ordem = 'inclusao' | 'nome' | 'vistos' | 'novos';

const ORDENS: { id: Ordem; nome: string; comparar?: (a: Titulo, b: Titulo) => number }[] = [
  { id: 'inclusao', nome: 'Data de inclusão na lista' },
  { id: 'nome', nome: 'A - Z', comparar: (a, b) => a.nome.localeCompare(b.nome, 'pt-BR') },
  { id: 'vistos', nome: 'Mais vistos', comparar: (a, b) => b.popularidade - a.popularidade },
  { id: 'novos', nome: 'Data de estreia', comparar: maisNovos },
];

/**
 * A Minha lista: o que a pessoa guardou para ver depois (a mesma do site), em linhas, com os filtros, a ordem e o
 * lápis para tirar conteúdos, como nos apps de vídeo.
 */
export default function MinhaLista() {
  const fim = useSafeAreaInsets().bottom + esp.xl + useOQueFlutua();
  const { titulosDe, catalogo } = useCatalogo();
  const lista = useEstado((e) => e.dados.lista);
  const progresso = useEstado((e) => e.dados.progresso);
  const alternarLista = useEstado((e) => e.alternarLista);
  const [filtro, setFiltro] = useState<string | null>(null);
  const [ordem, setOrdem] = useState<Ordem>('inclusao');
  const [ordenando, setOrdenando] = useState(false);
  const [editando, setEditando] = useState(false);
  const guardados = titulosDe(lista);

  const filtros = useMemo(() => {
    const situacoes = [
      { id: 'nao', nome: 'Não iniciados', passa: (t: Titulo) => !progresso[t.id] },
      { id: 'sim', nome: 'Iniciados', passa: (t: Titulo) => !!progresso[t.id] && !progresso[t.id].concluido },
      { id: 'fim', nome: 'Concluídos', passa: (t: Titulo) => !!progresso[t.id]?.concluido },
    ];
    const categorias = (catalogo?.categorias ?? []).map((c) => ({
      id: `c:${c.id}`,
      nome: c.plural,
      passa: (t: Titulo) => t.categoria === c.id,
    }));
    return [...situacoes, ...categorias];
  }, [catalogo, progresso]);
  // Só os filtros que mudam alguma coisa: com algum conteúdo dentro e algum fora.
  const uteis = filtros.filter((f) => f.id === filtro || (guardados.some(f.passa) && !guardados.every(f.passa)));
  const ativo = filtros.find((f) => f.id === filtro);
  const daOrdem = ORDENS.find((o) => o.id === ordem)!;
  const filtrados = ativo ? guardados.filter(ativo.passa) : guardados;
  const itens = daOrdem.comparar ? [...filtrados].sort(daOrdem.comparar) : filtrados;

  return (
    <View style={estilos.tela}>
      <Cabecalho
        titulo="Minha lista"
        acao={
          guardados.length ? (
            <BotaoDeIcone
              icone={editando ? 'check' : 'editar'}
              rotulo={editando ? 'Terminar de editar' : 'Editar a lista'}
              aoTocar={() => setEditando(!editando)}
            />
          ) : undefined
        }
      />
      {guardados.length ? (
        <ScrollView contentContainerStyle={{ paddingBottom: fim, gap: esp.sm }}>
          {uteis.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={estilos.filtros}
              accessibilityRole="tablist"
            >
              {uteis.map((f) => (
                <Chip
                  key={f.id}
                  rotulo={f.nome}
                  ativo={f.id === filtro}
                  icone={f.id === filtro ? 'fechar' : undefined}
                  aoTocar={() => setFiltro(f.id === filtro ? null : f.id)}
                />
              ))}
            </ScrollView>
          ) : null}
          <Toque
            accessibilityRole="button"
            accessibilityLabel={`Ordenar por ${daOrdem.nome}. Trocar`}
            onPress={() => setOrdenando(true)}
            style={estilos.ordem}
          >
            <Texto>Ordenar por</Texto>
            <Text style={estilos.nomeDaOrdem}>{daOrdem.nome}</Text>
            <Icone nome="baixo" tamanho={14} negrito />
          </Toque>
          <View style={estilos.linhas}>
            {itens.map((t) => (
              <LinhaDeTitulo
                key={t.id}
                titulo={t}
                acao={
                  editando ? (
                    <BotaoDeIcone
                      icone="fechar"
                      rotulo={`Tirar ${t.nome} da lista`}
                      aoTocar={() => {
                        tocar();
                        alternarLista(t.id);
                      }}
                    />
                  ) : undefined
                }
              />
            ))}
            {itens.length ? null : <Texto>Nada da sua lista neste filtro.</Texto>}
          </View>
        </ScrollView>
      ) : (
        <Vazio
          icone="mais"
          titulo="A sua lista está vazia"
          texto="Toque em “Minha lista” num conteúdo para guardar e ver depois, aqui ou no site."
          acao={<Botao rotulo="Ver o que tem no app" tipo="secundario" aoTocar={() => router.dismissTo('/')} />}
        />
      )}
      <Folha
        aberta={ordenando}
        titulo="Ordenar por"
        aoFechar={() => setOrdenando(false)}
        itens={ORDENS.map((o) => ({
          chave: o.id,
          rotulo: o.nome,
          icone: o.id === ordem ? 'check' : undefined,
          aoTocar: () => setOrdem(o.id),
        }))}
      />
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  filtros: { gap: esp.xs, paddingHorizontal: MARGEM },
  ordem: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: MARGEM },
  nomeDaOrdem: { fontFamily: fonte.textoNegrito, fontSize: 15, color: cor.texto },
  linhas: { paddingHorizontal: MARGEM, gap: esp.sm },
});
