import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCatalogo } from '@/api/consultas';
import {
  buscar,
  buscarAulas,
  buscarMateriais,
  buscarMentores,
  emAlta,
  formatoDo,
  fotoDaAula,
  iniciais,
  rotuloDaAula,
  tamanhoDoArquivo,
  temasDe,
} from '@/dominio/catalogo';
import { fonteDaImagem } from '@/dominio/imagens';
import { rotaDaPaginaDoMentor } from '@/dominio/mentores';
import { atenderFocoDaBusca, useToqueNaAbaAtual } from '@/ui/abas';
import { Avatar } from '@/ui/avatar';
import { BotaoDeIcone, Chip, Falha, Texto, Toque } from '@/ui/base';
import { NomeDaFileira } from '@/ui/fileira';
import { Grade } from '@/ui/grade';
import { Icone } from '@/ui/icones';
import { LinhaDeTitulo } from '@/ui/linha-de-titulo';
import { useEspacoDaBarra } from '@/ui/medidas';
import { cor, esp, fonte, MARGEM, raio } from '@/ui/tema';

/**
 * A busca, como nos apps de vídeo: a aba abre com o teclado de pé e o campo no alto; sem nada digitado, os temas numa
 * linha e as sugestões (os mais vistos); digitando, os mentores, os conteúdos em grade, as aulas e os materiais de apoio que têm as
 * palavras (as mesmas regras do site).
 */
export default function Buscar() {
  const margens = useSafeAreaInsets();
  const espacoDaBarra = useEspacoDaBarra();
  const { catalogo, titulos, disponiveis, top10, isError, error, refetch } = useCatalogo();
  const [termo, setTermo] = useState('');
  const [focado, setFocado] = useState(false);
  const adiado = useDeferredValue(termo.trim());
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null);
  const campo = useRef<ComponentRef<typeof TextInput>>(null);

  // Aberta pela barra, a busca já começa a digitar; de volta de um conteúdo, fica como estava.
  useFocusEffect(
    useCallback(() => {
      if (!atenderFocoDaBusca()) return;
      const relogio = setTimeout(() => campo.current?.focus(), 150);
      return () => clearTimeout(relogio);
    }, []),
  );
  useToqueNaAbaAtual('buscar', () => {
    rolagem.current?.scrollTo({ y: 0, animated: true });
    campo.current?.focus();
  });
  // O voltar do Android fecha o teclado, mas deixa o campo com o foco: a busca volta ao normal junto com ele.
  useEffect(() => {
    const assinatura = Keyboard.addListener('keyboardDidHide', () => campo.current?.blur());
    return () => assinatura.remove();
  }, []);

  const achados = useMemo(
    () =>
      adiado
        ? {
            mentores: buscarMentores(adiado, catalogo?.mentores ?? []).slice(0, 6),
            titulos: buscar(adiado, titulos),
            aulas: buscarAulas(adiado, titulos).slice(0, 12),
            materiais: buscarMateriais(adiado, titulos).slice(0, 12),
          }
        : null,
    [adiado, titulos, catalogo],
  );
  const sugeridos = useMemo(() => emAlta(disponiveis, 12), [disponiveis]);
  const temas = useMemo(() => temasDe(disponiveis), [disponiveis]);
  const digitando = focado || !!termo;

  return (
    <View style={[estilos.tela, { paddingTop: margens.top }]}>
      {digitando ? null : (
        <Text style={estilos.tituloDaTela} accessibilityRole="header">
          Buscar
        </Text>
      )}
      <View style={[estilos.campo, digitando && estilos.campoNoAlto]}>
        {digitando ? (
          <BotaoDeIcone
            icone="voltar"
            rotulo="Sair da busca"
            aoTocar={() => {
              setTermo('');
              campo.current?.blur();
            }}
          />
        ) : (
          <View style={estilos.lupa}>
            <Icone nome="buscar" tamanho={22} cor={cor.texto2} />
          </View>
        )}
        <TextInput
          ref={campo}
          value={termo}
          onChangeText={setTermo}
          onFocus={() => setFocado(true)}
          onBlur={() => setFocado(false)}
          placeholder="Busque um tema, mentor ou aula"
          placeholderTextColor={cor.texto3}
          selectionColor={cor.destaque}
          style={estilos.entrada}
          accessibilityLabel="Buscar no app"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="never"
          enterKeyHint="search"
        />
        {termo ? (
          <BotaoDeIcone icone="fechar" rotulo="Limpar a busca" tamanho={20} aoTocar={() => setTermo('')} />
        ) : null}
      </View>

      <ScrollView
        ref={rolagem}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: espacoDaBarra, paddingTop: esp.sm, gap: esp.lg }}
      >
        {isError ? <Falha mensagem={error.message} aoTentar={() => void refetch()} /> : null}

        {!achados ? (
          <>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={estilos.chips}
              accessibilityLabel="Temas"
            >
              {temas.map((tema) => (
                <Chip key={tema} rotulo={tema} aoTocar={() => setTermo(tema)} />
              ))}
            </ScrollView>
            <View style={estilos.secao}>
              <View style={{ flexDirection: 'row' }}>
                <NomeDaFileira nome="Mais vistos agora" />
              </View>
              <View style={{ gap: esp.xs }}>
                {sugeridos.map((t) => (
                  <LinhaDeTitulo key={t.id} titulo={t} />
                ))}
              </View>
            </View>
          </>
        ) : achados.mentores.length + achados.titulos.length + achados.aulas.length + achados.materiais.length === 0 ? (
          <View style={[estilos.secao, { paddingTop: esp.xl, alignItems: 'center', gap: esp.sm }]}>
            <Texto variante="subtitulo" style={{ textAlign: 'center' }}>
              Nada com “{adiado}”
            </Texto>
            <Texto style={{ textAlign: 'center' }}>Tente outro tema, o nome de um mentor ou de uma aula.</Texto>
          </View>
        ) : (
          <>
            {achados.mentores.length ? (
              <View style={estilos.secao}>
                <Texto variante="fileira" accessibilityRole="header">
                  {achados.mentores.length === 1 ? 'Mentor' : 'Mentores'}
                </Texto>
                {achados.mentores.map((m) => (
                  <Toque
                    key={m.id}
                    accessibilityRole="link"
                    accessibilityHint="Abre a página do mentor"
                    onPress={() => router.push(rotaDaPaginaDoMentor(m.id))}
                    style={estilos.aula}
                  >
                    <Avatar foto={m.foto} inicial={iniciais(m.nome)} tamanho={56} fundo={cor.abeto} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={estilos.nome} numberOfLines={1}>
                        {m.nome}
                      </Text>
                      {m.especialidade ? (
                        <Texto variante="legenda" numberOfLines={2}>
                          {m.especialidade}
                        </Texto>
                      ) : null}
                    </View>
                    <Icone nome="direita" tamanho={18} cor={cor.texto3} />
                  </Toque>
                ))}
              </View>
            ) : null}
            {achados.titulos.length ? (
              <View style={{ gap: esp.xs }}>
                <View style={{ flexDirection: 'row', paddingHorizontal: MARGEM }}>
                  <NomeDaFileira nome="Conteúdos" />
                </View>
                <Grade titulos={achados.titulos} top10={top10} />
              </View>
            ) : null}
            {achados.aulas.length ? (
              <View style={estilos.secao}>
                <Texto variante="fileira" accessibilityRole="header">
                  Aulas
                </Texto>
                {achados.aulas.map(({ titulo: t, aula }) => {
                  const miniatura = fonteDaImagem(fotoDaAula(t, aula), 112, 16 / 9);
                  return (
                    <Toque
                      key={`${t.id}:${aula.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Aula ${aula.nome}, de ${t.nome}`}
                      accessibilityHint="Assiste a esta aula"
                      onPress={() => router.push({ pathname: '/assistir/[id]', params: { id: t.id, aula: aula.id } })}
                      style={estilos.aula}
                    >
                      <View style={estilos.miniatura}>
                        {miniatura ? (
                          <Image
                            source={miniatura}
                            style={StyleSheet.absoluteFill}
                            contentFit="cover"
                            accessible={false}
                          />
                        ) : null}
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={estilos.nome} numberOfLines={2}>
                          {aula.nome}
                        </Text>
                        <Texto variante="legenda" numberOfLines={1}>
                          {rotuloDaAula(t, aula)} · {t.nome}
                        </Texto>
                      </View>
                      <Icone nome="play" tamanho={18} cheio cor={cor.texto2} />
                    </Toque>
                  );
                })}
              </View>
            ) : null}
            {achados.materiais.length ? (
              <View style={estilos.secao}>
                <Texto variante="fileira" accessibilityRole="header">
                  Materiais de apoio
                </Texto>
                {achados.materiais.map(({ titulo: t, aula, material }) => (
                  <Toque
                    key={material.url}
                    accessibilityRole="link"
                    accessibilityLabel={`${material.nome}, ${formatoDo(material)}, da aula ${aula.nome}`}
                    onPress={() => void WebBrowser.openBrowserAsync(material.url)}
                    style={estilos.material}
                  >
                    <Icone nome="material" tamanho={22} cor={cor.texto2} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={estilos.nome} numberOfLines={1}>
                        {material.nome}
                      </Text>
                      <Texto variante="legenda" numberOfLines={1}>
                        {formatoDo(material)} · {tamanhoDoArquivo(material.bytes)} · {t.nome}
                      </Texto>
                    </View>
                  </Toque>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.fundo },
  tituloDaTela: {
    fontFamily: fonte.titulo,
    fontSize: 24,
    lineHeight: 30,
    color: cor.texto,
    paddingHorizontal: MARGEM,
    paddingTop: 13,
    paddingBottom: 5,
  },
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: MARGEM,
    marginTop: esp.xs,
    minHeight: 48,
    borderRadius: raio.botao,
    backgroundColor: cor.camada2,
  },
  // Digitando, o campo vai para o alto e ocupa a largura toda.
  campoNoAlto: { marginHorizontal: 0, marginTop: esp.xs, borderRadius: 0 },
  lupa: { width: 48, alignItems: 'center' },
  // No navegador, o campo no alto e o cursor já mostram o foco (sem o contorno do navegador por cima).
  entrada: {
    flex: 1,
    minHeight: 48,
    fontFamily: fonte.texto,
    fontSize: 16,
    color: cor.texto,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  secao: { paddingHorizontal: MARGEM, gap: esp.sm },
  chips: { gap: esp.xs, paddingHorizontal: MARGEM },
  aula: { flexDirection: 'row', alignItems: 'center', gap: esp.sm, minHeight: 64 },
  miniatura: { width: 112, aspectRatio: 16 / 9, borderRadius: 4, overflow: 'hidden', backgroundColor: cor.camada2 },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 19, color: cor.texto },
  material: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 56,
    paddingHorizontal: esp.md,
    borderRadius: raio.campo,
    backgroundColor: cor.camada,
  },
});
