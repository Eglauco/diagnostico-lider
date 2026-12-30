import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { iniciais, nomeEmPartes, type Mentor, type Titulo } from '@/dominio/catalogo';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';

import { Botao, Texto, Toque, useLetraGrande } from './base';
import { Icone } from './icones';
import { useMedidas } from './medidas';
import { SeloDoMentor } from './selo-do-mentor';
import { cor, esp, fonte, MARGEM, raio, tipo } from './tema';

/** O quanto o texto sobe sobre a foto, no celular. */
const SOBE = 116;
/** A altura da capa no tablet. */
const ALTURA_NO_TABLET = 440;

/**
 * A capa da página do mentor: o rosto, o nome, a especialidade, a frase e os dois botões (o conteúdo que a pessoa
 * começou ou o mais visto, e Perguntar). No celular o rosto ocupa a largura e o texto entra no fim dele; no tablet, o
 * rosto fica à direita e o texto à esquerda.
 */
export function CapaDoMentor({
  mentor: m,
  largura,
  coluna,
  linha,
  conteudo,
  aoAssistir,
  acao,
}: {
  mentor: Mentor;
  /** A da tela: a foto vai de ponta a ponta. */
  largura: number;
  /** A da página, onde o texto se alinha. */
  coluna: number;
  /** Ao lado do selo ("4 conteúdos"). */
  linha: string;
  /** O conteúdo do botão grande (nulo: nenhum estreou). */
  conteudo: { titulo: Titulo; continuar: boolean } | null;
  /** toca: o conteúdo abre no player. Sem isso (o plano dela não o abre), o botão leva à página dele. */
  aoAssistir: (t: Titulo, toca: boolean) => void;
  /** O segundo botão: Perguntar ou, na página do próprio mentor, Responder perguntas. */
  acao: { rotulo: string; nome: string; aoTocar: () => void } | null;
}) {
  const { altura, tablet } = useMedidas();
  const imagem = m.capa ?? m.foto;
  const alturaDaFoto = tablet ? ALTURA_NO_TABLET : Math.round(Math.min(largura * 1.18, altura * 0.6));
  const larguraDaFoto = tablet && !m.capa ? Math.round(largura * 0.62) : largura;
  const foto = fonteDaImagem(imagem, larguraDaFoto, larguraDaFoto / alturaDaFoto);
  const toca = !!conteudo && !conteudo.titulo.bloqueado;
  const letraGrande = useLetraGrande();
  const verbo = !toca ? 'Conhecer' : conteudo.continuar ? 'Continuar' : 'Assistir';

  return (
    <View style={tablet ? { minHeight: ALTURA_NO_TABLET, justifyContent: 'flex-end' } : null}>
      <View
        style={[estilos.foto, { width: larguraDaFoto, height: alturaDaFoto }, tablet && { backgroundColor: cor.fundo }]}
        aria-hidden
      >
        {foto ? (
          <Image
            source={foto}
            // No tablet, a foto começa dois pontos para dentro: a borda dela não vira uma linha sobre o fundo.
            style={[StyleSheet.absoluteFill, tablet && { left: 2 }]}
            contentFit="cover"
            contentPosition={focoDa(imagem)}
            transition={200}
            priority="high"
            accessible={false}
          />
        ) : (
          <LinearGradient colors={['#1F6F5C', cor.abeto, cor.fundo]} style={[StyleSheet.absoluteFill, estilos.semFoto]}>
            <Text style={estilos.letras}>{iniciais(m.nome)}</Text>
          </LinearGradient>
        )}
        <LinearGradient
          colors={['rgba(5,14,11,0.4)', 'rgba(5,14,11,0)', 'rgba(5,14,11,0)', 'rgba(5,14,11,0.72)', cor.fundo]}
          locations={[0, 0.2, 0.42, 0.76, 1]}
          style={StyleSheet.absoluteFill}
        />
        {tablet ? (
          <LinearGradient
            colors={[m.capa ? 'rgba(5,14,11,0.85)' : cor.fundo, 'rgba(5,14,11,0.2)', 'rgba(5,14,11,0)']}
            locations={[0, 0.4, 0.7]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        ) : null}
      </View>

      <View
        style={[
          estilos.texto,
          tablet
            ? [estilos.textoNoTablet, { marginLeft: (largura - coluna) / 2 }]
            : { paddingTop: alturaDaFoto - SOBE },
        ]}
      >
        <View style={estilos.linha}>
          <SeloDoMentor />
          {linha ? <Text style={estilos.contagem}>{linha}</Text> : null}
        </View>
        <Text style={[estilos.nome, tablet && estilos.nomeNoTablet]} accessibilityRole="header">
          {m.nome}
        </Text>
        {m.especialidade ? <Texto variante="corpoForte">{m.especialidade}</Texto> : null}
        {m.frase ? <Texto style={{ color: cor.texto2 }}>“{m.frase}”</Texto> : null}
        {conteudo || acao ? (
          <View style={estilos.botoes}>
            {conteudo ? (
              <Toque
                accessibilityRole="button"
                accessibilityLabel={`${verbo} ${conteudo.titulo.nome}`}
                onPress={() => aoAssistir(conteudo.titulo, toca)}
                style={estilos.assistir}
              >
                <Icone nome={toca ? 'play' : 'info'} tamanho={24} cor={cor.fundo} cheio={toca} />
                <View style={{ flexShrink: 1 }}>
                  <Text style={estilos.verbo}>{verbo}</Text>
                  <Text style={estilos.nomeDoConteudo} numberOfLines={letraGrande ? 2 : 1}>
                    {nomeEmPartes(conteudo.titulo.nome)[0]}
                  </Text>
                </View>
              </Toque>
            ) : null}
            {acao ? (
              <Botao
                rotulo={acao.rotulo}
                nome={acao.nome}
                tipo="secundario"
                aoTocar={acao.aoTocar}
                style={estilos.acao}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  foto: { position: 'absolute', top: 0, right: 0, overflow: 'hidden', backgroundColor: cor.camada },
  semFoto: { alignItems: 'center', justifyContent: 'center' },
  letras: { fontFamily: fonte.display, fontSize: 96, color: 'rgba(237, 242, 239, 0.32)' },
  texto: { gap: esp.xs, paddingHorizontal: MARGEM + 4, paddingBottom: esp.md },
  textoNoTablet: { maxWidth: 440, paddingTop: 88 },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: esp.sm },
  contagem: { fontFamily: fonte.textoForte, fontSize: 14, lineHeight: 20, color: cor.texto },
  nome: { ...tipo.display, fontSize: 40, lineHeight: 42, letterSpacing: -1 },
  nomeNoTablet: { fontSize: 52, lineHeight: 54, letterSpacing: -1.4 },
  botoes: { flexDirection: 'row', gap: esp.xs, marginTop: esp.xs },
  assistir: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: esp.sm,
    minHeight: 56,
    paddingHorizontal: esp.md,
    paddingVertical: esp.xs,
    borderRadius: raio.botao,
    backgroundColor: cor.texto,
  },
  verbo: { fontFamily: fonte.textoMedio, fontSize: 12, lineHeight: 15, color: '#3E524B' },
  nomeDoConteudo: { fontFamily: fonte.textoNegrito, fontSize: 16, lineHeight: 20, color: cor.fundo },
  acao: { minHeight: 56, paddingHorizontal: esp.md, backgroundColor: 'rgba(74, 94, 87, 0.72)' },
});
