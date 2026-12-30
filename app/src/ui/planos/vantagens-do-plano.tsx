import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useCatalogo } from '@/api/consultas';
import { disponivel } from '@/dominio/catalogo';
import { numero } from '@/dominio/formatos';
import { contasDe } from '@/dominio/o-que-abre';

import { Icone, type NomeDoIcone } from '../icones';
import { cor, esp, fonte } from '../tema';
import { NumeroQueSobe } from './numero-que-sobe';

/** Os números sobem junto com a luz da parede (ms). */
const COM_A_LUZ = 620;
/** A partir desta largura, as vantagens ficam em duas colunas. */
const DUAS_COLUNAS = 640;

interface Vantagem {
  icone: NomeDoIcone;
  /** O nome, com o número (se houver) no meio dele. */
  antes: string;
  conta?: { de: number; ate: number };
  depois: string;
  texto: string;
}

/**
 * Todas as vantagens do plano pago, de uma vez: o que ele abre, com os números do catálogo, que sobem do que a pessoa tem hoje até o que
 * ela passa a ter. Nenhum número daqui é escrito à mão, e o que o catálogo não tem não aparece. As do site, com os mesmos textos:
 * portal/planos/vantagens-do-plano.ts.
 */
export function VantagensDoPlano({ largura }: { largura: number }) {
  const { titulos } = useCatalogo();
  const vantagens = useMemo(() => asVantagens(titulos.filter(disponivel)), [titulos]);
  const duas = largura >= DUAS_COLUNAS;
  return (
    <View style={[estilos.lista, duas && estilos.emDuas]}>
      {vantagens.map((v) => (
        <View
          key={v.depois}
          style={[estilos.linha, duas && { width: (largura - esp.lg) / 2, gap: 14 }]}
          accessible
          accessibilityLabel={`${v.antes}${v.conta ? numero(v.conta.ate) : ''}${v.depois}. ${v.texto}`}
        >
          <View style={[estilos.icone, duas && estilos.iconeGrande]}>
            <Icone nome={v.icone} tamanho={duas ? 23 : 20} cor={cor.planoClaro} cheio={v.icone === 'play'} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[estilos.nome, duas && estilos.nomeGrande]}>
              {v.antes}
              {v.conta ? <NumeroQueSobe {...v.conta} atraso={COM_A_LUZ} style={{ color: cor.planoClaro }} /> : null}
              {v.depois}
            </Text>
            <Text style={[estilos.texto, duas && estilos.textoGrande]}>{v.texto}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function asVantagens(titulos: Parameters<typeof contasDe>[0]): Vantagem[] {
  const hoje = contasDe(titulos.filter((t) => !t.bloqueado));
  const tudo = contasDe(titulos);
  if (!tudo.conteudos) return [];
  // Nada fechado para ela: a lista vira o que ela já tem.
  const jaTem = hoje.conteudos === tudo.conteudos;
  return [
    {
      icone: 'play',
      antes: 'Os ',
      conta: { de: hoje.conteudos, ate: tudo.conteudos },
      depois: ' conteúdos, inteiros',
      texto:
        tudo.horas > 1
          ? `${numero(tudo.horas)} horas de aulas.${!jaTem && hoje.horas ? ` No gratuito, ${numero(hoje.horas)}.` : ''}`
          : 'Todas as aulas, do começo ao fim',
    },
    ...(tudo.materiais > hoje.materiais || (jaTem && tudo.materiais)
      ? [
          {
            icone: 'material' as const,
            antes: '',
            conta: { de: hoje.materiais, ate: tudo.materiais },
            depois: ` ${tudo.materiais === 1 ? 'material' : 'materiais'} para baixar`,
            texto: 'Para guardar e usar com o seu time',
          },
        ]
      : []),
    { icone: 'certificado', antes: '', depois: 'Certificados com o seu nome', texto: 'Um por conteúdo concluído' },
    ...(tudo.avaliacoes > hoje.avaliacoes || (jaTem && tudo.avaliacoes)
      ? [
          {
            icone: 'avaliacoes' as const,
            antes: '',
            conta: { de: hoje.avaliacoes, ate: tudo.avaliacoes },
            depois: ' avaliações com a nota na hora',
            texto: 'Para saber o que ficou e o que rever',
          },
        ]
      : []),
    { icone: 'conversa', antes: '', depois: 'Perguntas aos mentores', texto: 'De dentro de qualquer aula' },
    {
      icone: 'calendario',
      antes: '',
      depois: 'Lançamentos no dia da estreia',
      texto: 'Todo conteúdo novo já entra no seu plano',
    },
  ];
}

const estilos = StyleSheet.create({
  lista: { gap: 11 },
  emDuas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: esp.lg, rowGap: 22 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  icone: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(242, 166, 90, 0.17)',
  },
  iconeGrande: { width: 48, height: 48, borderRadius: 24 },
  nome: { fontFamily: fonte.textoNegrito, fontSize: 16.5, lineHeight: 21, color: cor.texto },
  nomeGrande: { fontSize: 18.5, lineHeight: 24 },
  texto: { fontFamily: fonte.texto, fontSize: 14, lineHeight: 18.5, color: '#C9D5CF' },
  textoGrande: { fontSize: 15.5, lineHeight: 21 },
});
