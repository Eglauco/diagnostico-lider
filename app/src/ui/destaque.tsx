import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useSinal } from '@/api/planos';
import { imagemDe, nomeEmPartes, type Titulo } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';

import { Botao, Texto, tocar, Toque } from './base';
import { useMedidas, type Medidas } from './medidas';
import { useBotaoDeAssistir } from './planos/assistir';
import { SeloDoPlano } from './planos/selo-do-plano';
import { cor, esp, raio } from './tema';

/** Até onde o texto cresce com a letra do aparelho: o cartão tem o tamanho da capa, e a pessoa da foto precisa aparecer. */
const LETRA_DO_DESTAQUE = 1.3;

/**
 * No celular, a parte de cima da foto que o texto nunca cobre: é onde o designer põe o rosto (a área segura do "Destaque no celular", em
 * `imagens-do-conteudo.ts` do painel). Um nome comprido, ou a letra grande do aparelho, faz o cartão crescer para baixo, e não o texto subir.
 */
const LIVRE_NO_ALTO = 0.46;

/** O tamanho da foto do destaque: em pé no celular e larga no tablet (deitado, dois terços da altura da tela). */
export function tamanhoDoDestaque({ largura, altura, tablet }: Medidas) {
  if (!tablet) {
    const l = Math.min(largura - 32, 520);
    return { largura: l, altura: l / (4 / 5) };
  }
  const l = largura - 40;
  return { largura: l, altura: Math.round(Math.min(l / 1.83, altura * 0.67)) };
}

/**
 * O destaque do topo do Início, como o cartão de abertura dos apps de vídeo: a foto, o nome, os temas e os dois botões
 * (Assistir e Minha lista). No celular, em pé e com tudo no centro; no tablet, largo, com o texto à esquerda e os
 * botões um embaixo do outro (lado a lado com o tablet deitado). Cada um tem a sua foto. Toque nela abre a página do
 * conteúdo.
 */
export function Destaque({ titulo: t, frase }: { titulo: Titulo; frase: string }) {
  const medidas = useMedidas();
  const { tablet, deitado } = medidas;
  const { largura, altura } = tamanhoDoDestaque(medidas);
  const proporcao = largura / altura;
  const foto = imagemDe(t, tablet ? 'destaqueLargo' : 'destaqueEmPe');
  const capa = fonteDaImagem(foto, largura, proporcao);
  const naLista = useEstado((e) => e.dados.lista.includes(t.id));
  const alternarLista = useEstado((e) => e.alternarLista);
  const abrir = () => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } });
  const [nome, complemento] = nomeEmPartes(t.nome);
  const sinal = useSinal(t);
  const assistir = useBotaoDeAssistir(t);
  const larguraDoBotao = deitado ? 233 : 291;
  // Com o tablet em pé, a pessoa da foto começa no meio da capa: o nome quebra em duas linhas antes de chegar nela.
  const larguraDoNome = Math.max(330, Math.round(largura * 0.54));
  const doBotao = t.bloqueado ? estilos.botaoJusto : estilos.botao;

  return (
    <View
      style={[
        estilos.cartao,
        tablet ? [estilos.cartaoLargo, { height: altura }] : { minHeight: altura },
        { width: largura },
      ]}
    >
      <Toque
        accessibilityRole="button"
        accessibilityLabel={`${[t.nome, sinal?.falado].filter(Boolean).join(', ')}. Abrir a página do conteúdo`}
        onPress={abrir}
        style={StyleSheet.absoluteFill}
      >
        {capa ? (
          <Image
            source={capa}
            style={tablet ? StyleSheet.absoluteFill : [estilos.fotoEmPe, { height: altura }]}
            contentFit="cover"
            contentPosition={focoDa(foto)}
            transition={250}
            priority="high"
            accessible={false}
          />
        ) : null}
        {tablet ? (
          <LinearGradient
            colors={['rgba(5,14,11,0.78)', 'rgba(5,14,11,0.35)', 'rgba(5,14,11,0)']}
            locations={[0, 0.45, 0.75]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
        {tablet ? (
          <LinearGradient
            colors={['rgba(5,14,11,0)', 'rgba(5,14,11,0.3)', 'rgba(5,14,11,0.8)']}
            locations={[0.35, 0.62, 1]}
            style={StyleSheet.absoluteFill}
          />
        ) : (
          // Se o cartão cresceu, a foto acaba antes dele: ela some no fundo, sem mostrar a borda.
          <LinearGradient
            colors={['rgba(5,14,11,0)', 'rgb(5,14,11)']}
            style={[estilos.fimDaFoto, { top: altura - FIM_DA_FOTO }]}
          />
        )}
      </Toque>
      {tablet ? null : <View style={{ height: Math.round(altura * LIVRE_NO_ALTO) }} pointerEvents="none" />}
      <View style={[estilos.rodape, tablet && estilos.rodapeLargo]} pointerEvents="box-none">
        {tablet ? null : (
          <>
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(5,14,11,0)', 'rgba(5,14,11,0.26)', 'rgba(5,14,11,0.74)']}
              locations={[0, 0.45, 1]}
              style={estilos.sombraAntes}
            />
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(5,14,11,0.74)', 'rgba(5,14,11,0.96)']}
              style={StyleSheet.absoluteFill}
            />
          </>
        )}
        <View style={[estilos.textos, tablet && estilos.textosLargos]} pointerEvents="none">
          {frase ? (
            <Texto
              variante="mini"
              style={[estilos.frase, tablet && estilos.aEsquerda]}
              numberOfLines={2}
              maxFontSizeMultiplier={LETRA_DO_DESTAQUE}
            >
              {frase}
            </Texto>
          ) : null}
          <Texto
            variante="display"
            style={[
              estilos.nome,
              tablet && estilos.aEsquerda,
              tablet && (deitado ? estilos.nomeDeitado : [estilos.nomeEmPe, { maxWidth: larguraDoNome }]),
            ]}
            numberOfLines={3}
            maxFontSizeMultiplier={LETRA_DO_DESTAQUE}
          >
            {nome}
          </Texto>
          {complemento ? (
            <Texto
              variante="corpoForte"
              style={[estilos.complemento, tablet && estilos.aEsquerda]}
              numberOfLines={2}
              maxFontSizeMultiplier={LETRA_DO_DESTAQUE}
            >
              {complemento}
            </Texto>
          ) : null}
          <View style={estilos.linhaDosTemas}>
            <SeloDoPlano titulo={t} grande={tablet} comPalavra />
            <Texto
              variante="legenda"
              style={[estilos.temas, tablet && [estilos.aEsquerda, estilos.temasLargos]]}
              numberOfLines={1}
              maxFontSizeMultiplier={LETRA_DO_DESTAQUE}
            >
              {t.temas.slice(0, sinal ? 2 : 3).join('  •  ')}
            </Texto>
          </View>
        </View>
        <View style={[estilos.botoes, tablet && estilos.botoesLargos, tablet && deitado && estilos.botoesDeitados]}>
          <Botao {...assistir} style={tablet ? { width: larguraDoBotao } : doBotao} />
          <Botao
            rotulo="Minha lista"
            tipo="secundario"
            icone={naLista ? 'check' : 'mais'}
            dica={naLista ? 'Tira da Minha lista' : 'Põe na Minha lista'}
            aoTocar={() => {
              tocar();
              alternarLista(t.id);
            }}
            style={tablet ? { width: larguraDoBotao, backgroundColor: 'rgba(74, 94, 87, 0.72)' } : doBotao}
          />
        </View>
      </View>
    </View>
  );
}

const FIM_DA_FOTO = 96;

const estilos = StyleSheet.create({
  cartao: {
    alignSelf: 'center',
    borderRadius: raio.folha,
    overflow: 'hidden',
    backgroundColor: cor.fundo,
    justifyContent: 'flex-end',
    borderWidth: 1,
    borderColor: cor.linha,
  },
  cartaoLargo: { borderRadius: 12, backgroundColor: cor.camada2 },
  fotoEmPe: { width: '100%' },
  fimDaFoto: { position: 'absolute', left: 0, right: 0, height: FIM_DA_FOTO },
  rodape: { padding: esp.md, gap: esp.xs, alignItems: 'center' },
  rodapeLargo: { padding: 20, alignItems: 'flex-start', maxWidth: 640 },
  /** No celular, o escuro acompanha o texto: a frase se lê sobre qualquer capa, com uma linha de nome ou com três. */
  sombraAntes: { position: 'absolute', left: 0, right: 0, bottom: '100%', height: 96 },
  /** O texto deixa o toque passar: quem toca no nome abre a página, como em qualquer ponto da capa. */
  textos: { alignSelf: 'stretch', alignItems: 'center', gap: esp.xs },
  textosLargos: { alignItems: 'flex-start' },
  aEsquerda: { textAlign: 'left' },
  frase: { color: cor.destaque, textTransform: 'uppercase', textAlign: 'center' },
  nome: { textAlign: 'center', fontSize: 34, lineHeight: 36 },
  nomeEmPe: { fontSize: 44, lineHeight: 46, letterSpacing: -1 },
  nomeDeitado: { fontSize: 58, lineHeight: 60, letterSpacing: -1.4 },
  complemento: { fontSize: 16, lineHeight: 21, textAlign: 'center' },
  linhaDosTemas: { flexDirection: 'row', alignItems: 'center', gap: esp.xs, maxWidth: '100%' },
  temas: { flexShrink: 1, color: cor.texto2, textAlign: 'center' },
  temasLargos: { fontSize: 16, lineHeight: 22, color: cor.texto },
  botao: { flex: 1, paddingHorizontal: esp.sm },
  botoes: { flexDirection: 'row', gap: esp.sm, alignSelf: 'stretch', marginTop: esp.xs },
  /** "Desbloquear" é mais comprido do que "Assistir": cada botão com a largura que o nome pede. */
  botaoJusto: { flexGrow: 1, flexShrink: 1, paddingHorizontal: esp.xs },
  botoesLargos: { flexDirection: 'column', gap: 11, alignSelf: 'flex-start', marginTop: esp.sm },
  botoesDeitados: { flexDirection: 'row', gap: esp.md },
});
