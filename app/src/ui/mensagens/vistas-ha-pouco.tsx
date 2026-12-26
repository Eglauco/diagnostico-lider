import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useCatalogo } from '@/api/consultas';
import { aulasDe, disponivel, duracao, fotoDaAula, umVideoSo, type Aula, type Titulo } from '@/dominio/catalogo';
import { useEstado } from '@/dominio/estado';
import { formatarTempo } from '@/dominio/formatos';
import { focoDa, fonteDaImagem } from '@/dominio/imagens';
import { Toque } from '@/ui/base';
import { Icone } from '@/ui/icones';
import { cor, fonte, raio } from '@/ui/tema';

/** A partir de quantos segundos vale dizer onde a pessoa parou. */
const COMECOU_MESMO = 15;

export const segundosDaAula = (a: Aula) => a.segundos ?? a.minutos * 60;

/** Onde a pessoa parou nesta aula; nulo se não começou ou já terminou. */
export function ondeParou(t: Titulo, a: Aula): number | null {
  const p = useEstado.getState().dados.progresso[t.id];
  if (!p || (p.aula ? p.aula !== a.id : !umVideoSo(t))) return null;
  return p.segundos >= COMECOU_MESMO && p.segundos < segundosDaAula(a) - 5 ? Math.floor(p.segundos) : null;
}

export interface VistaHaPouco {
  titulo: Titulo;
  aula: Aula;
  parou: number | null;
}

/** As aulas que a pessoa viu há pouco, da mais nova para a mais antiga: quase sempre é uma delas que ela quer mandar. */
export function useVistasHaPouco(quantas: number): VistaHaPouco[] {
  const { titulo } = useCatalogo();
  const progresso = useEstado((e) => e.dados.progresso);
  return Object.entries(progresso)
    .sort(([, a], [, b]) => b.quando - a.quando)
    .flatMap(([id, p]) => {
      const t = titulo(id);
      const a = t && disponivel(t) ? (aulasDe(t).find((x) => x.id === p.aula) ?? aulasDe(t)[0]) : undefined;
      return t && a ? [{ titulo: t, aula: a, parou: ondeParou(t, a) }] : [];
    })
    .slice(0, quantas);
}

/** As vistas há pouco, uma por linha. */
export function AsVistasHaPouco({
  vistas,
  aoEscolher,
}: {
  vistas: VistaHaPouco[];
  aoEscolher: (v: VistaHaPouco) => void;
}) {
  return vistas.map((v) => (
    <LinhaDaEscolha
      key={v.titulo.id}
      foto={fotoDaAula(v.titulo, v.aula)}
      nome={v.aula.nome}
      detalhe={v.parou ? `Parou em ${formatarTempo(v.parou)}` : umVideoSo(v.titulo) ? duracao(v.titulo) : v.titulo.nome}
      aoTocar={() => aoEscolher(v)}
    />
  ));
}

export const Secao = ({ children }: { children: ReactNode }) => (
  <Text style={estilos.secao} accessibilityRole="header">
    {children}
  </Text>
);

const FOTO = 100;

/** Um conteúdo ou uma aula para escolher: a foto, o nome e o que ajuda a reconhecer. */
export function LinhaDaEscolha({
  foto,
  nome,
  detalhe,
  aoTocar,
}: {
  foto: string | null;
  nome: string;
  detalhe: string;
  aoTocar: () => void;
}) {
  const daFoto = fonteDaImagem(foto, FOTO, 16 / 9);
  return (
    <Toque accessibilityRole="button" onPress={aoTocar} style={estilos.linha}>
      <View style={estilos.foto}>
        {daFoto ? (
          <Image
            source={daFoto}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition={focoDa(foto)}
            accessible={false}
          />
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={estilos.nome} numberOfLines={2}>
          {nome}
        </Text>
        <Text style={estilos.detalhe} numberOfLines={1}>
          {detalhe}
        </Text>
      </View>
      <Icone nome="direita" tamanho={18} cor={cor.texto3} />
    </Toque>
  );
}

const estilos = StyleSheet.create({
  secao: {
    marginTop: 18,
    marginBottom: 4,
    fontFamily: fonte.titulo,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.2,
    color: cor.texto,
  },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 6 },
  foto: {
    width: FOTO,
    aspectRatio: 16 / 9,
    borderRadius: raio.cartaz,
    overflow: 'hidden',
    backgroundColor: cor.camada2,
  },
  nome: { fontFamily: fonte.textoForte, fontSize: 15, lineHeight: 20, color: cor.texto },
  detalhe: { fontFamily: fonte.texto, fontSize: 13, lineHeight: 18, color: cor.texto2 },
});
