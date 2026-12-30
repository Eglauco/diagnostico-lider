import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { usePlano, useSinal } from '@/api/planos';
import { duracao, nomeEmPartes, type Titulo } from '@/dominio/catalogo';
import { fonteDaImagem, focoDa } from '@/dominio/imagens';
import { oQueNaoAbre, oQueOToqueMostra } from '@/dominio/planos';

import { BarraDeProgresso, Toque, useLetraGrande } from './base';
import { Icone } from './icones';
import { TELA_ESTREITA, useMedidas } from './medidas';
import { mostrarPlano } from './planos/abrir';
import { Cadeado, SeloDoPlano } from './planos/selo-do-plano';
import { cor, esp, fonte } from './tema';

/**
 * Um conteúdo em linha (a capa larga, o nome e o play), como as sugestões da busca e a Minha lista dos apps de vídeo.
 * Tocar na linha abre a página do conteúdo; o play começa a assistir. Com `acao`, ela fica no lugar do play. Com
 * `fracao`, a capa mostra a barra do que já foi visto; com `feito`, o detalhe vem com o check. Num conteúdo que o plano da
 * pessoa não abre, o play vira o cadeado, e o toque mostra o que há ali dentro.
 */
export function LinhaDeTitulo({
  titulo: t,
  detalhe,
  acao,
  fracao,
  feito,
}: {
  titulo: Titulo;
  detalhe?: string;
  acao?: ReactNode;
  fracao?: number | null;
  feito?: boolean;
}) {
  const { tablet, largura: tela } = useMedidas();
  const sinal = useSinal(t);
  const plano = usePlano();
  const fechado = !!t.bloqueado;
  const letraGrande = useLetraGrande();
  const largura = tablet ? 200 : tela < TELA_ESTREITA ? 96 : letraGrande ? 112 : 144;
  const capa = fonteDaImagem(t.foto, largura, 16 / 9);
  return (
    <View style={estilos.linha}>
      <Toque
        accessibilityRole="button"
        accessibilityLabel={[t.nome, sinal?.falado, detalhe ?? duracao(t)].filter(Boolean).join(', ')}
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
          {fracao != null ? <BarraDeProgresso fracao={fracao} style={estilos.barra} /> : null}
          {/* O cadeado já está no lugar do play: um por linha basta. */}
          {fechado && !acao ? null : <SeloDoPlano titulo={t} style={estilos.selo} />}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={[estilos.nome, tablet && { fontSize: 17, lineHeight: 22 }]}
            numberOfLines={letraGrande ? 4 : 2}
            maxFontSizeMultiplier={1.7}
          >
            {nomeEmPartes(t.nome)[0]}
          </Text>
          <View style={estilos.linhaDoDetalhe}>
            {feito ? <Icone nome="check" tamanho={14} cor={cor.sucesso} negrito /> : null}
            <Text style={[estilos.detalhe, feito && { color: cor.sucesso }]} numberOfLines={letraGrande ? 2 : 1}>
              {detalhe ?? duracao(t)}
            </Text>
          </View>
        </View>
      </Toque>
      {acao ?? (
        <Toque
          accessibilityRole="button"
          accessibilityLabel={
            fechado ? `${t.nome}, ${oQueNaoAbre(plano)}` : `${fracao != null ? 'Continuar' : 'Assistir'} ${t.nome}`
          }
          accessibilityHint={fechado ? oQueOToqueMostra(plano) : undefined}
          onPress={() =>
            fechado ? mostrarPlano(t) : router.push({ pathname: '/assistir/[id]', params: { id: t.id } })
          }
          style={estilos.play}
        >
          {fechado && plano ? (
            <Cadeado tamanho={34} />
          ) : (
            <View style={[estilos.circulo, fechado && { paddingLeft: 0 }]}>
              <Icone nome={fechado ? 'trancado' : 'play'} tamanho={16} cheio />
            </View>
          )}
        </Toque>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center' },
  toque: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: esp.sm },
  capa: { aspectRatio: 16 / 9, borderRadius: 4, overflow: 'hidden', backgroundColor: cor.camada2 },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 19, color: cor.texto },
  barra: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: 0 },
  selo: { position: 'absolute', top: 5, right: 5 },
  linhaDoDetalhe: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  detalhe: { flexShrink: 1, fontFamily: fonte.texto, fontSize: 13, color: cor.texto3 },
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
