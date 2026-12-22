import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { convidarParaOPush } from '@/api/push';
import { disponivel, type Titulo } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';

import { Botao, Texto, tocar, Toque } from './base';
import { useMedidas, type Medidas } from './medidas';
import { cor, esp, raio } from './tema';

/** O tamanho do destaque: o cartão em pé no celular e o largo no tablet (deitado, dois terços da altura da tela). */
export function tamanhoDoDestaque({ largura, altura, tablet }: Medidas) {
  if (!tablet) {
    const l = Math.min(largura - 32, 520);
    return { largura: l, altura: l / (4 / 5) };
  }
  const l = largura - 40;
  return { largura: l, altura: Math.round(Math.min(l / 1.83, altura * 0.67)) };
}

/**
 * O destaque do topo do Início, como o cartão de abertura dos apps de vídeo: a capa, o nome, os temas e os dois botões
 * (Assistir e Minha lista). No celular, em pé e com tudo no centro; no tablet, largo, com o texto à esquerda e os
 * botões um embaixo do outro (lado a lado com o tablet deitado). Toque na capa abre a página do conteúdo.
 */
export function Destaque({ titulo: t, frase }: { titulo: Titulo; frase: string }) {
  const medidas = useMedidas();
  const { tablet, deitado } = medidas;
  const { largura, altura } = tamanhoDoDestaque(medidas);
  const proporcao = largura / altura;
  const capa = fonteDaImagem(t.foto, largura, proporcao);
  const naLista = useEstado((e) => e.dados.lista.includes(t.id));
  const alternarLista = useEstado((e) => e.alternarLista);
  const comLembrete = useEstado((e) => e.dados.lembretes.includes(t.id));
  const alternarLembrete = useEstado((e) => e.alternarLembrete);
  const abrir = () => router.push({ pathname: '/conteudo/[id]', params: { id: t.id } });
  const pronto = disponivel(t);
  const larguraDoBotao = deitado ? 233 : 291;

  return (
    <View style={[estilos.cartao, tablet && estilos.cartaoLargo, { width: largura, height: altura }]}>
      <Toque
        accessibilityRole="button"
        accessibilityLabel={`${t.nome}. Abrir a página do conteúdo`}
        onPress={abrir}
        style={StyleSheet.absoluteFill}
      >
        {capa ? (
          <Image
            source={capa}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition={focoDa(t.foto)}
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
        <LinearGradient
          colors={
            tablet
              ? ['rgba(5,14,11,0)', 'rgba(5,14,11,0.3)', 'rgba(5,14,11,0.8)']
              : ['rgba(5,14,11,0)', 'rgba(5,14,11,0.55)', 'rgba(5,14,11,0.96)']
          }
          locations={[0.35, 0.62, 1]}
          style={StyleSheet.absoluteFill}
        />
      </Toque>
      <View style={[estilos.rodape, tablet && estilos.rodapeLargo]} pointerEvents="box-none">
        {frase ? (
          <Texto variante="mini" style={[estilos.frase, tablet && estilos.aEsquerda]} numberOfLines={2}>
            {frase}
          </Texto>
        ) : null}
        <Texto
          variante="display"
          style={[
            estilos.nome,
            tablet && estilos.aEsquerda,
            tablet && (deitado ? estilos.nomeDeitado : estilos.nomeEmPe),
          ]}
          numberOfLines={3}
        >
          {t.nome}
        </Texto>
        <Texto
          variante="legenda"
          style={[estilos.temas, tablet && [estilos.aEsquerda, estilos.temasLargos]]}
          numberOfLines={1}
        >
          {t.temas.slice(0, 3).join('  •  ')}
        </Texto>
        <View style={[estilos.botoes, tablet && estilos.botoesLargos, tablet && deitado && estilos.botoesDeitados]}>
          {pronto ? (
            <Botao
              rotulo="Assistir"
              icone="play"
              aoTocar={() => router.push({ pathname: '/assistir/[id]', params: { id: t.id } })}
              style={tablet ? { width: larguraDoBotao } : estilos.botao}
            />
          ) : (
            <Botao
              rotulo={comLembrete ? 'Vou ser avisado' : 'Me avise'}
              icone={comLembrete ? 'check' : 'sino'}
              aoTocar={() => {
                tocar();
                alternarLembrete(t.id);
                if (!comLembrete) convidarParaOPush('lembrete');
              }}
              style={tablet ? { width: larguraDoBotao } : estilos.botao}
            />
          )}
          <Botao
            rotulo="Minha lista"
            tipo="secundario"
            icone={naLista ? 'check' : 'mais'}
            dica={naLista ? 'Tira da Minha lista' : 'Põe na Minha lista'}
            aoTocar={() => {
              tocar();
              alternarLista(t.id);
            }}
            style={tablet ? { width: larguraDoBotao, backgroundColor: 'rgba(74, 94, 87, 0.72)' } : estilos.botao}
          />
        </View>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: {
    alignSelf: 'center',
    borderRadius: raio.folha,
    overflow: 'hidden',
    backgroundColor: cor.camada2,
    justifyContent: 'flex-end',
    borderWidth: 1,
    borderColor: cor.linha,
  },
  cartaoLargo: { borderRadius: 12 },
  rodape: { padding: esp.md, gap: esp.xs, alignItems: 'center' },
  rodapeLargo: { padding: 20, alignItems: 'flex-start', maxWidth: 640 },
  aEsquerda: { textAlign: 'left' },
  frase: { color: cor.destaque, textTransform: 'uppercase', textAlign: 'center' },
  nome: { textAlign: 'center', fontSize: 34, lineHeight: 36 },
  nomeEmPe: { fontSize: 44, lineHeight: 46, letterSpacing: -1 },
  nomeDeitado: { fontSize: 58, lineHeight: 60, letterSpacing: -1.4 },
  temas: { color: cor.texto2, textAlign: 'center' },
  temasLargos: { fontSize: 16, lineHeight: 22, color: cor.texto },
  botao: { flex: 1, paddingHorizontal: esp.sm },
  botoes: { flexDirection: 'row', gap: esp.sm, alignSelf: 'stretch', marginTop: esp.xs },
  botoesLargos: { flexDirection: 'column', gap: 11, alignSelf: 'flex-start', marginTop: esp.sm },
  botoesDeitados: { flexDirection: 'row', gap: esp.md },
});
